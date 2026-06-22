// =============================================================================
// Datos simulados del motor de Recuperación de Carritos de Acme.
// Ficticio y orientado a demo.
// =============================================================================
import type { Tone } from '../brand';

export type Product = 'Hogar' | 'Auto' | 'Salud' | 'Vida' | 'Decesos' | 'Mascotas' | 'Viaje';
export type Channel = 'WhatsApp' | 'Email' | 'Llamada' | 'SMS' | 'Push app';
export type Stage = 'Cotización' | 'Personalización' | 'Precio' | 'Datos' | 'Pago';
export type ReasonKey = 'precio' | 'distraccion' | 'dudas' | 'comparando' | 'friccion' | 'documentacion';

export const PRODUCT_EMOJI: Record<Product, string> = {
  Hogar: '🏠', Auto: '🚗', Salud: '🩺', Vida: '💛', Decesos: '🕊️', Mascotas: '🐾', Viaje: '✈️',
};

export const TONE_BY_REASON: Record<ReasonKey, string> = {
  precio: '#4F46E5', distraccion: '#F59E0B', dudas: '#7C3AED',
  comparando: '#0EA5E9', friccion: '#FB923C', documentacion: '#64748B',
};

export const REASONS: Record<ReasonKey, { label: string; tone: Tone; play: string }> = {
  precio:        { label: 'Duda de precio',          tone: 'red',     play: 'Aclarar valor + incentivo de fidelidad' },
  distraccion:   { label: 'Distracción / sin tiempo', tone: 'amber',   play: 'Retomar donde lo dejó, 1 clic' },
  dudas:         { label: 'Dudas de cobertura',       tone: 'violet',  play: 'Resolver dudas con el agente' },
  comparando:    { label: 'Comparando competencia',   tone: 'blue',    play: 'Comparativa + ventaja diferencial' },
  friccion:      { label: 'Fricción en el proceso',   tone: 'amber',   play: 'Simplificar pasos restantes' },
  documentacion: { label: 'Falta documentación',      tone: 'slate',   play: 'Recordatorio + carga asistida' },
};

// --- KPIs de cabecera -------------------------------------------------------
export interface Kpi {
  id: string; label: string; value: number; prefix?: string; suffix?: string; decimals?: number;
  delta: string; deltaUp: boolean; sub: string; tone: Tone;
}

export const KPIS: Kpi[] = [
  { id: 'detected', label: 'Carritos detectados hoy', value: 1742, delta: 'tiempo real', deltaUp: true, sub: 'journeys abandonados', tone: 'amber' },
  { id: 'recovered', label: 'Recuperados hoy', value: 488, delta: '+18%', deltaUp: true, sub: '28% de recuperación', tone: 'emerald' },
  { id: 'premium', label: 'Prima rescatada', value: 214900, prefix: '€', delta: '+€41k', deltaUp: true, sub: 'este mes: €2,1M', tone: 'red' },
  { id: 'time', label: 'Tiempo a la acción', value: 90, suffix: 's', delta: '−96%', deltaUp: true, sub: 'antes: ~40 h', tone: 'violet' },
];

// --- Funnel del journey -----------------------------------------------------
export interface FunnelStep { stage: Stage; entered: number; dropped: number; }
export const FUNNEL: FunnelStep[] = [
  { stage: 'Cotización',     entered: 8200, dropped: 1640 },
  { stage: 'Personalización', entered: 6560, dropped: 1180 },
  { stage: 'Precio',         entered: 5380, dropped: 2150 },
  { stage: 'Datos',          entered: 3230, dropped: 690 },
  { stage: 'Pago',           entered: 2540, dropped: 980 },
];

// --- Carritos abandonados (feed del radar) ---------------------------------
export interface Cart {
  id: string;
  customer: string;
  initials: string;
  product: Product;
  premium: number;          // prima anual
  stage: Stage;             // dónde abandonó
  reason: ReasonKey;
  minsAgo: number;
  recovProb: number;        // 0-100
  channel: Channel;
  delay: string;            // cuándo contactar
  incentive?: string;
  signals: string[];
  segment: string;
}

