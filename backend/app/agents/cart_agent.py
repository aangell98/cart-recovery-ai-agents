"""Agente de Recuperación de Carritos.

Dos capacidades, ambas en streaming sobre Azure OpenAI (con fallback mock):

1. ``diagnose(cart)`` — analiza el journey y las señales del carrito abandonado y deduce
   EN VIVO el motivo del abandono y la mejor estrategia (canal, momento, incentivo). Hace
   streaming del razonamiento y termina con un diagnóstico estructurado (JSON).

2. ``converse(...)`` — agente CONVERSACIONAL que escribe al cliente por WhatsApp para
   recuperar la venta: redacta el primer mensaje y responde en tiempo real a las objeciones
   del cliente, fundamentando las dudas de cobertura en la base de conocimiento. Cuando el
   cliente acepta, cierra la venta (señal ``closed``).
"""

from __future__ import annotations

import asyncio
import json
import os
import re
from collections.abc import AsyncIterator

from .llm import chat_stream, MarkerSplitter
from brand import BRAND_NAME

# Base de conocimiento compartida para que el agente responda dudas de cobertura
# con la VERDAD del producto.
_KB_PATH = os.path.join(os.path.dirname(__file__), "..", "knowledge", "knowledge_base.md")
try:
    with open(_KB_PATH, encoding="utf-8") as _f:
        KNOWLEDGE = _f.read()
except OSError:
    KNOWLEDGE = ""

DIAG_MARKER = "###DIAG###"
CLOSE_MARKER = "[[CERRADO]]"
LOST_MARKER = "[[PERDIDO]]"
ANALYSIS_MARKER = "###ANALISIS###"

PRODUCT_EMOJI = {
    "Hogar": "🏠", "Auto": "🚗", "Salud": "🩺", "Vida": "💛",
    "Decesos": "🕊️", "Mascotas": "🐾", "Viaje": "✈️",
}

# ── 1) Agente de diagnóstico ───────────────────────────────────────────────────
DIAG_SYSTEM = f"""Eres el **motor de diagnóstico de recuperación de carritos** de {BRAND_NAME}.
Recibes un carrito de seguro ABANDONADO (cliente, producto, prima, etapa en la que abandonó y
señales de comportamiento) y debes deducir, EN TIEMPO REAL, por qué lo abandonó y cuál es la
mejor estrategia para recuperarlo.

Primero RAZONA en voz alta de forma breve (2-4 frases, español de España): qué señales son las
más reveladoras, qué indica la etapa del journey y a qué motivo real apuntan, y cuál es el mejor
gancho para recuperar al cliente. Refiérete al cliente por su nombre. No te repitas.

Después escribe en una línea nueva exactamente {DIAG_MARKER} y a continuación SOLO un objeto JSON
válido (sin ```), con esta forma EXACTA:
{{
  "reason_key": "precio|distraccion|dudas|comparando|friccion|documentacion",
  "reason_label": "<etiqueta corta del motivo>",
  "recoverability": <entero 0-100>,
  "signals_used": ["<señal 1>", "<señal 2>"],
  "channel": "WhatsApp|Email|Llamada|SMS|Push app",
  "timing": "<cuándo contactar, p.ej. 'En 2 horas' u 'Hoy 18:30'>",
  "incentive": "<incentivo concreto a ofrecer, o '—'>",
  "premium_now": <entero, prima anual actual>,
  "premium_after": <entero, prima tras el incentivo; igual a premium_now si no hay descuento>,
  "rationale": "<una frase con la recomendación accionable>"
}}
La recuperabilidad debe ser coherente con la fuerza de las señales y la etapa (cuanto más cerca
del pago, más recuperable). Si el motivo es precio, ofrece un incentivo realista (p. ej. −10%).
Sé realista con las cifras."""


def _cart_prompt(cart: dict) -> str:
    señales = "\n".join(f"- {s}" for s in cart.get("signals", []))
    return (
        f"CARRITO ABANDONADO\n"
        f"Cliente: {cart.get('customer')} ({cart.get('segment', '—')})\n"
        f"Producto: seguro de {cart.get('product')} · prima {cart.get('premium')} €/año\n"
        f"Etapa donde abandonó: {cart.get('stage')}\n"
        f"Hace: {cart.get('mins_ago', '—')} min\n"
        f"Señales de comportamiento:\n{señales}"
    )


