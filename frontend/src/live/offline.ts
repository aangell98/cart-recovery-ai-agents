import type { Analysis, CartLite, ChatTurn, Diagnosis, Health } from './api';

const carts: CartLite[] = [
  { id: 'offline-marta', customer: 'Marta Ribas Oller', initials: 'MR', product: 'Hogar', premium: 540, stage: 'Pago', reason: 'precio', mins_ago: 8, recov_prob: 88, channel: 'WhatsApp', delay: 'en 2 horas', incentive: '−10% primer año (fidelidad)', segment: 'Particular · Select', signals: ['72 s en la pantalla de precio', 'Volvió 2 veces al desglose', 'No introdujo tarjeta', 'Cliente bancario vinculado'] },
  { id: 'offline-andres', customer: 'Andrés Polo Gil', initials: 'AP', product: 'Vida', premium: 720, stage: 'Precio', reason: 'dudas', mins_ago: 41, recov_prob: 66, channel: 'WhatsApp', delay: 'mañana 10:00', incentive: 'Explicación de coberturas', segment: 'Particular · Estándar', signals: ['Pasó por FAQ de beneficiarios', 'No completó el capital', 'Edad 38'] },
  { id: 'offline-diego', customer: 'Diego Pascual Vives', initials: 'DP', product: 'Auto', premium: 690, stage: 'Datos', reason: 'friccion', mins_ago: 14, recov_prob: 81, channel: 'WhatsApp', delay: 'en 1 hora', incentive: 'Precarga de datos del vehículo', segment: 'Particular · Estándar', signals: ['Abandonó al pedir el permiso de circulación', 'Sesión móvil', 'Cotización completada'] },
];

export const offlineHealth: Health = {
  status: 'ok', mode: 'mock', azure_connected: false, deployment: 'reproducción determinista',
  service: 'offline-preservation',
};

const wait = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  const timer = window.setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { window.clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); }, { once: true });
});

async function words(text: string, receive: (part: string) => void, signal?: AbortSignal) {
  for (const word of text.split(/(\s+)/)) {
    if (!word) continue;
    await wait(24, signal);
    receive(word);
  }
}

function diagnosis(cart: CartLite): Diagnosis {
  const labels: Record<string, string> = {
    precio: 'Duda de precio', dudas: 'Dudas de cobertura', friccion: 'Fricción en el proceso',
    comparando: 'Comparando competencia', distraccion: 'Distracción / sin tiempo', documentacion: 'Falta documentación',
  };
  return {
    reason_key: cart.reason, reason_label: labels[cart.reason] ?? 'Bloqueo en la contratación',
    recoverability: cart.recov_prob, signals_used: cart.signals.slice(0, 3), channel: cart.channel,
    timing: cart.delay, incentive: cart.incentive, premium_now: cart.premium,
    premium_after: cart.reason === 'precio' ? Math.round(cart.premium * 0.9) : cart.premium,
    rationale: 'Una intervención breve por el canal preferido elimina el bloqueo detectado.',
  };
}

export async function offlineDiagnose(cart: CartLite, cb: { onStart?: (cart: CartLite) => void; onReasoning?: (text: string) => void; onDone?: (info: { diagnosis: Diagnosis; usage: unknown; mode: string }) => void; onEnd?: (elapsedMs: number) => void }, signal?: AbortSignal) {
  const started = performance.now();
  cb.onStart?.(cart);
  await words(`Las señales de ${cart.customer.split(' ')[0]} indican ${diagnosis(cart).reason_label.toLowerCase()}. Abandonó en ${cart.stage} y conserva una recuperabilidad de ${cart.recov_prob}%. Recomiendo ${cart.channel} ${cart.delay} con ${cart.incentive}.`, (text) => cb.onReasoning?.(text), signal);
  cb.onDone?.({ diagnosis: diagnosis(cart), usage: { deterministic: true }, mode: 'offline' });
  cb.onEnd?.(Math.round(performance.now() - started));
}

