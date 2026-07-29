// =============================================================================
// Cliente del backend EN VIVO (FastAPI · Azure OpenAI) del motor de Recuperación.
// SSE por streaming con fetch + ReadableStream; WebSocket para el feed de carritos.
// =============================================================================
import { useEffect, useState } from 'react';
import {
  offlineAnalysis, offlineCartFeed, offlineCarts, offlineChat, offlineDiagnose, offlineHealth,
} from './offline';
export { boundedReconnectDelay, isCurrentSocketLifecycle } from './reconnect';

export const OFFLINE_DEMO = (import.meta as any).env?.VITE_OFFLINE_DEMO === 'true';


export const LIVE_API: string =
  (import.meta as any).env?.VITE_LIVE_API?.replace(/\/$/, '') ||
  (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:8000');

export const LIVE_WS: string = LIVE_API.replace(/^http/, 'ws');

export interface Health {
  status: string;
  mode: 'live' | 'mock';
  azure_connected: boolean;
  deployment: string | null;
  service: string;
  whatsapp?: { configured: boolean; provider: string; business_number: string };
  telegram?: { configured: boolean; bot_username: string };
}

export interface CartLite {
  id: string;
  customer: string;
  initials: string;
  product: string;
  premium: number;
  stage: string;
  reason: string;
  mins_ago: number;
  recov_prob: number;
  channel: string;
  delay: string;
  incentive: string;
  signals: string[];
  segment: string;
}

export interface Diagnosis {
  reason_key: string;
  reason_label: string;
  recoverability: number;
  signals_used: string[];
  channel: string;
  timing: string;
  incentive: string;
  premium_now: number;
  premium_after: number;
  rationale: string;
}

export async function getHealth(signal?: AbortSignal): Promise<Health> {
  if (OFFLINE_DEMO) return offlineHealth;
  const r = await fetch(`${LIVE_API}/api/health`, { signal });
  if (!r.ok) throw new Error(`health ${r.status}`);
  return r.json();
}

export async function getCarts(): Promise<CartLite[]> {
  if (OFFLINE_DEMO) return offlineCarts();
  const r = await fetch(`${LIVE_API}/api/carts`);
  if (!r.ok) throw new Error(`carts ${r.status}`);
  const data = await r.json();
  return data.carts as CartLite[];
}

type SSEHandler = (ev: any) => void;

async function streamSSE(path: string, body: unknown, onEvent: SSEHandler, signal?: AbortSignal): Promise<void> {
  const res = await fetch(`${LIVE_API}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let idx: number;
    while ((idx = buf.indexOf('\n\n')) !== -1) {
      const raw = buf.slice(0, idx);
      buf = buf.slice(idx + 2);
      const dataLine = raw.split('\n').find((l) => l.startsWith('data: '));
      if (!dataLine) continue;
      try {
        onEvent(JSON.parse(dataLine.slice(6)));
      } catch {
        /* ignora líneas mal formadas */
      }
    }
  }
}

// --- Diagnóstico del carrito -------------------------------------------------
export interface DiagnoseCallbacks {
  onStart?: (cart: { id: string; customer: string; product: string }) => void;
  onReasoning?: (text: string) => void;
  onDone?: (info: { diagnosis: Diagnosis; usage: any; mode: string }) => void;
  onEnd?: (elapsedMs: number) => void;
  onError?: (message: string) => void;
}

export function streamDiagnose(cart: CartLite, cb: DiagnoseCallbacks, signal?: AbortSignal): Promise<void> {
  if (OFFLINE_DEMO) return offlineDiagnose(cart, cb, signal);
  return streamSSE('/api/recovery/diagnose', { cart }, (ev) => {
    switch (ev.type) {
      case 'start': cb.onStart?.(ev.cart); break;
      case 'reasoning': cb.onReasoning?.(ev.text); break;
      case 'done': cb.onDone?.({ diagnosis: ev.diagnosis, usage: ev.usage ?? {}, mode: ev.mode }); break;
      case 'end': cb.onEnd?.(ev.elapsed_ms); break;
      case 'error': cb.onError?.(ev.message); break;
    }
  }, signal);
}

// --- Conversación de recuperación (WhatsApp bidireccional) -------------------
export interface ChatTurn { who: 'agent' | 'customer'; text: string; }

export interface RecoveryChatCallbacks {
  onStart?: () => void;
  onFirstToken?: (latencyMs: number) => void;
  onToken?: (text: string) => void;
  onDone?: (info: { outcome: 'won' | 'lost' | 'open'; closed: boolean; usage: any; mode: string }) => void;
  onEnd?: (elapsedMs: number) => void;
  onError?: (message: string) => void;
}

export function streamRecoveryChat(
  args: { cart: CartLite; diagnosis: Diagnosis; history?: ChatTurn[]; message?: string; kickoff?: boolean },
  cb: RecoveryChatCallbacks,
  signal?: AbortSignal,
): Promise<void> {
  if (OFFLINE_DEMO) return offlineChat(args, cb, signal);
  return streamSSE('/api/recovery/chat', {
    cart: args.cart,
    diagnosis: args.diagnosis,
    history: args.history,
    message: args.message,
    kickoff: args.kickoff ?? false,
  }, (ev) => {
    switch (ev.type) {
      case 'start': cb.onStart?.(); break;
      case 'first_token': cb.onFirstToken?.(ev.latency_ms); break;
      case 'token': cb.onToken?.(ev.text); break;
      case 'done': cb.onDone?.({ outcome: ev.outcome ?? (ev.closed ? 'won' : 'open'), closed: !!ev.closed, usage: ev.usage ?? {}, mode: ev.mode }); break;
      case 'end': cb.onEnd?.(ev.elapsed_ms); break;
      case 'error': cb.onError?.(ev.message); break;
    }
  }, signal);
}

// --- Análisis post-mortem (venta no recuperada) ------------------------------
export interface Analysis {
  reason_lost: string;
  objections: string[];
  what_worked: string;
  improvements: string[];
  retry_suggestion: string;
}

export interface AnalysisCallbacks {
  onReasoning?: (text: string) => void;
  onDone?: (info: { analysis: Analysis; usage: any; mode: string }) => void;
  onEnd?: (elapsedMs: number) => void;
  onError?: (message: string) => void;
}

export function streamAnalysis(
  args: { cart: CartLite; diagnosis: Diagnosis; history?: ChatTurn[] },
  cb: AnalysisCallbacks,
  signal?: AbortSignal,
): Promise<void> {
  if (OFFLINE_DEMO) return offlineAnalysis(args, cb, signal);
  return streamSSE('/api/recovery/analysis', {
    cart: args.cart, diagnosis: args.diagnosis, history: args.history,
  }, (ev) => {
    switch (ev.type) {
      case 'reasoning': cb.onReasoning?.(ev.text); break;
      case 'done': cb.onDone?.({ analysis: ev.analysis, usage: ev.usage ?? {}, mode: ev.mode }); break;
      case 'end': cb.onEnd?.(ev.elapsed_ms); break;
      case 'error': cb.onError?.(ev.message); break;
    }
  }, signal);
}

// --- WhatsApp real (puente bidireccional) ------------------------------------
export interface WhatsAppEvents {
  onHello?: (info: { provider: string; history: ChatTurn[]; outcome: string; reconnectTicket?: string }) => void;
  onTicket?: (ticket: string) => void;
  onCustomerMessage?: (text: string) => void;
  onChannelReady?: () => void;
  onAgentStart?: () => void;
  onAgentToken?: (text: string) => void;
  onAgentDone?: (info: { text: string; outcome: 'won' | 'lost' | 'open'; mode: string }) => void;
  onAnalysisStart?: () => void;
  onAnalysisReasoning?: (text: string) => void;
  onAnalysisDone?: (analysis: Analysis | null) => void;
  onStatus?: (open: boolean) => void;
}

export function connectWhatsApp(sessionId: string, sessionTicket: string, ev: WhatsAppEvents): () => void {
  let ws: WebSocket | null = null;
  const url = `${LIVE_WS}/ws/whatsapp/${encodeURIComponent(sessionId)}?ticket=${encodeURIComponent(sessionTicket)}`;
  try { ws = new WebSocket(url); } catch { ev.onStatus?.(false); return () => {}; }
  ws.onopen = () => ev.onStatus?.(true);
  ws.onclose = () => ev.onStatus?.(false);
  ws.onerror = () => ws?.close();
  ws.onmessage = (e) => {
    let d: any;
    try { d = JSON.parse(e.data); } catch { return; }
    switch (d.type) {
      case 'hello':
        ev.onHello?.({ provider: d.provider, history: d.history ?? [], outcome: d.outcome ?? 'open', reconnectTicket: d.reconnect_ticket });
        if (d.reconnect_ticket) ev.onTicket?.(d.reconnect_ticket);
        break;
      case 'customer_message': ev.onCustomerMessage?.(d.text); break;
      case 'channel_ready': ev.onChannelReady?.(); break;
      case 'agent_start': ev.onAgentStart?.(); break;
      case 'agent_token': ev.onAgentToken?.(d.text); break;
      case 'agent_done': ev.onAgentDone?.({ text: d.text, outcome: d.outcome, mode: d.mode }); break;
      case 'analysis_start': ev.onAnalysisStart?.(); break;
      case 'analysis_reasoning': ev.onAnalysisReasoning?.(d.text); break;
      case 'analysis_done': ev.onAnalysisDone?.(d.analysis ?? null); break;
    }
  };
  return () => { ws?.close(); };
}

export interface MessagingStart {
  session_id: string;
  session_ticket: string;
  provider?: string;
  business_number?: string;
}

export async function startWhatsApp(args: { cart: CartLite; diagnosis: Diagnosis; phone: string }): Promise<MessagingStart> {
  const r = await fetch(`${LIVE_API}/api/whatsapp/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cart: args.cart, diagnosis: args.diagnosis, phone: args.phone }),
  });
  if (!r.ok) throw new Error(`start ${r.status}`);
  return r.json();
}

