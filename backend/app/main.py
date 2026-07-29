"""Backend EN VIVO de recuperación de carritos.

FastAPI con:
  GET  /api/health            — estado y configuración (modo live/mock, deployment)
  GET  /api/carts             — carritos abandonados en cola de recuperación
  POST /api/recovery/diagnose — diagnóstico del carrito (SSE, razonamiento + estrategia)
  POST /api/recovery/chat     — agente conversacional WhatsApp bidireccional (SSE)
  POST /api/recovery/analysis — análisis post-mortem si no se recupera la venta (SSE)
  WS   /ws/carts              — feed de carritos abandonados en tiempo real
  WS   /ws/whatsapp/{phone}   — conversación omnicanal en vivo

Usa Azure OpenAI si está configurado y fallback mock para que la demo nunca se rompa.
"""

from __future__ import annotations

import asyncio
import ipaddress
import json
import logging
import os
import random
import secrets
import time

from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse, StreamingResponse
from pydantic import BaseModel

load_dotenv(override=False)

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(name)s] %(levelname)s: %(message)s")
logger = logging.getLogger("recovery.api")
_MESSAGE_RATE: dict[str, list[float]] = {}

from ai_provider import model_name, provider_configured, provider_name, warmup  # noqa: E402
from agents import cart_agent  # noqa: E402
from data_carts import cart_summary, CART_BY_ID, random_cart  # noqa: E402
import whatsapp  # noqa: E402
import wa_sessions  # noqa: E402
import telegram  # noqa: E402


async def _warmup() -> None:
    """Calienta el token AAD y el deployment para que la PRIMERA pregunta sea rápida.

    El coste alto (~15 s) está en la adquisición del token vía DefaultAzureCredential;
    se paga aquí en segundo plano al arrancar, no en la primera interacción del usuario.
    """
    if not provider_configured():
        logger.info("Sin proveedor de IA configurado: modo mock (sin warmup)")
        return
    try:
        t0 = time.time()
        await warmup()
        logger.info("Warmup completo en %.1fs (%s listo)", time.time() - t0, provider_name())
    except Exception as exc:  # noqa: BLE001
        logger.warning("Warmup falló (se reintentará on-demand): %s", exc)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Cart-recovery backend arrancando · modo=%s", "live" if provider_configured() else "mock")
    asyncio.create_task(_warmup())
    if telegram.configured():
        base = os.environ.get("PUBLIC_BASE_URL", "")
        if base:
            asyncio.create_task(telegram.set_webhook(base))
        else:
            logger.info("Telegram configurado pero sin PUBLIC_BASE_URL: registra el webhook manualmente")
    yield
    logger.info("Cart-recovery backend apagándose")


app = FastAPI(title="Acme · Cart Recovery Live Backend", version="1.0.0", lifespan=lifespan)

_origins = [
    "http://localhost:5173", "http://127.0.0.1:5173",
    "http://localhost:4173", "http://127.0.0.1:4173",
    os.environ.get("FRONTEND_URL", ""),
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o for o in _origins if o],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _sse(event: dict) -> str:
    return f"data: {json.dumps(event, ensure_ascii=False)}\n\n"


def _require_messaging_gateway(request: Request) -> None:
    """Require the trusted gateway for billable models and messaging in every environment."""
    token = os.environ.get("PUBLIC_MESSAGING_GATEWAY_TOKEN", "")
    supplied = request.headers.get("X-Recovery-Gateway-Token", "")
    host = request.client.host if request.client else ""
    try:
        local_network = ipaddress.ip_address(host).is_private or ipaddress.ip_address(host).is_loopback
    except ValueError:
        local_network = host == "localhost"
    local_dev = (
        os.environ.get("ENVIRONMENT", "").lower() == "development"
        and os.environ.get("ALLOW_LOCAL_DIRECT_AUTH", "").lower() in ("1", "true", "yes")
        and local_network
    )
    if not local_dev and (not token or not secrets.compare_digest(token, supplied)):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Messaging requires the authenticated gateway.")
    key = host or "unknown"
    now = time.monotonic()
    recent = [item for item in _MESSAGE_RATE.get(key, []) if now - item < 60]
    if len(recent) >= int(os.environ.get("MESSAGING_RATE_LIMIT_PER_MINUTE", "12")):
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="Too many messaging requests.")
    recent.append(now)
    _MESSAGE_RATE[key] = recent


# ── Modelos ────────────────────────────────────────────────────────────────────

class DiagnoseRequest(BaseModel):
    cart_id: str | None = None
    cart: dict | None = None


class RecoveryChatRequest(BaseModel):
    cart_id: str | None = None
    cart: dict | None = None
    diagnosis: dict | None = None
    history: list[dict] | None = None
    message: str | None = None
    kickoff: bool = False


class WhatsAppStartRequest(BaseModel):
    cart_id: str | None = None
    cart: dict | None = None
    diagnosis: dict | None = None
    phone: str


class TelegramStartRequest(BaseModel):
    cart_id: str | None = None
    cart: dict | None = None
    diagnosis: dict | None = None