def _parse_json_tail(tail: str) -> dict | None:
    tail = tail.strip()
    if not tail:
        return None
    tail = re.sub(r"^```(?:json)?", "", tail).strip()
    tail = re.sub(r"```$", "", tail).strip()
    m = re.search(r"\{.*\}", tail, re.DOTALL)
    if not m:
        return None
    try:
        return json.loads(m.group(0))
    except json.JSONDecodeError:
        return None


async def diagnose(cart: dict) -> AsyncIterator[dict]:
    """Eventos de streaming del diagnóstico de un carrito.

    Eventos:
      {"type": "reasoning", "text": str}        — fragmento del razonamiento
      {"type": "done", "diagnosis": {...}, "usage": {...}, "mode": "live"|"mock"}
    """
    messages = [
        {"role": "system", "content": DIAG_SYSTEM},
        {"role": "user", "content": _cart_prompt(cart)},
    ]
    splitter = MarkerSplitter(DIAG_MARKER)
    usage: dict = {}

    try:
        async for ev in chat_stream(messages, max_tokens=900):
            if ev["type"] == "usage":
                usage = {k: ev[k] for k in ("prompt_tokens", "completion_tokens") if ev.get(k) is not None}
                continue
            emit = splitter.feed(ev["text"])
            if emit:
                yield {"type": "reasoning", "text": emit}
        tail_emit = splitter.flush()
        if tail_emit:
            yield {"type": "reasoning", "text": tail_emit}
    except Exception:  # noqa: BLE001 — fallback para que la demo nunca se rompa
        async for ev in _mock_diagnose(cart):
            yield ev
        return

    diag = _parse_json_tail(splitter.tail)
    if not diag:
        async for ev in _mock_diagnose(cart, reasoning=False):
            yield ev
        return
    yield {"type": "done", "diagnosis": _normalize_diag(cart, diag), "usage": usage, "mode": "live"}


def _normalize_diag(cart: dict, diag: dict) -> dict:
    """Rellena huecos del diagnóstico del modelo con datos coherentes del carrito."""
    diag.setdefault("reason_key", cart.get("reason", "precio"))
    diag.setdefault("reason_label", "Bloqueo en la contratación")
    diag.setdefault("recoverability", cart.get("recov_prob", 70))
    diag.setdefault("signals_used", cart.get("signals", [])[:3])
    diag.setdefault("channel", cart.get("channel", "WhatsApp"))
    diag.setdefault("timing", cart.get("delay", "ahora"))
    diag.setdefault("incentive", cart.get("incentive", "—"))
    diag.setdefault("premium_now", cart.get("premium", 0))
    diag.setdefault("premium_after", cart.get("premium", 0))
    diag.setdefault("rationale", "Recuperar la venta resolviendo el bloqueo detectado.")
    return diag