export async function refreshMessagingTicket(sessionId: string): Promise<MessagingStart> {
  const r = await fetch(`${LIVE_API}/api/messaging/${encodeURIComponent(sessionId)}/ticket`, { method: 'POST' });
  if (!r.ok) throw new Error(`ticket ${r.status}`);
  return r.json();
}

// --- Telegram (presentado como WhatsApp) -------------------------------------
export interface TelegramStart extends MessagingStart { code: string; bot_username: string; link: string; configured: boolean; bound: boolean; }

export async function startTelegram(args: { cart: CartLite; diagnosis: Diagnosis }): Promise<TelegramStart> {
  const r = await fetch(`${LIVE_API}/api/telegram/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cart: args.cart, diagnosis: args.diagnosis }),
  });
  if (!r.ok) throw new Error(`telegram start ${r.status}`);
  return r.json();
}

// --- Feed de carritos en vivo (WebSocket) ------------------------------------
export function connectCartFeed(onCart: (c: CartLite) => void, onStatus?: (open: boolean) => void): () => void {
  if (OFFLINE_DEMO) return offlineCartFeed(onCart, onStatus);
  let ws: WebSocket | null = null;
  let closed = false;
  let retry: ReturnType<typeof setTimeout> | null = null;

  const open = () => {
    if (closed) return;
    try {
      ws = new WebSocket(`${LIVE_WS}/ws/carts`);
    } catch {
      onStatus?.(false);
      retry = setTimeout(open, 3000);
      return;
    }
    ws.onopen = () => onStatus?.(true);
    ws.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data);
        if (data.type === 'cart') onCart(data as CartLite);
      } catch { /* ignore */ }
    };
    ws.onclose = () => {
      onStatus?.(false);
      if (!closed) retry = setTimeout(open, 3000);
    };
    ws.onerror = () => ws?.close();
  };
  open();

  return () => {
    closed = true;
    if (retry) clearTimeout(retry);
    ws?.close();
  };
}

// --- Hook de salud (poll) ----------------------------------------------------
export type LiveStatus = 'connecting' | 'online' | 'offline';

export function useHealth(): { health: Health | null; status: LiveStatus; online: boolean } {
  const [health, setHealth] = useState<Health | null>(null);
  const [status, setStatus] = useState<LiveStatus>('connecting');
  useEffect(() => {
    if (OFFLINE_DEMO) {
      setHealth(offlineHealth);
      setStatus('online');
      return;
    }
    let active = true;
    let firstFailAt: number | null = null;
    const GRACE_MS = 25000; // ventana de "activando" antes de declarar offline
    const tick = async () => {
      const ctrl = new AbortController();
      const to = setTimeout(() => ctrl.abort(), 8000);
      try {
        const h = await getHealth(ctrl.signal);
        clearTimeout(to);
        if (!active) return;
        setHealth(h);
        setStatus('online');
        firstFailAt = null;
      } catch {
        clearTimeout(to);
        if (!active) return;
        setStatus((prev) => {
          if (prev === 'online') { firstFailAt = Date.now(); return 'connecting'; }
          if (firstFailAt == null) firstFailAt = Date.now();
          return Date.now() - firstFailAt > GRACE_MS ? 'offline' : 'connecting';
        });
      }
    };
    tick();
    const id = setInterval(tick, 3000);
    return () => { active = false; clearInterval(id); };
  }, []);
  return { health, status, online: status === 'online' };
}