# ── Salud ──────────────────────────────────────────────────────────────────────
@app.get("/api/health")
async def health():
    live = provider_configured()
    return {
        "status": "ok",
        "mode": "live" if live else "mock",
        "azure_connected": live,
        "deployment": model_name() if live else None,
        "service": "cart-recovery-live",
        "whatsapp": {
            "configured": whatsapp.configured(),
            "provider": whatsapp.provider(),
            "business_number": whatsapp.business_number(),
        },
        "telegram": {
            "configured": telegram.configured(),
            "bot_username": await telegram.bot_username() if telegram.configured() else "",
        },
    }



# ── Recuperación de carritos ────────────────────────────────────────────────────
@app.get("/api/carts")
async def carts():
    return {"carts": cart_summary()}


def _resolve_cart(req) -> dict:
    return req.cart or CART_BY_ID.get(req.cart_id or "") or {
        "id": "adhoc", "customer": "Cliente", "initials": "C", "product": "Hogar",
        "premium": 0, "stage": "Precio", "reason": "precio", "signals": [], "segment": "Particular",
    }


@app.post("/api/recovery/diagnose")
async def recovery_diagnose(req: DiagnoseRequest, request: Request):
    _require_messaging_gateway(request)
    cart = _resolve_cart(req)

    async def gen():
        t0 = time.time()
        yield _sse({"type": "start", "cart": {"id": cart.get("id"), "customer": cart.get("customer"), "product": cart.get("product")}})
        try:
            async for ev in cart_agent.diagnose(cart):
                yield _sse(ev)
        except Exception as exc:  # noqa: BLE001
            logger.exception("diagnose error")
            yield _sse({"type": "error", "message": str(exc)})
        yield _sse({"type": "end", "elapsed_ms": int((time.time() - t0) * 1000)})

    return StreamingResponse(gen(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.post("/api/recovery/chat")
async def recovery_chat(req: RecoveryChatRequest, request: Request):
    _require_messaging_gateway(request)
    cart = _resolve_cart(req)
    diag = req.diagnosis or {}

    async def gen():
        t0 = time.time()
        yield _sse({"type": "start", "ts": t0})
        first = True
        try:
            async for ev in cart_agent.converse(cart, diag, req.history, req.message, req.kickoff):
                if first and ev["type"] == "token":
                    yield _sse({"type": "first_token", "latency_ms": int((time.time() - t0) * 1000)})
                    first = False
                yield _sse(ev)
        except Exception as exc:  # noqa: BLE001
            logger.exception("recovery chat error")
            yield _sse({"type": "error", "message": str(exc)})
        yield _sse({"type": "end", "elapsed_ms": int((time.time() - t0) * 1000)})

    return StreamingResponse(gen(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.post("/api/recovery/analysis")
async def recovery_analysis(req: RecoveryChatRequest, request: Request):
    _require_messaging_gateway(request)
    """Análisis post-mortem cuando la venta NO se recupera: motivo + consejos de mejora."""
    cart = _resolve_cart(req)
    diag = req.diagnosis or {}

    async def gen():
        t0 = time.time()
        yield _sse({"type": "start", "ts": t0})
        try:
            async for ev in cart_agent.analyze(cart, diag, req.history):
                yield _sse(ev)
        except Exception as exc:  # noqa: BLE001
            logger.exception("analysis error")
            yield _sse({"type": "error", "message": str(exc)})
        yield _sse({"type": "end", "elapsed_ms": int((time.time() - t0) * 1000)})

    return StreamingResponse(gen(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


# ── WhatsApp real (puente bidireccional) ────────────────────────────────────────
@app.post("/api/whatsapp/start")
async def whatsapp_start(req: WhatsAppStartRequest, request: Request):
    _require_messaging_gateway(request)
    cart = _resolve_cart(req)
    diag = req.diagnosis or {}
    phone = whatsapp.normalize_phone(req.phone)
    if not phone:
        return {"ok": False, "error": "phone requerido"}
    session = wa_sessions.start_session(phone, cart, diag)
    wa_sessions.request_kickoff(session)
    return {
        "ok": True,
        "session_id": session.session_id,
        "session_ticket": session.subscription_ticket,
        "provider": whatsapp.provider(),
        "business_number": whatsapp.business_number(),
    }


@app.get("/api/whatsapp/webhook")
async def whatsapp_verify(request: Request):
    """Verificación del webhook de Meta Cloud API (hub.challenge)."""
    params = request.query_params
    if params.get("hub.mode") == "subscribe":
        expected = os.environ.get("META_WA_VERIFY_TOKEN", "")
        if expected and secrets.compare_digest(params.get("hub.verify_token", ""), expected):
            return PlainTextResponse(params.get("hub.challenge", ""))
        return PlainTextResponse("forbidden", status_code=403)
    return {"status": "ok"}


@app.post("/api/whatsapp/webhook")
async def whatsapp_webhook(request: Request):
    """Entrada de mensajes de WhatsApp (Twilio form / Meta json / ACS Event Grid / sim)."""
    content_type = request.headers.get("content-type", "")
    raw = await request.body()
    form = None
    js = None
    if "application/json" in content_type or (raw[:1] in (b"{", b"[")):
        try:
            js = json.loads(raw.decode("utf-8") or "null")
        except Exception:  # noqa: BLE001
            js = None
    else:
        from urllib.parse import parse_qsl
        try:
            form = dict(parse_qsl(raw.decode("utf-8")))
        except Exception:  # noqa: BLE001
            form = None

    # Handshake de validación de Event Grid (ACS)
    validation = whatsapp.eventgrid_validation_response(js)
    if validation:
        return validation
    if not whatsapp.verify_webhook(request.headers, raw, form, str(request.url)):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid provider webhook signature.")

    inbound = whatsapp.parse_inbound(content_type, raw, form, js)
    for msg in inbound:
        await wa_sessions.handle_inbound(msg["from"], msg["text"])
    return {"received": len(inbound)}


# ── Telegram (presentado como WhatsApp) ─────────────────────────────────────────
@app.post("/api/telegram/start")
async def telegram_start(req: TelegramStartRequest, request: Request):
    """Crea la sesión y devuelve el enlace t.me/<bot>?start=<código> + un QR para abrir el chat.

    Si el presentador ya escaneó antes (hay un chat de Telegram conocido), la sesión se vincula
    a ese mismo chat y se lanza el primer mensaje del agente automáticamente (``bound=true``),
    de modo que los casos sucesivos no requieren volver a escanear el QR.
    """
    _require_messaging_gateway(request)
    cart = _resolve_cart(req)
    diag = req.diagnosis or {}
    session = wa_sessions.start_telegram_session(cart, diag)
    bound = session.chat_id is not None
    uname = await telegram.bot_username()
    link = f"https://t.me/{uname}?start={session.phone}" if uname else ""
    if bound:
        wa_sessions.request_kickoff(session)
    return {"ok": True, "code": session.phone, "session_id": session.session_id,
            "session_ticket": session.subscription_ticket, "bot_username": uname, "link": link,
            "configured": telegram.configured(), "bound": bound}


@app.post("/api/messaging/{session_id}/ticket")
async def refresh_messaging_ticket(session_id: str, request: Request):
    """Gateway-authenticated reconnect ticket refresh; no phone identifier is accepted."""
    _require_messaging_gateway(request)
    wa_sessions.cleanup_expired()
    session = wa_sessions.SESSIONS_BY_ID.get(session_id)
    if session is None or session.revoked:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")
    return {"session_id": session_id, "session_ticket": wa_sessions.issue_subscription_ticket(session)}


@app.post("/api/telegram/webhook")
async def telegram_webhook(request: Request):
    """Updates entrantes del bot de Telegram (mensajes del cliente)."""
    if not telegram.verify_webhook(request.headers):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid Telegram webhook secret.")
    try:
        js = await request.json()
    except Exception:  # noqa: BLE001
        return {"ok": True}
    upd = telegram.parse_update(js)
    if upd:
        if upd["start_payload"] is not None:
            await wa_sessions.telegram_on_start(upd["start_payload"], upd["chat_id"])
        else:
            await wa_sessions.telegram_on_message(upd["chat_id"], upd["text"])
    return {"ok": True}


@app.websocket("/ws/whatsapp/{session_id}")
async def ws_whatsapp(ws: WebSocket, session_id: str):
    ticket = ws.query_params.get("ticket", "")
    session = wa_sessions.get_authorized_session(session_id, ticket)
    if session is None:
        await ws.close(code=1008)
        return
    await ws.accept()
    wa_sessions.subscribe(session_id, ws)
    reconnect_ticket = wa_sessions.issue_subscription_ticket(session)
    await ws.send_json({
        "type": "hello",
        "provider": "telegram" if session.channel == "telegram" else whatsapp.provider(),
        "history": session.history,
        "outcome": session.outcome,
        "reconnect_ticket": reconnect_ticket,
    })
    wa_sessions.kickoff_if_subscribed(session)
    try:
        while True:
            await ws.receive_text()  # mantener viva la conexión
    except WebSocketDisconnect:
        wa_sessions.unsubscribe(session_id, ws)
    except Exception:  # noqa: BLE001
        wa_sessions.unsubscribe(session_id, ws)

# ── Feed de carritos abandonados en vivo — WebSocket ────────────────────────────
@app.websocket("/ws/carts")
async def ws_carts(ws: WebSocket):
    await ws.accept()
    logger.info("WS /ws/carts conectado")
    try:
        await ws.send_json({"type": "hello", "mode": "live" if provider_configured() else "mock"})
        while True:
            await asyncio.sleep(random.uniform(3.5, 6.5))
            cart = random_cart()
            cart["type"] = "cart"
            cart["ts"] = time.time()
            await ws.send_json(cart)
    except WebSocketDisconnect:
        logger.info("WS /ws/carts desconectado")
    except Exception as exc:  # noqa: BLE001
        logger.warning("WS carts error: %s", exc)


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT", "8000"))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=False)
