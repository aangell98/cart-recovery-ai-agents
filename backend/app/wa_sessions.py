"""Puente de sesiones de WhatsApp: conecta el agente de recuperación con un número real
y refleja la conversación en la pantalla del demo vía WebSocket.

Flujo:
  1. El frontend abre un WebSocket /ws/whatsapp/{phone} (se suscribe a esa conversación).
  2. POST /api/whatsapp/start crea la sesión y lanza el PRIMER mensaje del agente: se emite
     en streaming a la pantalla (tokens) y se envía al WhatsApp real del cliente.
  3. El cliente responde desde su móvil → webhook → handle_inbound → el agente responde:
     streaming a la pantalla + envío a WhatsApp. Si el cliente rechaza, se genera el análisis.

Todo el estado es en memoria (suficiente para una demo).
"""

from __future__ import annotations

import asyncio
import logging
import secrets

import whatsapp
import telegram
from agents import cart_agent

logger = logging.getLogger("recovery.wa")

# Suscriptores (pantallas) por clave de conversación, independientes de la sesión.
# La clave es el número (WhatsApp) o un código corto (Telegram).
SUBS: dict[str, set] = {}
SESSIONS: dict[str, "WaSession"] = {}
# Telegram: mapa chat_id → clave de conversación (para enrutar los mensajes entrantes).
TG_CHAT_TO_KEY: dict[str, str] = {}
# Telegram: último chat que abrió el bot (para reutilizarlo en casos sucesivos sin re-escanear).
LAST_TG_CHAT: str | None = None


class WaSession:
    def __init__(self, phone: str, cart: dict, diag: dict, channel: str = "whatsapp", chat_id: str | None = None):
        self.phone = phone           # clave de conversación (número o código)
        self.cart = cart
        self.diag = diag
        self.channel = channel       # "whatsapp" | "telegram"
        self.chat_id = chat_id       # id de chat de Telegram (cuando aplica)
        self.history: list[dict] = []
        self.outcome = "open"
        self.kicked = False          # ¿ya se lanzó el primer mensaje? (idempotencia del kickoff)
        self.lock = asyncio.Lock()


def subscribe(phone: str, ws) -> None:
    SUBS.setdefault(phone, set()).add(ws)


def unsubscribe(phone: str, ws) -> None:
    if phone in SUBS:
        SUBS[phone].discard(ws)
        if not SUBS[phone]:
            SUBS.pop(phone, None)


async def broadcast(phone: str, event: dict) -> None:
    for ws in list(SUBS.get(phone, set())):
        try:
            await ws.send_json(event)
        except Exception:  # noqa: BLE001
            unsubscribe(phone, ws)


def start_session(phone: str, cart: dict, diag: dict, channel: str = "whatsapp", chat_id: str | None = None) -> WaSession:
    session = WaSession(phone, cart, diag, channel, chat_id)
    SESSIONS[phone] = session
    return session


def get_session(phone: str) -> "WaSession | None":
    return SESSIONS.get(phone)


async def run_agent_turn(session: WaSession, *, kickoff: bool = False, user_message: str | None = None) -> None:
    """Ejecuta un turno del agente: streaming a la pantalla + envío a WhatsApp/Telegram real."""
    async with session.lock:
        if kickoff:
            if session.kicked:
                return  # el primer mensaje ya se lanzó (evita kickoff duplicado)
            session.kicked = True
        await broadcast(session.phone, {"type": "agent_start"})
        full = ""
        outcome = "open"
        mode = "live"
        first = True
        try:
            async for ev in cart_agent.converse(session.cart, session.diag, session.history, user_message, kickoff):
                if ev["type"] == "token":
                    if first:
                        await broadcast(session.phone, {"type": "agent_first_token"})
                        first = False
                    full += ev["text"]
                    await broadcast(session.phone, {"type": "agent_token", "text": ev["text"]})
                elif ev["type"] == "done":
                    outcome = ev.get("outcome", "open")
                    mode = ev.get("mode", "live")
        except Exception as exc:  # noqa: BLE001
            logger.exception("run_agent_turn error")
            await broadcast(session.phone, {"type": "error", "message": str(exc)})
            return

        full = full.strip()
        session.history.append({"who": "agent", "text": full})
        session.outcome = outcome
        await broadcast(session.phone, {"type": "agent_done", "text": full, "outcome": outcome, "mode": mode})

        # Enviar el mensaje al canal real del cliente.
        if session.channel == "telegram" and session.chat_id:
            await telegram.send_message(session.chat_id, full)
        else:
            await whatsapp.send_message(session.phone, full)

        if outcome == "lost":
            await broadcast(session.phone, {"type": "analysis_start"})
            analysis = None
            try:
                async for ev in cart_agent.analyze(session.cart, session.diag, session.history):
                    if ev["type"] == "reasoning":
                        await broadcast(session.phone, {"type": "analysis_reasoning", "text": ev["text"]})
                    elif ev["type"] == "done":
                        analysis = ev.get("analysis")
            except Exception:  # noqa: BLE001
                pass
            await broadcast(session.phone, {"type": "analysis_done", "analysis": analysis})


async def handle_inbound(phone: str, text: str) -> bool:
    """Procesa un mensaje entrante del cliente (desde el webhook de WhatsApp)."""
    session = get_session(phone)
    if not session:
        logger.info("Inbound sin sesión activa para %s (ignorado)", phone)
        return False
    if session.outcome != "open":
        # Conversación ya cerrada: ignora mensajes posteriores.
        return False
    session.history.append({"who": "customer", "text": text})
    await broadcast(phone, {"type": "customer_message", "text": text})
    await run_agent_turn(session, user_message=text)
    return True


# ── Telegram (presentado como WhatsApp) ─────────────────────────────────────────
def start_telegram_session(cart: dict, diag: dict) -> WaSession:
    """Crea una sesión y devuelve el objeto. Si ya hay un chat de Telegram conocido (el
    presentador ya escaneó antes), lo reutiliza para que en los casos siguientes la IA escriba
    al mismo chat sin necesidad de volver a escanear el QR."""
    code = "s" + secrets.token_hex(3)
    session = start_session(code, cart, diag, channel="telegram", chat_id=None)
    if LAST_TG_CHAT:
        session.chat_id = LAST_TG_CHAT
        TG_CHAT_TO_KEY[LAST_TG_CHAT] = code
    return session


async def telegram_on_start(payload: str, chat_id: str) -> bool:
    """El cliente abrió el chat (/start <código>): vincula el chat y lanza el primer mensaje."""
    global LAST_TG_CHAT
    code = (payload or "").strip()
    session = SESSIONS.get(code) if code else None
    if session is None:
        # Sin código (abrió el bot directamente): usa la última sesión de Telegram sin vincular.
        for _key, s in reversed(list(SESSIONS.items())):
            if s.channel == "telegram" and s.chat_id is None:
                session = s
                break
    if session is None:
        logger.info("Telegram /start sin sesión pendiente (chat %s)", chat_id)
        return False
    session.chat_id = chat_id
    LAST_TG_CHAT = chat_id
    TG_CHAT_TO_KEY[chat_id] = session.phone
    await broadcast(session.phone, {"type": "channel_ready", "channel": "telegram"})
    await run_agent_turn(session, kickoff=True)
    return True


async def telegram_on_message(chat_id: str, text: str) -> bool:
    """Mensaje entrante del cliente desde Telegram → enruta a la conversación correcta."""
    code = TG_CHAT_TO_KEY.get(chat_id)
    if not code:
        return False
    return await handle_inbound(code, text)
