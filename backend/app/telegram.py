"""Proveedor de Telegram para el agente de recuperación — presentado como WhatsApp.

Telegram es el camino más simple para una demo EN VIVO: un bot creado con @BotFather
(gratis, en 2 minutos, sin verificación de negocio, sin número dedicado, sin plantillas).
El presentador abre el chat del bot (un toque / escaneando un QR), la IA le escribe al
instante y la conversación se refleja en la pantalla con el aspecto de WhatsApp.

A diferencia de WhatsApp, Telegram **no tiene ventana de 24 h**: una vez el usuario pulsa
«Start», el bot puede escribirle libremente. Por eso «la IA te contacta primero» funciona
sin fricción.

Variables de entorno:
  TELEGRAM_BOT_TOKEN     (requerida) — token del bot que da @BotFather (formato 123456:ABC…)
  TELEGRAM_BOT_USERNAME  (opcional)  — username del bot sin @ (para el enlace t.me). Si no se
                                       indica, se obtiene automáticamente con getMe.
  PUBLIC_BASE_URL        (opcional)  — URL pública del backend para registrar el webhook al
                                       arrancar (p. ej. la del Container App).
"""

from __future__ import annotations

import logging
import os

import httpx

logger = logging.getLogger("recovery.telegram")

_username_cache: str | None = None


def _insecure_tls() -> bool:
    return os.environ.get("INSECURE_TLS", "false").lower() in ("1", "true", "yes")


def token() -> str:
    return os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()


def configured() -> bool:
    return bool(token())


def _api(method: str) -> str:
    return f"https://api.telegram.org/bot{token()}/{method}"


async def bot_username() -> str:
    """Username del bot (cacheado). Necesario para construir el enlace t.me/<bot>?start=…"""
    global _username_cache
    if _username_cache:
        return _username_cache
    env = os.environ.get("TELEGRAM_BOT_USERNAME", "").strip().lstrip("@")
    if env:
        _username_cache = env
        return env
    if not configured():
        return ""
    try:
        async with httpx.AsyncClient(verify=not _insecure_tls(), timeout=15) as c:
            r = await c.get(_api("getMe"))
            r.raise_for_status()
            uname = r.json().get("result", {}).get("username", "")
            if uname:
                _username_cache = uname
            return uname
    except Exception as exc:  # noqa: BLE001
        logger.warning("getMe falló: %s", exc)
        return ""


async def send_message(chat_id: str, text: str) -> None:
    """Envía un mensaje al chat del cliente en Telegram."""
    if not configured():
        return
    try:
        async with httpx.AsyncClient(verify=not _insecure_tls(), timeout=20) as c:
            r = await c.post(_api("sendMessage"), json={"chat_id": chat_id, "text": text})
            r.raise_for_status()
    except Exception as exc:  # noqa: BLE001
        logger.warning("Envío Telegram a %s falló: %s", chat_id, exc)


async def set_webhook(base_url: str) -> bool:
    """Registra el webhook del bot apuntando a /api/telegram/webhook del backend público."""
    if not configured() or not base_url:
        return False
    url = base_url.rstrip("/") + "/api/telegram/webhook"
    try:
        async with httpx.AsyncClient(verify=not _insecure_tls(), timeout=20) as c:
            secret = os.environ.get("TELEGRAM_WEBHOOK_SECRET", "")
            if not secret:
                logger.error("Telegram webhook requires TELEGRAM_WEBHOOK_SECRET")
                return False
            r = await c.post(_api("setWebhook"), json={"url": url, "allowed_updates": ["message"], "secret_token": secret})
            r.raise_for_status()
            logger.info("Webhook de Telegram configurado: %s", url)
            return True
    except Exception as exc:  # noqa: BLE001
        logger.warning("setWebhook falló: %s", exc)
        return False


def parse_update(js: object) -> dict | None:
    """Extrae {'chat_id', 'text', 'start_payload', 'first_name'} de un update de Telegram.

    ``start_payload`` es None salvo que el mensaje sea un ``/start`` (en cuyo caso es el
    parámetro que sigue, posiblemente cadena vacía).
    """
    if not isinstance(js, dict):
        return None
    msg = js.get("message") or js.get("edited_message")
    if not isinstance(msg, dict):
        return None
    chat = msg.get("chat", {}) or {}
    chat_id = chat.get("id")
    if chat_id is None:
        return None
    text = msg.get("text", "") or ""
    start_payload = None
    if text.startswith("/start"):
        parts = text.split(maxsplit=1)
        start_payload = parts[1].strip() if len(parts) > 1 else ""
    return {
        "chat_id": str(chat_id),
        "text": text,
        "start_payload": start_payload,
        "first_name": chat.get("first_name", ""),
    }


def verify_webhook(headers: object) -> bool:
    import hmac

    expected = os.environ.get("TELEGRAM_WEBHOOK_SECRET", "")
    supplied = getattr(headers, "get", lambda *_: "")("X-Telegram-Bot-Api-Secret-Token", "")
    return bool(expected and supplied and hmac.compare_digest(expected, supplied))