function normalizedPhrase(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function containsPhrase(message: string, phrases: string[]) {
  const bounded = ` ${normalizedPhrase(message)} `;
  return phrases.some((phrase) => bounded.includes(` ${normalizedPhrase(phrase)} `));
}

export function offlineOutcome(message?: string): 'won' | 'lost' | 'open' {
  const value = message ?? '';
  if (containsPhrase(value, ['no me interesa', 'no gracias', 'dejalo', 'lo dejo', 'no quiero', 'muy caro', 'paso'])) return 'lost';
  if (containsPhrase(value, ['vale me convence', 'me convence', 'quiero contratar', 'quiero seguir', 'de acuerdo', 'adelante', 'perfecto'])) return 'won';
  return 'open';
}

function agentText(cart: CartLite, diag: Diagnosis, message?: string, kickoff?: boolean) {
  const first = cart.customer.split(' ')[0];
  if (kickoff) return { text: `Hola ${first} 👋 Soy el asistente de Acme. Vi que dejaste tu seguro de ${cart.product} casi listo. ${diag.reason_key === 'precio' ? `Puedo mantenerte la opción de ${diag.premium_after} €/año. ` : ''}¿Te ayudo a terminarlo?`, outcome: 'open' as const };
  const outcome = offlineOutcome(message);
  if (outcome === 'lost') {
    return { text: `Lo entiendo, ${first} 🙏 Gracias por tu tiempo. Dejo la cotización guardada y aquí estaremos cuando te venga mejor.`, outcome: 'lost' as const };
  }
  if (outcome === 'won') {
    return { text: `¡Genial, ${first}! 🎉 Retomas justo donde lo dejaste: 🔗 Completar mi seguro de ${cart.product}`, outcome: 'won' as const };
  }
  return { text: diag.reason_key === 'precio' ? `Te entiendo. Con el incentivo aprobado se queda en ${diag.premium_after} €/año, sin cambiar coberturas. ¿Te encaja?` : `Claro. Te lo explico sin compromiso y simplifico el siguiente paso para que tardes menos de un minuto. ¿Seguimos?`, outcome: 'open' as const };
}

export async function offlineChat(args: { cart: CartLite; diagnosis: Diagnosis; history?: ChatTurn[]; message?: string; kickoff?: boolean }, cb: { onStart?: () => void; onFirstToken?: (latency: number) => void; onToken?: (text: string) => void; onDone?: (info: { outcome: 'won' | 'lost' | 'open'; closed: boolean; usage: unknown; mode: string }) => void; onEnd?: (elapsedMs: number) => void }, signal?: AbortSignal) {
  const started = performance.now();
  const result = agentText(args.cart, args.diagnosis, args.message, args.kickoff);
  cb.onStart?.();
  let first = true;
  await words(result.text, (text) => {
    if (first) { first = false; cb.onFirstToken?.(42); }
    cb.onToken?.(text);
  }, signal);
  cb.onDone?.({ outcome: result.outcome, closed: result.outcome === 'won', usage: { deterministic: true }, mode: 'offline' });
  cb.onEnd?.(Math.round(performance.now() - started));
}

export async function offlineAnalysis(args: { cart: CartLite; diagnosis: Diagnosis; history?: ChatTurn[] }, cb: { onReasoning?: (text: string) => void; onDone?: (info: { analysis: Analysis; usage: unknown; mode: string }) => void; onEnd?: (elapsedMs: number) => void }, signal?: AbortSignal) {
  const started = performance.now();
  await words('El cliente mantiene la objeción y el agente cierra la conversación con respeto. El siguiente contacto debe aportar valor antes de volver a ofrecer precio.', (text) => cb.onReasoning?.(text), signal);
  cb.onDone?.({ analysis: {
    reason_lost: 'La propuesta no resolvió por completo la prioridad económica del cliente.',
    objections: ['Precio percibido', 'Prefiere esperar antes de decidir'],
    what_worked: 'El agente fue claro, mantuvo el incentivo aprobado y no insistió indebidamente.',
    improvements: ['Presentar el ahorro antes de la prima anual', 'Ofrecer comparación de coberturas verificable', 'Reintentar solo con una novedad relevante'],
    retry_suggestion: 'Recontactar en 30 días con una propuesta de valor nueva y consentimiento vigente.',
  }, usage: { deterministic: true }, mode: 'offline' });
  cb.onEnd?.(Math.round(performance.now() - started));
}

export function offlineCartFeed(onCart: (cart: CartLite) => void, onStatus?: (open: boolean) => void) {
  onStatus?.(true);
  let index = 0;
  const id = window.setInterval(() => {
    const source = carts[index++ % carts.length];
    onCart({ ...source, id: `${source.id}-feed-${index}`, mins_ago: 0 });
  }, 5500);
  return () => { window.clearInterval(id); onStatus?.(false); };
}

export const offlineCarts = () => carts.map((cart) => ({ ...cart }));