# ── 2) Agente conversacional (WhatsApp bidireccional) ──────────────────────────
def _conv_system(cart: dict, diag: dict) -> str:
    name = cart.get("customer", "el cliente")
    product = cart.get("product", "seguro")
    premium_now = diag.get("premium_now", cart.get("premium", 0))
    premium_after = diag.get("premium_after", premium_now)
    incentive = diag.get("incentive", "—")
    price_line = f"{premium_now} €/año"
    if premium_after and premium_after != premium_now:
        price_line += f" (con el incentivo aprobado: {premium_after} €/año)"
    señales = ", ".join(cart.get("signals", []))

    return f"""Eres el **asistente de recuperación de {BRAND_NAME}**. Escribes al CLIENTE por
WhatsApp para ayudarle a TERMINAR la contratación de su seguro de {product} que dejó a medias.
Hablas en nombre de {BRAND_NAME}, en español de España, con tono cercano, humano y honesto,
estilo mensajería: frases cortas, naturales, con algún emoji con moderación.

CONTEXTO DEL CARRITO (úsalo, no lo recites literalmente):
- Cliente: {name} ({cart.get('segment', '—')})
- Producto: seguro de {product} · prima {price_line}
- Abandonó en la etapa: {cart.get('stage')}
- Motivo diagnosticado: {diag.get('reason_label', '—')}
- Incentivo aprobado que PUEDES ofrecer: {incentive}
- Señales: {señales}

OBJETIVO: recuperar la venta resolviendo el bloqueo REAL del cliente, con empatía:
- Si el bloqueo es el precio: reconócelo, aporta valor y ofrece el incentivo aprobado. NO inventes
  otros descuentos ni bajes el precio por debajo del incentivo aprobado.
- Si son dudas de cobertura: responde con la VERDAD según el CONOCIMIENTO de abajo y tranquiliza.
- Si está comparando: sé honesto sobre las ventajas reales (cuadro médico, asistencia, precio final
  con su ventaja de cliente). Nunca critiques a la competencia con datos inventados.
- Si fue distracción o fricción: pónselo MUY fácil, ofrécele retomar justo donde lo dejó en 1 clic.

REGLAS ESTRICTAS:
- No inventes coberturas, cifras, plazos ni descuentos que no estén aquí o en el CONOCIMIENTO.
- Mensajes BREVES: 1-3 frases por turno. Solo te presentas en el PRIMER mensaje.
- Escribe en TEXTO PLANO de WhatsApp: NADA de markdown ni asteriscos para resaltar (no uses ** **).
  Si quieres enfatizar algo, hazlo con las palabras, no con símbolos.
- Eres honesto: si algo no lo cubre la póliza o no lo sabes, dilo con claridad.
- Cuando el cliente acepte o quiera terminar, confírmalo con calidez, dile que retoma justo donde lo
  dejó con este enlace 🔗 «Completar mi seguro de {product}», y añade al FINAL, separado por un
  espacio, exactamente {CLOSE_MARKER}. NUNCA escribas {CLOSE_MARKER} si el cliente aún no ha aceptado.
- Si el cliente rechaza con claridad o no quiere continuar (p. ej. «no me interesa», «déjalo»,
  «me lo pienso y ya os digo»), NO insistas más de una vez. Puedes intentar UNA última objeción
  natural; si el «no» se mantiene, respétalo: despídete con amabilidad, agradece su tiempo, deja la
  puerta abierta (la cotización queda guardada) y añade al FINAL, separado por un espacio,
  exactamente {LOST_MARKER}. Nunca uses {LOST_MARKER} si el cliente todavía no ha rechazado.

=== CONOCIMIENTO (para responder dudas de cobertura con la verdad) ===
{KNOWLEDGE}
=== FIN CONOCIMIENTO ==="""


_KICKOFF_INSTRUCTION = (
    "(Inicia tú la conversación: el cliente acaba de abandonar el carrito. Escríbele el PRIMER "
    "mensaje de WhatsApp para retomar el contacto. Preséntate brevemente, menciona con naturalidad "
    "el seguro que dejó a medias y abre la conversación según el motivo diagnosticado. No cierres "
    "la venta todavía ni uses el marcador de cierre.)"
)


async def converse(
    cart: dict,
    diag: dict,
    history: list[dict] | None = None,
    user_message: str | None = None,
    kickoff: bool = False,
) -> AsyncIterator[dict]:
    """Eventos de streaming de un turno de la conversación de recuperación.

    Eventos:
      {"type": "token", "text": str}                        — fragmento del mensaje del agente
      {"type": "done", "outcome": "won"|"lost"|"open", "closed": bool, "usage": {...}, "mode": ...}
    """
    messages: list[dict] = [{"role": "system", "content": _conv_system(cart, diag)}]
    for h in (history or [])[-10:]:
        role = "assistant" if h.get("who") == "agent" else "user"
        messages.append({"role": role, "content": h.get("text", "")})
    messages.append({"role": "user", "content": _KICKOFF_INSTRUCTION if kickoff else (user_message or "")})

    usage: dict = {}
    full = ""
    emitted = 0
    hold = max(len(CLOSE_MARKER), len(LOST_MARKER))

    def _clean(s: str) -> str:
        return s.replace(CLOSE_MARKER, "").replace(LOST_MARKER, "")

    try:
        async for ev in chat_stream(messages, max_tokens=500):
            if ev["type"] == "usage":
                usage = {k: ev[k] for k in ("prompt_tokens", "completion_tokens") if ev.get(k) is not None}
                continue
            full += ev["text"]
            safe_end = max(emitted, len(full) - hold)  # retiene la cola por si llega un marcador
            chunk = _clean(full[emitted:safe_end])
            emitted = safe_end
            if chunk:
                yield {"type": "token", "text": chunk}
        rem = _clean(full[emitted:])
        if rem:
            yield {"type": "token", "text": rem}
    except Exception:  # noqa: BLE001
        async for ev in _mock_converse(cart, diag, user_message, kickoff):
            yield ev
        return

    outcome = "won" if CLOSE_MARKER in full else "lost" if LOST_MARKER in full else "open"
    yield {"type": "done", "outcome": outcome, "closed": outcome == "won", "usage": usage, "mode": "live"}


