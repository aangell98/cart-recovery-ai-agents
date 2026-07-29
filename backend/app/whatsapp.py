"""Puente de WhatsApp para el agente de recuperación de carritos.

Capa de proveedor agnóstica que permite que la conversación de recuperación ocurra por
**WhatsApp de verdad**: el agente envía mensajes al móvil del cliente y los mensajes que el
cliente escribe desde WhatsApp entran por un webhook. La pantalla del demo refleja la
conversación en vivo (vía WebSocket) exactamente igual que en el modo PC.

Proveedores soportados (autodetectados por variables de entorno):
  - ``twilio`` — Twilio WhatsApp (incl. sandbox). El camino más rápido para una demo en vivo.
  - ``meta``   — WhatsApp Cloud API de Meta (número de pruebas gratuito).
  - ``acs``    — Azure Communication Services · Advanced Messaging (la vía nativa de Microsoft).
  - ``sim``    — Modo simulado para pruebas locales sin proveedor (envío no-op; el webhook
                 acepta un JSON {from, text}).

Variables de entorno (ver .env.example):
  WHATSAPP_PROVIDER          (opcional) — fuerza el proveedor: twilio|meta|acs|sim|none
  WHATSAPP_BUSINESS_NUMBER   (opcional) — número que el cliente escribe (solo para mostrar)
  # Twilio
  TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_WHATSAPP_FROM (p.ej. whatsapp:+14155238886)
  # Meta Cloud API
  META_WA_TOKEN, META_WA_PHONE_ID, META_WA_VERIFY_TOKEN
  # Azure Communication Services
  ACS_CONNECTION_STRING, ACS_CHANNEL_ID
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import logging
import os
from datetime import datetime, timezone
from email.utils import format_datetime
from urllib.parse import urlparse

import httpx

logger = logging.getLogger("recovery.whatsapp")


def _insecure_tls() -> bool:
    return os.environ.get("INSECURE_TLS", "false").lower() in ("1", "true", "yes")


def provider() -> str:
    """Proveedor activo, autodetectado (o forzado con WHATSAPP_PROVIDER)."""
    forced = os.environ.get("WHATSAPP_PROVIDER", "").strip().lower()
    if forced:
        return forced
    if os.environ.get("ACS_CONNECTION_STRING") and os.environ.get("ACS_CHANNEL_ID"):
        return "acs"
    if os.environ.get("META_WA_TOKEN") and os.environ.get("META_WA_PHONE_ID"):
        return "meta"
    if os.environ.get("TWILIO_ACCOUNT_SID") and os.environ.get("TWILIO_AUTH_TOKEN"):
        return "twilio"
    return "none"


def configured() -> bool:
    """¿Hay un proveedor capaz de enviar/recibir por WhatsApp de verdad?"""
    return provider() in ("twilio", "meta", "acs", "sim")


def business_number() -> str:
    return os.environ.get("WHATSAPP_BUSINESS_NUMBER", "") or os.environ.get("TWILIO_WHATSAPP_FROM", "").replace("whatsapp:", "")


def normalize_phone(raw: str) -> str:
    """Normaliza a E.164 simple: quita 'whatsapp:' y espacios."""
    return (raw or "").replace("whatsapp:", "").replace(" ", "").strip()


def verify_webhook(headers: object, raw: bytes, form: dict | None, url: str) -> bool:
    """Verify the configured provider before parsing a delivery payload."""
    p = provider()
    get = getattr(headers, "get", lambda *_: "")
    if p == "sim":
        return True
    if p == "twilio":
        token = os.environ.get("TWILIO_AUTH_TOKEN", "")
        signature = get("X-Twilio-Signature", "")
        signed = url + "".join(f"{key}{form[key]}" for key in sorted(form or {}))
        expected = base64.b64encode(hmac.new(token.encode(), signed.encode(), hashlib.sha1).digest()).decode()
        return bool(token and signature and hmac.compare_digest(expected, signature))
    if p == "meta":
        token = os.environ.get("META_WA_APP_SECRET", "")
        signature = get("X-Hub-Signature-256", "")
        expected = "sha256=" + hmac.new(token.encode(), raw, hashlib.sha256).hexdigest()
        return bool(token and signature and hmac.compare_digest(expected, signature))
    if p == "acs":
        expected = os.environ.get("ACS_WEBHOOK_SECRET", "")
        supplied = get("X-Recovery-ACS-Webhook-Token", "")
        return bool(expected and supplied and hmac.compare_digest(expected, supplied))
    return False


# ── Envío ──────────────────────────────────────────────────────────────────────
async def send_message(to: str, text: str) -> None:
    """Envía un mensaje de WhatsApp al cliente según el proveedor configurado."""
    p = provider()
    try:
        if p == "twilio":
            await _twilio_send(to, text)
        elif p == "meta":
            await _meta_send(to, text)
        elif p == "acs":
            await _acs_send(to, text)
        elif p == "sim":
            logger.info("[sim] WhatsApp → %s: %s", normalize_phone(to), text[:80])
        # 'none': no-op (modo PC)
    except Exception as exc:  # noqa: BLE001 — no romper el flujo del agente si el envío falla
        logger.warning("Envío WhatsApp (%s) falló: %s", p, exc)


async def _twilio_send(to: str, text: str) -> None:
    sid = os.environ["TWILIO_ACCOUNT_SID"]
    token = os.environ["TWILIO_AUTH_TOKEN"]
    frm = os.environ.get("TWILIO_WHATSAPP_FROM", "whatsapp:+14155238886")
    to_ = to if to.startswith("whatsapp:") else f"whatsapp:{normalize_phone(to)}"
    async with httpx.AsyncClient(verify=not _insecure_tls(), timeout=20) as c:
        r = await c.post(
            f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json",
            auth=(sid, token),
            data={"From": frm, "To": to_, "Body": text},
        )
        r.raise_for_status()


async def _meta_send(to: str, text: str) -> None:
    token = os.environ["META_WA_TOKEN"]
    phone_id = os.environ["META_WA_PHONE_ID"]
    to_ = normalize_phone(to).lstrip("+")
    async with httpx.AsyncClient(verify=not _insecure_tls(), timeout=20) as c:
        r = await c.post(
            f"https://graph.facebook.com/v21.0/{phone_id}/messages",
            headers={"Authorization": f"Bearer {token}"},
            json={"messaging_product": "whatsapp", "to": to_, "type": "text", "text": {"body": text}},
        )
        r.raise_for_status()


def _parse_acs_connection_string(cs: str) -> tuple[str, bytes]:
    endpoint, key = "", ""
    for part in cs.split(";"):
        if part.lower().startswith("endpoint="):
            endpoint = part.split("=", 1)[1]
        elif part.lower().startswith("accesskey="):
            key = part.split("=", 1)[1]
    return endpoint.rstrip("/"), base64.b64decode(key)


async def _acs_send(to: str, text: str) -> None:
    """Azure Communication Services · Advanced Messaging (WhatsApp), auth HMAC."""
    endpoint, key = _parse_acs_connection_string(os.environ["ACS_CONNECTION_STRING"])
    channel_id = os.environ["ACS_CHANNEL_ID"]
    api_version = os.environ.get("ACS_API_VERSION", "2024-08-30")
    url = f"{endpoint}/messages?api-version={api_version}"
    import json as _json
    payload = _json.dumps({
        "channelRegistrationId": channel_id,
        "to": [normalize_phone(to)],
        "kind": "text",
        "content": text,
    }).encode("utf-8")

    parsed = urlparse(url)
    host = parsed.netloc
    path_and_query = parsed.path + ("?" + parsed.query if parsed.query else "")
    content_hash = base64.b64encode(hashlib.sha256(payload).digest()).decode()
    date_str = format_datetime(datetime.now(timezone.utc), usegmt=True)
    string_to_sign = f"POST\n{path_and_query}\n{date_str};{host};{content_hash}"
    signature = base64.b64encode(hmac.new(key, string_to_sign.encode("utf-8"), hashlib.sha256).digest()).decode()
    headers = {
        "Content-Type": "application/json",
        "x-ms-date": date_str,
        "x-ms-content-sha256": content_hash,
        "Authorization": f"HMAC-SHA256 SignedHeaders=x-ms-date;host;x-ms-content-sha256&Signature={signature}",
    }
    async with httpx.AsyncClient(verify=not _insecure_tls(), timeout=20) as c:
        r = await c.post(url, content=payload, headers=headers)
        r.raise_for_status()


# ── Recepción (parseo del webhook entrante) ────────────────────────────────────
def parse_inbound(content_type: str, raw: bytes, form: dict | None, js: object | None) -> list[dict]:
    """Devuelve [{'from': e164, 'text': str}] a partir del cuerpo del webhook.

    Soporta los formatos de Twilio (form), Meta (json), ACS Event Grid (json array) y
    el formato genérico/sim {from, text}.
    """
    p = provider()
    out: list[dict] = []

    # Twilio: application/x-www-form-urlencoded con From / Body
    if p == "twilio" and form and ("From" in form or "Body" in form):
        frm = normalize_phone(form.get("From", ""))
        body = form.get("Body", "")
        if frm and body:
            out.append({"from": frm, "text": body})
        return out

    if isinstance(js, dict):
        # Generic payloads are deliberately accepted only in local simulation mode.
        if p == "sim" and "from" in js and ("text" in js or "body" in js):
            out.append({"from": normalize_phone(str(js["from"])), "text": str(js.get("text") or js.get("body"))})
            return out
        # Meta Cloud API
        if p == "meta":
            try:
                for entry in js.get("entry", []):
                    for change in entry.get("changes", []):
                        value = change.get("value", {})
                        for msg in value.get("messages", []):
                            if msg.get("type") == "text":
                                out.append({"from": normalize_phone(msg.get("from", "")), "text": msg.get("text", {}).get("body", "")})
                if out:
                    return out
            except (AttributeError, TypeError):
                pass

    # ACS Event Grid: lista de eventos
    events = js if isinstance(js, list) else ([js] if isinstance(js, dict) else [])
    if p != "acs":
        return out
    for ev in events:
        if not isinstance(ev, dict):
            continue
        etype = ev.get("eventType") or ev.get("type", "")
        data = ev.get("data", {})
        if "AdvancedMessageReceived" in etype:
            frm = normalize_phone(data.get("from", ""))
            text = data.get("content") or (data.get("message") or {}).get("content", "")
            if frm and text:
                out.append({"from": frm, "text": text})
    return out


def eventgrid_validation_response(js: object) -> dict | None:
    """Maneja el handshake de validación de Event Grid (ACS). Devuelve la respuesta o None."""
    events = js if isinstance(js, list) else ([js] if isinstance(js, dict) else [])
    for ev in events:
        if isinstance(ev, dict) and ev.get("eventType") == "Microsoft.EventGrid.SubscriptionValidationEvent":
            code = ev.get("data", {}).get("validationCode")
            if code:
                return {"validationResponse": code}
    return None