export const CARTS: Cart[] = [
  {
    id: 'c1', customer: 'Marta Ribas Oller', initials: 'MR', product: 'Hogar', premium: 540, stage: 'Pago',
    reason: 'precio', minsAgo: 8, recovProb: 88, channel: 'WhatsApp', delay: 'en 2 horas',
    incentive: '−10% primer año (fidelidad)', segment: 'Particular · Select',
    signals: ['72 s en la pantalla de precio', 'Volvió 2 veces al desglose', 'No introdujo tarjeta', 'Cliente bancario vinculado'],
  },
  {
    id: 'c2', customer: 'Diego Pascual Vives', initials: 'DP', product: 'Auto', premium: 690, stage: 'Datos',
    reason: 'friccion', minsAgo: 14, recovProb: 81, channel: 'Email', delay: 'en 1 hora',
    incentive: 'Precarga de datos del vehículo', segment: 'Particular · Estándar',
    signals: ['Abandonó al pedir el permiso de circulación', 'Sesión móvil', 'Cotización completada'],
  },
  {
    id: 'c3', customer: 'Lucía Herrero Mas', initials: 'LH', product: 'Salud', premium: 1180, stage: 'Precio',
    reason: 'comparando', minsAgo: 22, recovProb: 74, channel: 'Llamada', delay: 'hoy 18:30',
    incentive: 'Comparativa de cuadro médico', segment: 'Particular · Premium',
    signals: ['Abrió comparador externo', 'Alta prima — alto valor', 'Buscó "cuadro médico Madrid"'],
  },
  {
    id: 'c4', customer: 'Familia Cortés Lai', initials: 'CL', product: 'Mascotas', premium: 240, stage: 'Personalización',
    reason: 'distraccion', minsAgo: 33, recovProb: 69, channel: 'Push app', delay: 'esta tarde',
    incentive: 'Retomar en 1 clic', segment: 'Particular · Joven',
    signals: ['Salió tras añadir mascota', 'Pico de actividad nocturna', 'App instalada'],
  },
  {
    id: 'c5', customer: 'Andrés Polo Gil', initials: 'AP', product: 'Vida', premium: 720, stage: 'Precio',
    reason: 'dudas', minsAgo: 41, recovProb: 66, channel: 'WhatsApp', delay: 'mañana 10:00',
    incentive: 'Explicación de coberturas', segment: 'Particular · Estándar',
    signals: ['Pasó por FAQ de beneficiarios', 'No completó el capital', 'Edad 38'],
  },
  {
    id: 'c6', customer: 'Nerea Vidal Sanz', initials: 'NV', product: 'Hogar', premium: 480, stage: 'Pago',
    reason: 'documentacion', minsAgo: 52, recovProb: 61, channel: 'SMS', delay: 'en 3 horas',
    incentive: 'Carga asistida de la escritura', segment: 'Particular · Select',
    signals: ['Faltó adjuntar referencia catastral', 'Casi cierra el pago', 'Cliente nuevo'],
  },
  {
    id: 'c7', customer: 'Hugo Marín Tena', initials: 'HM', product: 'Viaje', premium: 95, stage: 'Cotización',
    reason: 'distraccion', minsAgo: 64, recovProb: 54, channel: 'Email', delay: 'antes del viaje',
    incentive: 'Cobertura lista en 30 s', segment: 'Particular · Joven',
    signals: ['Buscó "seguro viaje" y salió', 'Destino con fecha próxima', 'Sin póliza de viaje'],
  },
];

// --- Mix de motivos de abandono --------------------------------------------
export const REASON_MIX: { key: ReasonKey; pct: number }[] = [
  { key: 'precio', pct: 34 },
  { key: 'distraccion', pct: 24 },
  { key: 'dudas', pct: 16 },
  { key: 'comparando', pct: 12 },
  { key: 'friccion', pct: 9 },
  { key: 'documentacion', pct: 5 },
];

// --- Rendimiento por canal --------------------------------------------------
export interface ChannelPerf { channel: Channel; emoji: string; recovery: number; share: number; color: string; }
export const CHANNEL_PERF: ChannelPerf[] = [
  { channel: 'WhatsApp', emoji: '💬', recovery: 34, share: 38, color: '#25D366' },
  { channel: 'Email',    emoji: '✉️', recovery: 22, share: 27, color: '#4F46E5' },
  { channel: 'Llamada',  emoji: '📞', recovery: 41, share: 14, color: '#7C3AED' },
  { channel: 'Push app', emoji: '🔔', recovery: 19, share: 13, color: '#F59E0B' },
  { channel: 'SMS',      emoji: '📱', recovery: 17, share: 8,  color: '#0EA5E9' },
];

// --- Prima recuperada en el tiempo (14 días) -------------------------------
export const RECOVERED_TREND = [62, 71, 68, 84, 90, 102, 96, 118, 131, 124, 148, 162, 159, 188];

// --- Plantillas de mensaje por canal (generadas por el agente) -------------
export const MESSAGE_TEMPLATES: Record<string, { channelLabel: string; lines: string[] }> = {
  c1: {
    channelLabel: 'WhatsApp Business · Acme',
    lines: [
      'Hola Marta 👋 Soy el asistente de Acme.',
      'Vi que estabas a un paso de proteger tu hogar 🏠 ¿Te quedó alguna duda con el precio?',
      'Por ser cliente vinculada, te puedo aplicar un −10% el primer año: quedaría en 486 €/año.',
      'Si quieres, retomas justo donde lo dejaste 👇',
      '🔗 Completar mi seguro de Hogar',
    ],
  },
};

// --- Pasos del agente (motor de recuperación) ------------------------------
export const AGENT_STEPS = [
  { key: 'detect', label: 'Detección', text: 'Event Grid captura el abandono en el journey en tiempo real.' },
  { key: 'diagnose', label: 'Diagnóstico', text: 'El agente cruza señales y deduce el motivo del abandono.' },
  { key: 'strategy', label: 'Estrategia', text: 'Elige canal, momento e incentivo óptimos por cliente.' },
  { key: 'generate', label: 'Generación', text: 'Redacta un mensaje personalizado en la voz de la marca.' },
  { key: 'convert', label: 'Conversión', text: 'El cliente retoma y completa la compra. Prima rescatada.' },
];

// --- Ticker de eventos en vivo ---------------------------------------------
export const LIVE_TICKER: string[] = [
  'Carrito recuperado · Hogar €540 · vía WhatsApp 💬',
  'Nuevo abandono detectado en Pago · seguro de Auto',
  'Prima rescatada hoy: €214.900 (+18% vs. ayer)',
  'Diagnóstico: 34% de abandonos por duda de precio',
  'Llamada convierte al 41% en carritos de alto valor',
  'Agente generó 1.742 mensajes personalizados hoy',
  'Marta R. completó su seguro de Hogar 🎉',
];