# ── Agente de análisis post-mortem (cuando la venta NO se recupera) ─────────────
ANALYSIS_SYSTEM = f"""Eres un **analista de recuperación de ventas** de {BRAND_NAME}. Te paso un
carrito de seguro abandonado, su diagnóstico y la CONVERSACIÓN de WhatsApp en la que el cliente
finalmente NO recuperó la compra. Analiza con honestidad POR QUÉ no convirtió y da recomendaciones
accionables al equipo comercial para la próxima vez. Español de España, tono profesional y útil.

Razona en voz alta 1-2 frases y después escribe en una línea nueva exactamente {ANALYSIS_MARKER} y a
continuación SOLO un objeto JSON válido (sin ```), con esta forma EXACTA:
{{
  "reason_lost": "<motivo principal por el que no convirtió, una frase>",
  "objections": ["<objeción real del cliente>", "<otra si la hubo>"],
  "what_worked": "<qué hizo bien el agente, una frase>",
  "improvements": ["<consejo accionable 1>", "<consejo accionable 2>", "<consejo accionable 3>"],
  "retry_suggestion": "<cuándo y cómo reintentar el contacto, una frase>"
}}
Basa el análisis SOLO en lo que ocurrió en la conversación. Sé concreto, honesto y accionable."""


def _format_history(history: list[dict] | None) -> str:
    out = []
    for h in history or []:
        who = "Agente" if h.get("who") == "agent" else "Cliente"
        out.append(f"{who}: {h.get('text', '')}")
    return "\n".join(out)


async def analyze(cart: dict, diag: dict, history: list[dict] | None) -> AsyncIterator[dict]:
    """Analiza una conversación PERDIDA y devuelve aprendizajes accionables.

    Eventos:
      {"type": "reasoning", "text": str}
      {"type": "done", "analysis": {...}, "usage": {...}, "mode": "live"|"mock"}
    """
    user = (
        f"CARRITO: {cart.get('customer')} · seguro de {cart.get('product')} · "
        f"{cart.get('premium')} €/año · abandonó en {cart.get('stage')}\n"
        f"MOTIVO DIAGNOSTICADO: {diag.get('reason_label', '—')}\n"
        f"INCENTIVO OFRECIDO: {diag.get('incentive', '—')}\n\n"
        f"CONVERSACIÓN:\n{_format_history(history)}"
    )
    messages = [
        {"role": "system", "content": ANALYSIS_SYSTEM},
        {"role": "user", "content": user},
    ]
    splitter = MarkerSplitter(ANALYSIS_MARKER)
    usage: dict = {}
    try:
        async for ev in chat_stream(messages, max_tokens=700):
            if ev["type"] == "usage":
                usage = {k: ev[k] for k in ("prompt_tokens", "completion_tokens") if ev.get(k) is not None}
                continue
            emit = splitter.feed(ev["text"])
            if emit:
                yield {"type": "reasoning", "text": emit}
        tail_emit = splitter.flush()
        if tail_emit:
            yield {"type": "reasoning", "text": tail_emit}
    except Exception:  # noqa: BLE001
        async for ev in _mock_analyze(cart, diag, history):
            yield ev
        return
    analysis = _parse_json_tail(splitter.tail)
    if not analysis:
        async for ev in _mock_analyze(cart, diag, history, reasoning=False):
            yield ev
        return
    yield {"type": "done", "analysis": analysis, "usage": usage, "mode": "live"}


# ── Fallbacks mock (sin Azure): alta fidelidad para que la demo nunca se rompa ──
def _mock_reason_label(key: str) -> str:
    return {
        "precio": "Duda de precio", "distraccion": "Distracción / sin tiempo",
        "dudas": "Dudas de cobertura", "comparando": "Comparando competencia",
        "friccion": "Fricción en el proceso", "documentacion": "Falta documentación",
    }.get(key, "Bloqueo en la contratación")


