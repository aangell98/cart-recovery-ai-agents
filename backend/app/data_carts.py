"""Datos ficticios para el backend EN VIVO del motor de Recuperación de Carritos.

Refleja el catálogo del frontend (recuperacion-carritos/src/data/cart.ts) para que el
selector coincida, y añade un generador de carritos para el feed del radar en tiempo real.
Todo es ilustrativo para demo.
"""

from __future__ import annotations

import random
import time

# ── Carritos abandonados (coinciden con el frontend: c1..c7) ───────────────────
CARTS: list[dict] = [
    {
        "id": "c1", "customer": "Marta Ribas Oller", "initials": "MR", "product": "Hogar",
        "premium": 540, "stage": "Pago", "reason": "precio", "mins_ago": 8, "recov_prob": 88,
        "channel": "WhatsApp", "delay": "en 2 horas", "incentive": "−10% primer año (fidelidad)",
        "segment": "Particular · Select",
        "signals": ["72 s en la pantalla de precio", "Volvió 2 veces al desglose",
                    "No introdujo tarjeta", "Cliente bancario vinculado"],
    },
    {
        "id": "c2", "customer": "Diego Pascual Vives", "initials": "DP", "product": "Auto",
        "premium": 690, "stage": "Datos", "reason": "friccion", "mins_ago": 14, "recov_prob": 81,
        "channel": "WhatsApp", "delay": "en 1 hora", "incentive": "Precarga de datos del vehículo",
        "segment": "Particular · Estándar",
        "signals": ["Abandonó al pedir el permiso de circulación", "Sesión móvil", "Cotización completada"],
    },
    {
        "id": "c3", "customer": "Lucía Herrero Mas", "initials": "LH", "product": "Salud",
        "premium": 1180, "stage": "Precio", "reason": "comparando", "mins_ago": 22, "recov_prob": 74,
        "channel": "WhatsApp", "delay": "hoy 18:30", "incentive": "Comparativa de cuadro médico",
        "segment": "Particular · Premium",
        "signals": ["Abrió comparador externo", "Alta prima — alto valor", 'Buscó "cuadro médico Madrid"'],
    },
    {
        "id": "c4", "customer": "Familia Cortés Lai", "initials": "CL", "product": "Mascotas",
        "premium": 240, "stage": "Personalización", "reason": "distraccion", "mins_ago": 33, "recov_prob": 69,
        "channel": "WhatsApp", "delay": "esta tarde", "incentive": "Retomar en 1 clic",
        "segment": "Particular · Joven",
        "signals": ["Salió tras añadir mascota", "Pico de actividad nocturna", "App instalada"],
    },
    {
        "id": "c5", "customer": "Andrés Polo Gil", "initials": "AP", "product": "Vida",
        "premium": 720, "stage": "Precio", "reason": "dudas", "mins_ago": 41, "recov_prob": 66,
        "channel": "WhatsApp", "delay": "mañana 10:00", "incentive": "Explicación de coberturas",
        "segment": "Particular · Estándar",
        "signals": ["Pasó por FAQ de beneficiarios", "No completó el capital", "Edad 38"],
    },
    {
        "id": "c6", "customer": "Nerea Vidal Sanz", "initials": "NV", "product": "Hogar",
        "premium": 480, "stage": "Pago", "reason": "documentacion", "mins_ago": 52, "recov_prob": 61,
        "channel": "WhatsApp", "delay": "en 3 horas", "incentive": "Carga asistida de la escritura",
        "segment": "Particular · Select",
        "signals": ["Faltó adjuntar referencia catastral", "Casi cierra el pago", "Cliente nuevo"],
    },
    {
        "id": "c7", "customer": "Hugo Marín Tena", "initials": "HM", "product": "Viaje",
        "premium": 95, "stage": "Cotización", "reason": "distraccion", "mins_ago": 64, "recov_prob": 54,
        "channel": "WhatsApp", "delay": "antes del viaje", "incentive": "Cobertura lista en 30 s",
        "segment": "Particular · Joven",
        "signals": ['Buscó "seguro viaje" y salió', "Destino con fecha próxima", "Sin póliza de viaje"],
    },
]

CART_BY_ID = {c["id"]: c for c in CARTS}

PRODUCT_EMOJI = {
    "Hogar": "🏠", "Auto": "🚗", "Salud": "🩺", "Vida": "💛",
    "Decesos": "🕊️", "Mascotas": "🐾", "Viaje": "✈️",
}


def cart_summary() -> list[dict]:
    """Versión completa de los carritos para el selector/feed del frontend."""
    return [dict(c) for c in CARTS]


# ── Generador de carritos para el feed EN VIVO (radar) ─────────────────────────
_FEED_NAMES = [
    ("Sara Quintana Ruiz", "SQ"), ("Iván Lozano Pérez", "IL"), ("Claudia Reyes Mora", "CR"),
    ("Bruno Castaño Gil", "BC"), ("Paula Méndez Soto", "PM"), ("Álvaro Sanz Bravo", "AS"),
    ("Elena Cano Vargas", "EC"), ("Marc Ferré Roca", "MF"), ("Noa Iglesias Pla", "NI"),
    ("Rubén Aguado Gil", "RA"), ("Daniela Prats Sala", "DP"), ("Jorge Tena Bonet", "JT"),
]
_FEED_PRODUCTS = [
    ("Hogar", (380, 640)), ("Auto", (480, 820)), ("Salud", (740, 1320)),
    ("Vida", (520, 900)), ("Mascotas", (180, 320)), ("Viaje", (60, 160)),
]
_FEED_STAGES = ["Cotización", "Personalización", "Precio", "Datos", "Pago"]
_FEED_REASONS = ["precio", "distraccion", "dudas", "comparando", "friccion", "documentacion"]
_FEED_SIGNALS = {
    "precio": ["Tiempo alto en pantalla de precio", "Volvió al desglose", "No introdujo tarjeta"],
    "distraccion": ["Salió a mitad del paso", "Sesión móvil corta", "Pico de actividad nocturna"],
    "dudas": ["Pasó por las FAQ de coberturas", "No completó la personalización", "Releyó el condicionado"],
    "comparando": ["Abrió un comparador externo", "Alta prima — alto valor", "Buscó alternativas"],
    "friccion": ["Abandonó al pedir documentación", "Error en el formulario", "Sesión móvil"],
    "documentacion": ["Faltó un documento por adjuntar", "Casi cierra el pago", "Cliente nuevo"],
}


def random_cart() -> dict:
    """Genera un carrito abandonado nuevo para el feed en tiempo real."""
    name, initials = random.choice(_FEED_NAMES)
    product, (lo, hi) = random.choice(_FEED_PRODUCTS)
    reason = random.choice(_FEED_REASONS)
    stage = random.choice(_FEED_STAGES)
    premium = random.randint(lo, hi)
    recov = random.randint(48, 92)
    return {
        "id": f"live-{int(time.time() * 1000)}",
        "customer": name, "initials": initials, "product": product,
        "premium": premium, "stage": stage, "reason": reason, "mins_ago": random.randint(1, 6),
        "recov_prob": recov, "channel": "WhatsApp", "delay": "ahora",
        "incentive": "—", "segment": "Particular", "signals": list(_FEED_SIGNALS[reason]),
    }