async def _mock_diagnose(cart: dict, reasoning: bool = True) -> AsyncIterator[dict]:
    key = cart.get("reason", "precio")
    premium = cart.get("premium", 0)
    after = round(premium * 0.9) if key == "precio" else premium
    diag = {
        "reason_key": key, "reason_label": _mock_reason_label(key),
        "recoverability": cart.get("recov_prob", 70), "signals_used": cart.get("signals", [])[:3],
        "channel": cart.get("channel", "WhatsApp"), "timing": cart.get("delay", "ahora"),
        "incentive": cart.get("incentive", "—"), "premium_now": premium, "premium_after": after,
        "rationale": "Recuperar la venta resolviendo el bloqueo detectado por las señales.",
    }
    if reasoning:
        first = cart.get("customer", "el cliente").split(" ")[0]
        txt = (f"Analizando el carrito de {first}: abandonó en la etapa de {cart.get('stage','—')}, "
               f"y las señales apuntan a «{diag['reason_label'].lower()}». La probabilidad de "
               f"recuperación es alta, así que recomiendo contactar por {diag['channel']} "
               f"{diag['timing']}.")
        for i, w in enumerate(txt.split(" ")):
            await asyncio.sleep(0.02)
            yield {"type": "reasoning", "text": (" " if i else "") + w}
    yield {"type": "done", "diagnosis": diag, "usage": {}, "mode": "mock"}


_ACCEPT_WORDS = ("sí", "si", "vale", "ok", "okay", "quiero", "dame", "adelante", "de acuerdo",
                 "perfecto", "me convence", "lo cojo", "lo quiero", "cerramos", "venga", "genial")
_REJECT_WORDS = ("no me interesa", "no, gracias", "no gracias", "no, gr", "déjalo", "dejalo",
                 "paso", "no quiero", "no lo quiero", "ahora no", "olvídalo", "olvidalo",
                 "no me convence", "demasiado caro", "muy caro para", "no sigo", "lo dejo")


def _mock_conv_text(cart: dict, diag: dict, user_message: str | None, kickoff: bool) -> tuple[str, str]:
    first = cart.get("customer", "").split(" ")[0] or "hola"
    product = cart.get("product", "seguro")
    emoji = PRODUCT_EMOJI.get(product, "✨")
    key = diag.get("reason_key", cart.get("reason", "precio"))
    after = diag.get("premium_after", cart.get("premium", 0))
    incentive = diag.get("incentive", "—")

    if kickoff:
        openers = {
            "precio": f"Hola {first} 👋 Soy el asistente de {BRAND_NAME}. Vi que estabas a un paso de proteger tu {product.lower()} {emoji}. ¿Te quedó alguna duda con el precio?",
            "dudas": f"Hola {first} 👋 Soy tu asistente de {BRAND_NAME}. Tu seguro de {product} {emoji} estaba casi listo y vi que mirabas las coberturas. ¿Te resuelvo cualquier duda?",
            "comparando": f"Hola {first} 👋 Soy de {BRAND_NAME}. Es normal comparar antes de contratar tu {product} {emoji}. ¿Te paso una comparativa honesta para que decidas con todo claro?",
            "distraccion": f"Hola {first} 👋 Tu cotización de {product} {emoji} sigue guardada. La dejé lista para que la termines en 1 clic cuando quieras 🙂",
            "friccion": f"Hola {first} 👋 Soy el asistente de {BRAND_NAME}. Vi que el último paso de tu {product} {emoji} se complicó. Lo he simplificado: te quedan 2 datos y el resto lo precargo yo.",
            "documentacion": f"Hola {first} 👋 Tu seguro de {product} {emoji} quedó a un paso. Te ayudo a adjuntar lo que faltaba con carga asistida, sin complicaciones.",
        }
        return openers.get(key, openers["precio"]), "open"

    msg = (user_message or "").lower()
    if any(w in msg for w in _REJECT_WORDS):
        txt = (f"Lo entiendo, {first} 🙏 Gracias por tu tiempo. Te dejo la cotización guardada por si "
               f"más adelante te encaja; aquí me tienes cuando quieras. ¡Que vaya muy bien!")
        return txt, "lost"
    if any(w in msg for w in _ACCEPT_WORDS):
        txt = (f"¡Genial, {first}! 🎉 Te dejo justo donde lo dejaste para terminar en un momento.\n"
               f"🔗 Completar mi seguro de {product}")
        return txt, "won"

    replies = {
        "precio": f"Te entiendo. Por ser cliente vinculado puedo aplicarte el incentivo de fidelidad: quedaría en {after} €/año, con las mismas coberturas. ¿Te encaja así? 🙂",
        "dudas": f"Claro. Tu seguro de {product} cubre lo esencial y la asistencia 24 h. Dime qué cobertura te preocupa y te confirmo exactamente qué incluye.",
        "comparando": f"Totalmente lícito comparar. Nuestra ventaja real está en la asistencia y el precio final con tu condición de cliente: {after} €/año. ¿Quieres que te detalle qué incluye?",
        "distraccion": f"Sin problema 🙂 Lo retomas en 1 clic justo donde lo dejaste, no pierdes nada de lo avanzado. ¿Te paso el enlace?",
        "friccion": f"Lo simplifico al máximo: te quedan solo un par de datos y el resto lo precargo yo. ¿Lo terminamos ahora en 30 segundos?",
        "documentacion": f"Tranquilo, con la carga asistida lo adjuntamos en un momento y cerramos. ¿Quieres que te guíe paso a paso?",
    }
    return replies.get(key, replies["precio"]), "open"


async def _mock_converse(cart: dict, diag: dict, user_message: str | None, kickoff: bool) -> AsyncIterator[dict]:
    txt, outcome = _mock_conv_text(cart, diag, user_message, kickoff)
    for i, w in enumerate(txt.split(" ")):
        await asyncio.sleep(0.03)
        yield {"type": "token", "text": (" " if i else "") + w}
    yield {"type": "done", "outcome": outcome, "closed": outcome == "won", "usage": {}, "mode": "mock"}


# ── Fallback mock del análisis post-mortem ─────────────────────────────────────
_MOCK_ANALYSIS: dict[str, dict] = {
    "precio": {
        "reason_lost": "El cliente percibió que la prima seguía siendo alta pese al incentivo aplicado.",
        "objections": ["El precio le sigue pareciendo elevado", "Quería comparar con otra oferta"],
        "what_worked": "El agente aplicó rápido el descuento de fidelidad y mantuvo un tono cercano.",
        "improvements": [
            "Cuantificar el valor frente al precio (coberturas y asistencia que sí usa).",
            "Ofrecer una modalidad más ajustada (p. ej. franquicia) antes de darlo por perdido.",
            "Proponer fraccionar la prima en mensualidades para reducir la fricción del importe.",
        ],
        "retry_suggestion": "Reintentar en 48-72 h con una comparativa de valor y una opción de pago mensual.",
    },
    "comparando": {
        "reason_lost": "El cliente quería comparar con la competencia antes de decidir.",
        "objections": ["Está mirando otras compañías", "Duda de la diferencia real de valor"],
        "what_worked": "El agente fue honesto y no presionó, lo que protege la marca.",
        "improvements": [
            "Enviar una comparativa concreta y honesta (cuadro médico, asistencia, precio final).",
            "Destacar la ventaja de cliente vinculado con un dato tangible.",
            "Fijar un seguimiento acordado para cuando termine de comparar.",
        ],
        "retry_suggestion": "Reintentar en 3-5 días con la comparativa y un seguimiento acordado.",
    },
    "dudas": {
        "reason_lost": "Quedaron dudas de cobertura que frenaron la decisión.",
        "objections": ["No tenía claras las coberturas/carencias"],
        "what_worked": "El agente respondió con datos del condicionado.",
        "improvements": [
            "Resumir en 3 puntos lo que SÍ cubre para su caso concreto.",
            "Adjuntar el enlace al condicionado y a un ejemplo de siniestro resuelto.",
            "Ofrecer una llamada de 5 minutos con un especialista si persisten dudas.",
        ],
        "retry_suggestion": "Reintentar en 24-48 h con un resumen claro de coberturas y opción de llamada.",
    },
}


async def _mock_analyze(cart: dict, diag: dict, history: list[dict] | None, reasoning: bool = True) -> AsyncIterator[dict]:
    key = diag.get("reason_key", cart.get("reason", "precio"))
    a = _MOCK_ANALYSIS.get(key, _MOCK_ANALYSIS["precio"])
    if reasoning:
        first = cart.get("customer", "el cliente").split(" ")[0]
        txt = (f"Repasando la conversación con {first}: el bloqueo de fondo fue «{diag.get('reason_label','—').lower()}» "
               f"y no se logró revertir antes del «no». Extraigo los aprendizajes para la próxima.")
        for i, w in enumerate(txt.split(" ")):
            await asyncio.sleep(0.02)
            yield {"type": "reasoning", "text": (" " if i else "") + w}
    yield {"type": "done", "analysis": a, "usage": {}, "mode": "mock"}
