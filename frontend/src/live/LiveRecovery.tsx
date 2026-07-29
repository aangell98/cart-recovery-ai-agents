import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Radar, Brain, Target, Clock, Gift, Send, Sparkles, Loader2, Zap, MessageCircle,
  PartyPopper, Gauge, ShieldCheck, TrendingUp, Activity, ArrowLeft, XCircle, Lightbulb, RotateCcw,
  Smartphone, Monitor,
} from 'lucide-react';
import { Card, Chip, useCountUp } from '../lib/ui';
import { QRCodeSVG } from 'qrcode.react';
import {
  getCarts, streamDiagnose, streamRecoveryChat, streamAnalysis, connectCartFeed,
  connectWhatsApp, startWhatsApp, startTelegram, refreshMessagingTicket, boundedReconnectDelay, isCurrentSocketLifecycle,
  type CartLite, type Diagnosis, type Analysis, type Health, type LiveStatus, type WhatsAppEvents,
} from './api';
import { LiveBadge, ModelChip, renderRich } from './LiveBadge';

const PRODUCT_EMOJI: Record<string, string> = {
  Hogar: '🏠', Auto: '🚗', Salud: '🩺', Vida: '💛', Decesos: '🕊️', Mascotas: '🐾', Viaje: '✈️',
};
const REASON_TONE: Record<string, string> = {
  precio: '#4F46E5', distraccion: '#F59E0B', dudas: '#7C3AED',
  comparando: '#0EA5E9', friccion: '#FB923C', documentacion: '#64748B',
};
const CUSTOMER_SUGGESTIONS: Record<string, string[]> = {
  precio: ['Me parece un poco caro 😕', '¿Por qué cuesta eso?', '¿Me podéis ajustar el precio?'],
  dudas: ['¿Cubre daños por agua del vecino?', '¿Tiene periodos de carencia?', '¿Qué incluye exactamente?'],
  comparando: ['Lo he visto más barato en otra', '¿Qué ventaja tenéis vosotros?', 'Me lo estoy pensando'],
  distraccion: ['Se me olvidó, ¿cómo sigo?', '¿Lo puedo terminar rápido?'],
  friccion: ['Me lié con tanto dato', '¿Es muy largo de rellenar?'],
  documentacion: ['No tenía el documento a mano', '¿Qué necesitáis exactamente?'],
};
const ACCEPT_CHIP = 'Vale, me convence 👍';
const REJECT_CHIP = 'No me interesa, gracias';

interface Msg {
  id: string;
  who: 'agent' | 'customer';
  text: string;
  streaming?: boolean;
  latencyMs?: number;
  mode?: string;
  ts: string;
}

function clock() {
  return new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
}

function Confetti({ n = 90 }: { n?: number }) {
  const pieces = useMemo(() => Array.from({ length: n }).map((_, i) => ({
    left: Math.random() * 100,
    delay: Math.random() * 0.7,
    dur: 2.6 + Math.random() * 2.0,
    drift: (Math.random() * 2 - 1) * 140,
    rot: 360 + Math.random() * 720,
    color: ['#4F46E5', '#F59E0B', '#10B981', '#0EA5E9', '#7C3AED', '#EAB308'][i % 6],
    size: 6 + Math.random() * 7,
  })), [n]);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {pieces.map((p, i) => {
        const style: React.CSSProperties = {
          left: `${p.left}%`, width: p.size, height: p.size * 0.62, background: p.color,
          animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s`,
        };
        (style as any)['--confetti-drift'] = `${p.drift}px`;
        (style as any)['--confetti-rotate'] = `${p.rot}deg`;
        return <span key={i} className="animate-confetti-fall absolute -top-4 rounded-[2px]" style={style} />;
      })}
    </div>
  );
}

export default function LiveRecovery({ health, status }: { health: Health | null; status: LiveStatus }) {
  const online = status === 'online';
  const live = health?.mode === 'live';
  const offline = health?.service === 'offline-preservation';

  const [carts, setCarts] = useState<CartLite[]>([]);
  const [feedOpen, setFeedOpen] = useState(false);
  const [selected, setSelected] = useState<CartLite | null>(null);

  // diagnóstico
  const [reasoning, setReasoning] = useState('');
  const [diag, setDiag] = useState<Diagnosis | null>(null);
  const [diagStreaming, setDiagStreaming] = useState(false);
  const [diagMode, setDiagMode] = useState('');

  // conversación
  const [messages, setMessages] = useState<Msg[]>([]);
  const [agentBusy, setAgentBusy] = useState(false);
  const [agentThinking, setAgentThinking] = useState(false);
  const [outcome, setOutcome] = useState<'open' | 'won' | 'lost'>('open');
  const [input, setInput] = useState('');
  const [used, setUsed] = useState<Set<string>>(new Set());

  // análisis post-mortem (cuando se pierde)
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [analysisReasoning, setAnalysisReasoning] = useState('');
  const [analysisLoading, setAnalysisLoading] = useState(false);

  // WhatsApp real
  const waConfigured = !!health?.whatsapp?.configured;
  const tgConfigured = !!health?.telegram?.configured;
  const realConfigured = waConfigured || tgConfigured;
  // El canal "real" usa Telegram (presentado como WhatsApp) si está disponible; si no, WhatsApp.
  const realChannel: 'telegram' | 'whatsapp' = tgConfigured ? 'telegram' : 'whatsapp';
  const businessNumber = health?.whatsapp?.business_number || '';
  const [channel, setChannel] = useState<'pc' | 'whatsapp'>('pc');
  const [waPhone, setWaPhone] = useState('');
  const [waStarted, setWaStarted] = useState(false);
  const [waStarting, setWaStarting] = useState(false);
  const [waConnected, setWaConnected] = useState(false);
  const [waProvider, setWaProvider] = useState('');
  const [tgLink, setTgLink] = useState('');

  const ctrlRef = useRef<AbortController | null>(null);
  const diagCtrlRef = useRef<AbortController | null>(null);
  const genRef = useRef(0);
  const diagGenRef = useRef(0);
  const messagesRef = useRef<Msg[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const channelRef = useRef<'pc' | 'whatsapp'>('pc');
  const waCleanupRef = useRef<(() => void) | null>(null);
  const waAgentIdRef = useRef<string | null>(null);
  const tgStartingRef = useRef(false);
  const waSessionIdRef = useRef<string | null>(null);
  const waTicketRef = useRef<string | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const socketEpochRef = useRef(0);
  const disposedRef = useRef(false);
  useEffect(() => { channelRef.current = channel; }, [channel]);
  useEffect(() => {
    disposedRef.current = false;
    return () => {
      disposedRef.current = true;
      genRef.current++;
      socketEpochRef.current++;
      waCleanupRef.current?.();
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
    };
  }, []);
  useEffect(() => { messagesRef.current = messages; }, [messages]);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, agentThinking, outcome, analysis]);

  // Carga inicial de carritos + feed en vivo
  useEffect(() => {
    let done = false;
    if (online && carts.length === 0) getCarts().then((cs) => !done && setCarts(cs)).catch(() => {});
    return () => { done = true; };
  }, [online, carts.length]);

  useEffect(() => {
    const off = connectCartFeed(
      (c) => setCarts((prev) => [c, ...prev.filter((x) => x.id !== c.id)].slice(0, 14)),
      setFeedOpen,
    );
    return off;
  }, []);

  const runAnalysis = (cart: CartLite, d: Diagnosis, gen: number, ctrl: AbortController) => {
    setAnalysisLoading(true); setAnalysis(null); setAnalysisReasoning('');
    const history = messagesRef.current.map((m) => ({ who: m.who, text: m.text }));
    streamAnalysis({ cart, diagnosis: d, history: history as any }, {
      onReasoning: (t) => { if (genRef.current !== gen) return; setAnalysisReasoning((r) => r + t); },
      onDone: ({ analysis: a }) => { if (genRef.current !== gen) return; setAnalysis(a); },
      onEnd: () => { if (genRef.current !== gen) return; setAnalysisLoading(false); },
      onError: () => { if (genRef.current !== gen) return; setAnalysisLoading(false); },
    }, ctrl.signal).catch(() => {});
  };

  const openMessagingSocket = (sessionId: string, ticket: string, events: WhatsAppEvents, gen: number) => {
    if (disposedRef.current || genRef.current !== gen) return;
    waSessionIdRef.current = sessionId;
    waTicketRef.current = ticket;
    const socketEpoch = ++socketEpochRef.current;
    waCleanupRef.current?.();
    const socketEvents: WhatsAppEvents = {
      ...events,
      onStatus: (open) => {
        if (!isCurrentSocketLifecycle(gen, genRef.current, socketEpoch, socketEpochRef.current, disposedRef.current)) return;
        events.onStatus?.(open);
      },
    };
    waCleanupRef.current = connectWhatsApp(sessionId, ticket, socketEvents);
    if (genRef.current === gen) setWaStarted(true);
  };

  const reconnectMessagingSocket = (events: WhatsAppEvents, gen: number) => {
    if (disposedRef.current || genRef.current !== gen || channelRef.current !== 'whatsapp' || !waSessionIdRef.current) return;
    const delay = boundedReconnectDelay(reconnectAttemptsRef.current++);
    if (delay == null) return;
    reconnectTimerRef.current = setTimeout(async () => {
      try {
        const refreshed = await refreshMessagingTicket(waSessionIdRef.current!);
        if (!disposedRef.current && genRef.current === gen) openMessagingSocket(refreshed.session_id, refreshed.session_ticket, events, gen);
      } catch {
        reconnectMessagingSocket(events, gen);
      }
    }, delay);
  };

  const runAgentTurn = (
    cart: CartLite, d: Diagnosis, history: { who: string; text: string }[],
    customerText: string | undefined, kickoff: boolean, gen: number, ctrl: AbortController,
  ) => {
    setAgentBusy(true);
    setAgentThinking(true);
    const aId = `a-${Date.now()}`;
    let firstSeen = false;
    let resultOutcome: 'open' | 'won' | 'lost' = 'open';
    const appendStart = (t: string, lat?: number) => {
      setAgentThinking(false);
      setMessages((m) => [...m, { id: aId, who: 'agent', text: t, streaming: true, latencyMs: lat, ts: clock() }]);
    };
    streamRecoveryChat({ cart, diagnosis: d, history: history as any, message: customerText, kickoff }, {
      onFirstToken: (lat) => { if (genRef.current !== gen) return; firstSeen = true; appendStart('', lat); },
      onToken: (t) => {
        if (genRef.current !== gen) return;
        if (!firstSeen) { firstSeen = true; appendStart(t); }
        else setMessages((m) => m.map((x) => (x.id === aId ? { ...x, text: x.text + t } : x)));
      },
      onDone: (info) => {
        if (genRef.current !== gen) return;
        resultOutcome = info.outcome;
        setMessages((m) => m.map((x) => (x.id === aId ? { ...x, mode: info.mode } : x)));
      },
      onEnd: () => {
        if (genRef.current !== gen) return;
        setMessages((m) => m.map((x) => (x.id === aId ? { ...x, streaming: false } : x)));
        setAgentBusy(false); setAgentThinking(false);
        if (resultOutcome === 'won') setTimeout(() => genRef.current === gen && setOutcome('won'), 450);
        else if (resultOutcome === 'lost') setTimeout(() => {
          if (genRef.current !== gen) return;
          setOutcome('lost'); runAnalysis(cart, d, gen, ctrl);
        }, 450);
      },
      onError: () => {
        if (genRef.current !== gen) return;
        setAgentThinking(false); setAgentBusy(false);
        setMessages((m) => [...m, { id: `e-${Date.now()}`, who: 'agent', text: 'El asistente se está activando, inténtalo de nuevo en unos segundos.', ts: clock() }]);
      },
    }, ctrl.signal).catch(() => {});
  };

  const selectCart = (cart: CartLite) => {
    ctrlRef.current?.abort();
    diagCtrlRef.current?.abort();
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    const diagCtrl = new AbortController();
    diagCtrlRef.current = diagCtrl;
    const gen = ++genRef.current;
    const dgen = ++diagGenRef.current;

    setSelected(cart);
    waCleanupRef.current?.(); waCleanupRef.current = null;
    if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
    reconnectAttemptsRef.current = 0; waSessionIdRef.current = null; waTicketRef.current = null;
    setWaStarted(false); setWaConnected(false);
    tgStartingRef.current = false; setTgLink('');
    setReasoning(''); setDiag(null); setDiagMode(''); setDiagStreaming(true);
    setMessages([]); messagesRef.current = []; setOutcome('open'); setAnalysis(null);
    setAnalysisReasoning(''); setAnalysisLoading(false); setInput(''); setUsed(new Set());
    setAgentBusy(true); setAgentThinking(false);

    let localDiag: Diagnosis | null = null;
    streamDiagnose(cart, {
      onReasoning: (t) => { if (diagGenRef.current !== dgen) return; setReasoning((r) => r + t); },
      onDone: ({ diagnosis, mode }) => {
        if (diagGenRef.current !== dgen) return;
        localDiag = diagnosis; setDiag(diagnosis); setDiagMode(mode);
      },
      onEnd: () => {
        if (diagGenRef.current !== dgen) return;
        setDiagStreaming(false);
        if (localDiag && channelRef.current === 'pc' && genRef.current === gen) {
          runAgentTurn(cart, localDiag, [], undefined, true, gen, ctrl);
        } else {
          setAgentBusy(false);
        }
      },
      onError: () => { if (diagGenRef.current !== dgen) return; setDiagStreaming(false); setAgentBusy(false); },
    }, diagCtrl.signal).catch(() => {});
  };

  const sendCustomer = (text: string) => {
    if (!text.trim() || agentBusy || !diag || outcome !== 'open' || !selected) return;
    const gen = genRef.current;
    const ctrl = ctrlRef.current ?? new AbortController();
    const history = messagesRef.current.map((m) => ({ who: m.who, text: m.text }));
    const msg: Msg = { id: `c-${Date.now()}`, who: 'customer', text, ts: clock() };
    setMessages((m) => [...m, msg]);
    messagesRef.current = [...messagesRef.current, msg];
    setInput(''); setUsed((s) => new Set(s).add(text));
    runAgentTurn(selected, diag, history, text, false, gen, ctrl);
  };

  const resetConversation = () => {
    setMessages([]); messagesRef.current = [];
    setOutcome('open'); setAnalysis(null); setAnalysisReasoning(''); setAnalysisLoading(false);
    setAgentBusy(false); setAgentThinking(false); waAgentIdRef.current = null;
  };

  const replayConversation = () => {
    if (!selected || !diag || (!offline && channel !== 'pc')) return;
    ctrlRef.current?.abort();
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    const gen = ++genRef.current;
    resetConversation();
    setAgentBusy(true);
    runAgentTurn(selected, diag, [], undefined, true, gen, ctrl);
  };

  const switchChannel = (c: 'pc' | 'whatsapp') => {
    if (c === channel) return;
    ctrlRef.current?.abort();
    const gen = ++genRef.current;
    waCleanupRef.current?.(); waCleanupRef.current = null;
    if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
    reconnectAttemptsRef.current = 0; waSessionIdRef.current = null; waTicketRef.current = null;
    const ctrl = new AbortController(); ctrlRef.current = ctrl;
    setChannel(c); channelRef.current = c;
    setWaStarted(false); setWaConnected(false); setTgLink('');
    tgStartingRef.current = false;
    resetConversation();
    if (c === 'pc' && diag && selected) { setAgentBusy(true); runAgentTurn(selected, diag, [], undefined, true, gen, ctrl); }
    // El canal Telegram se arranca desde un useEffect en cuanto el diagnóstico está listo.
  };

  const startWhatsAppSession = async () => {
    const phone = waPhone.trim();
    if (!phone || !selected || !diag || waStarting) return;
    const gen = ++genRef.current;
    setWaStarting(true);
    resetConversation();
    setAgentThinking(true);
    waCleanupRef.current?.();
    const events: WhatsAppEvents = {
      onStatus: (open) => {
        if (genRef.current !== gen) return;
        setWaConnected(open);
        if (open) reconnectAttemptsRef.current = 0;
        else reconnectMessagingSocket(events, gen);
      },
      onTicket: (ticket) => { waTicketRef.current = ticket; },
      onHello: ({ provider, history }) => {
        if (genRef.current !== gen) return;
        setWaProvider(provider);
        if (history.length) {
          const ms: Msg[] = history.map((h, i) => ({ id: `h-${i}`, who: h.who as 'agent' | 'customer', text: h.text, ts: clock() }));
          setMessages(ms); messagesRef.current = ms;
        }
      },
      onCustomerMessage: (t) => {
        if (genRef.current !== gen) return;
        const m: Msg = { id: `c-${Date.now()}-${Math.random()}`, who: 'customer', text: t, ts: clock() };
        setMessages((x) => [...x, m]); messagesRef.current = [...messagesRef.current, m];
      },
      onAgentStart: () => { if (genRef.current === gen) { setAgentThinking(true); waAgentIdRef.current = null; } },
      onAgentToken: (t) => {
        if (genRef.current !== gen) return;
        if (!waAgentIdRef.current) {
          const id = `a-${Date.now()}`; waAgentIdRef.current = id; setAgentThinking(false);
          const m: Msg = { id, who: 'agent', text: t, streaming: true, ts: clock() };
          setMessages((x) => [...x, m]); messagesRef.current = [...messagesRef.current, m];
        } else {
          const id = waAgentIdRef.current;
          setMessages((x) => x.map((z) => (z.id === id ? { ...z, text: z.text + t } : z)));
        }
      },
      onAgentDone: ({ outcome: o, mode }) => {
        if (genRef.current !== gen) return;
        const id = waAgentIdRef.current;
        if (id) setMessages((x) => x.map((z) => (z.id === id ? { ...z, streaming: false, mode } : z)));
        waAgentIdRef.current = null; setAgentThinking(false);
        if (o === 'won') setTimeout(() => genRef.current === gen && setOutcome('won'), 450);
        else if (o === 'lost') setTimeout(() => genRef.current === gen && setOutcome('lost'), 450);
      },
      onAnalysisStart: () => { if (genRef.current === gen) { setAnalysisLoading(true); setAnalysis(null); } },
      onAnalysisReasoning: (t) => { if (genRef.current === gen) setAnalysisReasoning((r) => r + t); },
      onAnalysisDone: (a) => { if (genRef.current === gen) { setAnalysis(a); setAnalysisLoading(false); } },
    };
    try {
      const res = await startWhatsApp({ cart: selected, diagnosis: diag, phone });
      if (res?.provider) setWaProvider(res.provider);
      openMessagingSocket(res.session_id, res.session_ticket, events, gen);
    } catch {
      setAgentThinking(false);
    }
    setWaStarting(false);
  };

  const startTelegramSession = async () => {
    if (!selected || !diag) return;
    tgStartingRef.current = true;
    const gen = ++genRef.current;
    setWaStarted(false); setWaConnected(false); setTgLink('');
    resetConversation();
    waCleanupRef.current?.(); waCleanupRef.current = null;
    if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
    reconnectAttemptsRef.current = 0;
    setWaProvider('telegram');
    try {
      const res = await startTelegram({ cart: selected, diagnosis: diag });
      if (genRef.current !== gen) return;
      setTgLink(res.link || (res.bot_username ? `https://t.me/${res.bot_username}?start=${res.code}` : ''));
      // Si el chat ya está vinculado (el presentador escaneó en un caso anterior), saltamos el QR:
      // la IA escribirá al mismo Telegram y la conversación se revela aquí en directo.
      if (res.bound) { setWaStarted(true); setAgentThinking(true); }
      const events: WhatsAppEvents = {
        onStatus: (open) => {
          if (genRef.current !== gen) return;
          setWaConnected(open);
          if (open) reconnectAttemptsRef.current = 0;
          else reconnectMessagingSocket(events, gen);
        },
        onTicket: (ticket) => { waTicketRef.current = ticket; },
        onHello: ({ history }) => {
          if (genRef.current !== gen) return;
          if (history.length) {
            const ms: Msg[] = history.map((h, i) => ({ id: `h-${i}`, who: h.who as 'agent' | 'customer', text: h.text, ts: clock() }));
            setMessages(ms); messagesRef.current = ms; setWaStarted(true);
          }
        },
        onChannelReady: () => { if (genRef.current === gen) { setWaStarted(true); setAgentThinking(true); } },
        onCustomerMessage: (t) => {
          if (genRef.current !== gen) return;
          setWaStarted(true);
          const m: Msg = { id: `c-${Date.now()}-${Math.random()}`, who: 'customer', text: t, ts: clock() };
          setMessages((x) => [...x, m]); messagesRef.current = [...messagesRef.current, m];
        },
        onAgentStart: () => { if (genRef.current === gen) { setWaStarted(true); setAgentThinking(true); waAgentIdRef.current = null; } },
        onAgentToken: (t) => {
          if (genRef.current !== gen) return;
          if (!waAgentIdRef.current) {
            const id = `a-${Date.now()}`; waAgentIdRef.current = id; setAgentThinking(false);
            const m: Msg = { id, who: 'agent', text: t, streaming: true, ts: clock() };
            setMessages((x) => [...x, m]); messagesRef.current = [...messagesRef.current, m];
          } else {
            const id = waAgentIdRef.current;
            setMessages((x) => x.map((z) => (z.id === id ? { ...z, text: z.text + t } : z)));
          }
        },
        onAgentDone: ({ outcome: o, mode }) => {
          if (genRef.current !== gen) return;
          const id = waAgentIdRef.current;
          if (id) setMessages((x) => x.map((z) => (z.id === id ? { ...z, streaming: false, mode } : z)));
          waAgentIdRef.current = null; setAgentThinking(false);
          if (o === 'won') setTimeout(() => genRef.current === gen && setOutcome('won'), 450);
          else if (o === 'lost') setTimeout(() => genRef.current === gen && setOutcome('lost'), 450);
        },
        onAnalysisStart: () => { if (genRef.current === gen) { setAnalysisLoading(true); setAnalysis(null); } },
        onAnalysisReasoning: (t) => { if (genRef.current === gen) setAnalysisReasoning((r) => r + t); },
        onAnalysisDone: (a) => { if (genRef.current === gen) { setAnalysis(a); setAnalysisLoading(false); } },
      };
      openMessagingSocket(res.session_id, res.session_ticket, events, gen);
    } catch {
      tgStartingRef.current = false;  // permite reintentar (lo relanza el useEffect)
    }
  };

  // Arranca la sesión de Telegram en cuanto el diagnóstico está listo, aunque el presentador
  // haya cambiado a «WhatsApp real» antes de que terminara el diagnóstico.
  useEffect(() => {
    if (channel === 'whatsapp' && realChannel === 'telegram' && selected && diag
        && !waStarted && !tgLink && !tgStartingRef.current) {
      startTelegramSession();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel, realChannel, selected, diag, waStarted, tgLink]);

  const rescued = useCountUp(diag?.premium_after || selected?.premium || 0, 1400, outcome === 'won');
  const suggestions = (diag ? CUSTOMER_SUGGESTIONS[diag.reason_key] ?? CUSTOMER_SUGGESTIONS.precio : [])
    .filter((s) => !used.has(s));
  const reasonColor = diag ? REASON_TONE[diag.reason_key] ?? '#4F46E5' : '#4F46E5';

  return (
    <div className="space-y-5">
      {/* cabecera EN VIVO */}
      <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-surface-900 via-surface-900 to-[#2a0a0a] px-6 py-5 text-white">
        <div className="absolute -right-10 -top-10 h-44 w-44 rounded-full bg-primary-500/20 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-primary-600 shadow-lg shadow-primary-900/40"><Zap size={18} className="fill-white text-white" /></span>
              <h2 className="text-xl font-black tracking-tight">Demostración EN VIVO</h2>
            </div>
            <p className="mt-1.5 max-w-2xl text-sm text-white/60">
              {offline ? <>Reproducción determinista en el navegador: conserva el feed, diagnóstico y negociación sin contactar ningún proveedor.</> : <>El agente diagnostica el carrito y <strong className="text-white/90">conversa en directo</strong> con el cliente sobre Azure OpenAI. Elige un carrito del radar y <strong className="text-white/90">responde tú como el cliente</strong>.</>}
            </p>
          </div>

          {offline && selected && (
            <Card className="border-amber-200 bg-amber-50/60 p-4">
              <div className="flex flex-col items-center gap-4 sm:flex-row">
                <div className="rounded-xl bg-white p-2 shadow-sm"><QRCodeSVG value={`offline-cart-recovery://${selected.id}`} size={88} /></div>
                <div className="text-sm text-slate-700">
                  <div className="font-bold text-amber-900">Canal móvil preservado (WhatsApp/Telegram)</div>
                  <p className="mt-1">Este QR es ilustrativo: en la demo estática no abre una sesión, no registra webhooks ni transmite datos. El hilo de mensajería se reproduce aquí con los mismos eventos deterministas.</p>
                </div>
              </div>
            </Card>
          )}
          <div className="flex items-center gap-2">
            <LiveBadge health={health} status={status} />
            <ModelChip health={health} />
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* ── Radar + diagnóstico ── */}
        <div className="space-y-4 lg:col-span-2">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-700"><Radar size={15} className="text-primary-600" /> Radar en vivo</div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                <span className="relative flex h-2 w-2">
                  <span className={`absolute inline-flex h-full w-full rounded-full ${feedOpen ? 'bg-emerald-400' : 'bg-slate-300'} opacity-75 ${feedOpen ? 'animate-ping' : ''}`} />
                  <span className={`relative inline-flex h-2 w-2 rounded-full ${feedOpen ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                </span>
                {feedOpen ? 'feed conectado' : 'conectando…'}
              </span>
            </div>
            <div className="scrollbar-clean max-h-[300px] space-y-1.5 overflow-y-auto p-2.5">
              {carts.length === 0 && (
                <div className="flex items-center gap-2 px-3 py-6 text-sm text-slate-400"><Loader2 size={15} className="animate-spin" /> Esperando carritos del backend…</div>
              )}
              {carts.map((c) => {
                const active = selected?.id === c.id;
                const isLive = c.id.startsWith('live-');
                return (
                  <button key={c.id} onClick={() => selectCart(c)}
                    className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition animate-slide-in ${active ? 'border-primary-300 bg-primary-50/60 shadow-sm' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-base">{PRODUCT_EMOJI[c.product] ?? '🛒'}</div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-slate-800">{c.customer}</span>
                        {isLive && <span className="rounded bg-amber-100 px-1 py-0.5 text-[8px] font-black uppercase text-amber-700">nuevo</span>}
                      </div>
                      <div className="text-[11px] text-slate-500">{c.product} · €{c.premium} · abandonó en {c.stage}</div>
                    </div>
                    <div className="text-right text-sm font-black text-emerald-600">{c.recov_prob}%</div>
                  </button>
                );
              })}
            </div>
          </Card>

          {/* diagnóstico en vivo */}
          {selected && (
            <Card className="p-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-primary-600">
                <Brain size={13} /> Diagnóstico en vivo
                {diagStreaming && <Loader2 size={12} className="animate-spin text-slate-400" />}
                {diagMode && !diagStreaming && (
                  <span className={`ml-auto rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${diagMode === 'live' ? 'bg-emerald-100 text-emerald-700' : 'bg-sky-100 text-sky-700'}`}>{diagMode === 'live' ? 'Azure OpenAI' : 'simulado'}</span>
                )}
              </div>

              {reasoning && (
                <p className="mt-2.5 text-[13px] leading-relaxed text-slate-600">
                  {reasoning}
                  {diagStreaming && <span className="ml-0.5 inline-block h-3 w-1.5 animate-blink bg-primary-500 align-middle" />}
                </p>
              )}
              {!reasoning && diagStreaming && (
                <div className="mt-2 flex items-center gap-2 text-sm text-slate-500"><Loader2 size={15} className="animate-spin text-primary-500" /> El agente analiza el journey y las señales…</div>
              )}

              {diag && (
                <div className="mt-3 space-y-2.5 animate-fade-in">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full px-2.5 py-1 text-[11px] font-bold text-white" style={{ background: reasonColor }}>{diag.reason_label}</span>
                    <span className="text-xs text-slate-500">recuperabilidad</span>
                    <span className="ml-auto text-lg font-black text-emerald-600">{diag.recoverability}%</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-xl border border-slate-200 p-2 text-center">
                      <MessageCircle size={15} className="mx-auto mb-1 text-[#25D366]" />
                      <div className="text-[9px] uppercase text-slate-400">canal</div>
                      <div className="text-xs font-bold text-slate-800">{diag.channel}</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-2 text-center">
                      <Clock size={15} className="mx-auto mb-1 text-slate-500" />
                      <div className="text-[9px] uppercase text-slate-400">momento</div>
                      <div className="text-xs font-bold text-slate-800">{diag.timing}</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-2 text-center">
                      <Gift size={15} className="mx-auto mb-1 text-primary-500" />
                      <div className="text-[9px] uppercase text-slate-400">incentivo</div>
                      <div className="text-[10px] font-bold leading-tight text-slate-800">{diag.incentive}</div>
                    </div>
                  </div>
                  {diag.premium_after !== diag.premium_now && (
                    <div className="flex items-center justify-center gap-2 rounded-xl bg-emerald-50 py-2 text-sm">
                      <span className="text-slate-400 line-through">€{diag.premium_now}</span>
                      <Target size={13} className="text-emerald-500" />
                      <span className="font-black text-emerald-700">€{diag.premium_after}/año</span>
                    </div>
                  )}
                </div>
              )}
            </Card>
          )}
        </div>

        {/* ── Conversación WhatsApp ── */}
        <div className="lg:col-span-3 space-y-3">
          {selected && realConfigured && (
            <div className="flex items-center justify-center gap-1 rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
              <button onClick={() => switchChannel('pc')}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-bold transition ${channel === 'pc' ? 'bg-slate-900 text-white shadow' : 'text-slate-500 hover:bg-slate-50'}`}>
                <Monitor size={15} /> Responder en el PC
              </button>
              <button onClick={() => switchChannel('whatsapp')}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-bold transition ${channel === 'whatsapp' ? 'text-white shadow' : 'text-slate-500 hover:bg-slate-50'}`}
                style={channel === 'whatsapp' ? { background: '#25D366' } : undefined}>
                <Smartphone size={15} /> WhatsApp real
              </button>
            </div>
          )}
          {!selected ? (
            <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-3xl border-2 border-dashed border-slate-200 bg-white/60 p-8 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-primary-500 to-primary-700 shadow-lg animate-float">
                <Radar size={30} className="text-white" />
              </div>
              <h3 className="text-lg font-bold text-slate-800">Elige un carrito del radar</h3>
              <p className="mt-1 max-w-sm text-sm text-slate-500">Verás al agente <strong>diagnosticar en tiempo real</strong> y abrir una conversación. Responde tú como el cliente — en el PC o por <strong>WhatsApp real</strong>.</p>
            </div>
          ) : channel === 'whatsapp' && !waStarted ? (
            realChannel === 'telegram' ? (
              <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
                <div className="relative px-6 py-6 text-white" style={{ background: 'linear-gradient(135deg,#25D366 0%,#128C7E 100%)' }}>
                  <div className="absolute -right-6 -top-8 h-28 w-28 rounded-full bg-white/10 blur-2xl" />
                  <div className="relative flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20 backdrop-blur"><Smartphone size={24} /></div>
                    <div>
                      <h3 className="text-xl font-black">La IA te escribe por WhatsApp</h3>
                      <p className="text-sm text-white/85">Escanea el código con tu móvil y la IA te contacta al instante.</p>
                    </div>
                  </div>
                </div>
                <div className="p-6">
                  <div className="flex flex-col items-center gap-5 sm:flex-row">
                    <div className="rounded-2xl border-2 border-emerald-100 bg-white p-3 shadow-sm">
                      {tgLink
                        ? <QRCodeSVG value={tgLink} size={150} fgColor="#0b3b2e" level="M" />
                        : <div className="flex h-[150px] w-[150px] items-center justify-center"><Loader2 size={28} className="animate-spin text-emerald-500" /></div>}
                    </div>
                    <div className="flex-1">
                      <ol className="space-y-2.5 text-sm text-slate-600">
                        <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-700">1</span> Apunta la cámara de tu móvil al código (o pulsa «Abrir chat»).</li>
                        <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-700">2</span> Pulsa <strong>Start</strong>: la IA te escribirá al instante.</li>
                        <li className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-700">3</span> Responde como si fueras el cliente. Todo se refleja aquí en vivo.</li>
                      </ol>
                      <div className="mt-4 flex flex-wrap items-center gap-3">
                        {tgLink && (
                          <a href={tgLink} target="_blank" rel="noreferrer"
                            className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-lg transition" style={{ background: '#25D366' }}>
                            <Send size={16} /> Abrir chat
                          </a>
                        )}
                        <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                          <span className="relative flex h-2 w-2">
                            <span className={`absolute inline-flex h-full w-full rounded-full ${waConnected ? 'bg-emerald-400 animate-ping' : 'bg-slate-300'} opacity-75`} />
                            <span className={`relative inline-flex h-2 w-2 rounded-full ${waConnected ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                          </span>
                          {waConnected ? 'esperando a que abras el chat…' : 'conectando…'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
            <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
              <div className="relative px-6 py-6 text-white" style={{ background: 'linear-gradient(135deg,#25D366 0%,#128C7E 100%)' }}>
                <div className="absolute -right-6 -top-8 h-28 w-28 rounded-full bg-white/10 blur-2xl" />
                <div className="relative flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20 backdrop-blur"><Smartphone size={24} /></div>
                  <div>
                    <h3 className="text-xl font-black">La IA te escribe por WhatsApp</h3>
                    <p className="text-sm text-white/85">Introduce tu número y el agente te contacta al instante.</p>
                  </div>
                </div>
              </div>

              <div className="p-6">
                <div className="flex items-start gap-3 rounded-2xl bg-emerald-50 p-3.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-emerald-600 shadow-sm"><Sparkles size={15} /></div>
                  <p className="text-sm leading-relaxed text-slate-600">Harás de <strong>cliente</strong>: en cuanto recibas el mensaje, <strong>responde desde tu WhatsApp</strong> y verás en directo cómo el agente maneja tus objeciones y cierra la venta —o acepta el «no» con consejos.</p>
                </div>

                <div className="mt-5">
                  <label className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Tu número de WhatsApp</label>
                  <div className="mt-1.5 flex gap-2">
                    <div className="flex flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 focus-within:ring-2 focus-within:ring-emerald-500/30">
                      <Smartphone size={15} className="text-slate-400" />
                      <input value={waPhone} onChange={(e) => setWaPhone(e.target.value)} placeholder="+34 600 123 456"
                        onKeyDown={(e) => e.key === 'Enter' && startWhatsAppSession()}
                        className="flex-1 bg-transparent py-2.5 text-sm text-slate-700 outline-none placeholder:text-slate-400" />
                    </div>
                    <button onClick={startWhatsAppSession} disabled={waStarting || !diag || !waPhone.trim()}
                      className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-lg transition disabled:opacity-50" style={{ background: '#25D366' }}>
                      {waStarting ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} La IA me contacta
                    </button>
                  </div>
                  <p className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-400">
                    <span className="inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Canal <strong className="text-slate-500">{health?.whatsapp?.provider}</strong>{!diag && ' · esperando diagnóstico…'}
                  </p>
                  {health?.whatsapp?.provider && health.whatsapp.provider !== 'sim' && businessNumber && (
                    <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-700">
                      Solo la primera vez, WhatsApp pide que abras tú la conversación: envía <strong>«hola»</strong> a <span className="font-mono font-bold">{businessNumber}</span> y pulsa el botón.
                    </p>
                  )}
                </div>
              </div>
            </div>
            )
          ) : (
            <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
              {outcome === 'won' && <Confetti />}
              {/* barra WhatsApp */}
              <div className="flex items-center gap-3 px-4 py-2.5 text-white" style={{ background: '#075E54' }}>
                <button onClick={() => { ctrlRef.current?.abort(); genRef.current++; setSelected(null); }} className="rounded-lg p-1 hover:bg-white/10 sm:hidden"><ArrowLeft size={16} /></button>
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-base">{PRODUCT_EMOJI[selected.product] ?? '🛒'}</div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold">{selected.customer}</div>
                  <div className="flex items-center gap-1 text-[11px] text-white/70">
                    {agentThinking ? 'escribiendo…' : <>en línea · <ShieldCheck size={10} /> Acme</>}
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold"><Sparkles size={10} /> IA en vivo</span>
              </div>

              {/* hilo */}
              <div ref={scrollRef} className="scrollbar-clean h-[420px] space-y-2.5 overflow-y-auto px-4 py-4"
                style={{ background: '#ECE5DD', backgroundImage: 'radial-gradient(rgba(0,0,0,0.03) 1px, transparent 0)', backgroundSize: '18px 18px' }}>
                {messages.length === 0 && agentThinking && (
                  <div className="flex justify-center"><span className="rounded-full bg-white/70 px-3 py-1 text-[11px] text-slate-500">El agente está preparando el primer mensaje…</span></div>
                )}

                {messages.map((m) => m.who === 'agent' ? (
                  <div key={m.id} className="flex animate-slide-in-left">
                    <div className="max-w-[82%] rounded-2xl rounded-tl-sm bg-white px-3 py-2 shadow-sm">
                      <div className="mb-0.5 flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-[#075E54]">Acme</span>
                        {m.mode === 'live' && <span className="inline-flex items-center gap-0.5 rounded bg-emerald-100 px-1 py-0.5 text-[8px] font-bold uppercase text-emerald-700"><Zap size={8} /> en vivo</span>}
                        {m.mode === 'mock' && <span className="rounded bg-sky-100 px-1 py-0.5 text-[8px] font-bold uppercase text-sky-700">simulado</span>}
                      </div>
                      <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed text-slate-700">
                        {renderRich(m.text)}
                        {m.streaming && <span className="ml-0.5 inline-block h-3.5 w-1.5 animate-blink bg-[#25D366] align-middle" />}
                      </p>
                      <div className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-slate-400">
                        {m.latencyMs != null && <span className="inline-flex items-center gap-0.5"><Gauge size={9} /> {m.latencyMs} ms ·</span>}
                        {m.ts}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div key={m.id} className="flex justify-end animate-slide-in-right">
                    <div className="max-w-[82%] rounded-2xl rounded-tr-sm px-3 py-2 shadow-sm" style={{ background: '#DCF8C6' }}>
                      <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed text-slate-800">{m.text}</p>
                      <div className="mt-0.5 text-right text-[10px] text-slate-500/70">{m.ts} ✓✓</div>
                    </div>
                  </div>
                ))}

                {agentThinking && messages.length > 0 && (
                  <div className="flex animate-fade-in">
                    <div className="rounded-2xl rounded-tl-sm bg-white px-3 py-2.5 shadow-sm">
                      <span className="flex gap-1">
                        {[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 rounded-full bg-slate-400 animate-pulse-soft" style={{ animationDelay: `${i * 160}ms` }} />)}
                      </span>
                    </div>
                  </div>
                )}

                {outcome === 'won' && (
                  <div className="relative z-10 mt-2 animate-pop-in overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-600 px-5 py-4 text-white shadow-lg">
                    <div className="flex items-center gap-3">
                      <PartyPopper size={26} />
                      <div className="flex-1">
                        <div className="font-black">¡Carrito recuperado en vivo!</div>
                        <div className="text-xs text-white/80">{selected.customer.split(' ')[0]} completó su seguro de {selected.product}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] uppercase text-white/70">prima rescatada</div>
                        <div className="text-2xl font-black">€{rescued}</div>
                      </div>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg bg-white/10 py-1.5"><div className="text-[9px] uppercase text-white/70">intervención humana</div><div className="text-sm font-black">0</div></div>
                      <div className="rounded-lg bg-white/10 py-1.5"><div className="text-[9px] uppercase text-white/70">canal</div><div className="text-sm font-black">WhatsApp</div></div>
                      <div className="rounded-lg bg-white/10 py-1.5"><div className="text-[9px] uppercase text-white/70">motor</div><div className="text-sm font-black">{live ? 'Azure OpenAI' : 'IA'}</div></div>
                    </div>
                  </div>
                )}

                {outcome === 'lost' && (
                  <div className="relative z-10 mt-2 animate-pop-in rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-white px-4 py-3.5 shadow-sm">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-600"><XCircle size={18} /></span>
                      <div className="flex-1">
                        <div className="font-black text-slate-800">Venta no recuperada</div>
                        <div className="text-xs text-slate-500">{selected.customer.split(' ')[0]} no completó la compra · análisis de la IA</div>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2 py-0.5 text-[9px] font-bold uppercase text-violet-700"><Sparkles size={9} /> coaching</span>
                    </div>

                    {analysisLoading && !analysis && (
                      <div className="mt-3 flex items-center gap-2 text-sm text-amber-700">
                        <Loader2 size={15} className="animate-spin" /> La IA analiza la conversación para aprender de ella…
                      </div>
                    )}

                    {analysis && (
                      <div className="mt-3 space-y-3 animate-fade-in">
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wide text-amber-600">Por qué no convirtió</div>
                          <p className="mt-0.5 text-sm leading-relaxed text-slate-700">{analysis.reason_lost}</p>
                        </div>
                        {analysis.objections?.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {analysis.objections.map((o, i) => (
                              <span key={i} className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-700">{o}</span>
                            ))}
                          </div>
                        )}
                        {analysis.what_worked && (
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-wide text-emerald-600">Qué funcionó</div>
                            <p className="mt-0.5 text-sm leading-relaxed text-slate-700">{analysis.what_worked}</p>
                          </div>
                        )}
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wide text-primary-600">Cómo mejorar la próxima vez</div>
                          <ul className="mt-1 space-y-1.5">
                            {analysis.improvements?.map((imp, i) => (
                              <li key={i} className="flex gap-2 text-sm leading-relaxed text-slate-700">
                                <Lightbulb size={14} className="mt-0.5 shrink-0 text-amber-500" /> <span>{imp}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                        {analysis.retry_suggestion && (
                          <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
                            <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-slate-400"><RotateCcw size={10} /> Reintento sugerido</div>
                            <p className="mt-0.5 text-sm leading-relaxed text-slate-700">{analysis.retry_suggestion}</p>
                          </div>
                        )}
                      </div>

                    )}
                  </div>
                )}
              </div>

              {(outcome === 'won' || outcome === 'lost') && (offline || channel === 'pc') && (
                <div className="border-t border-slate-200 bg-white px-3 py-2">
                  <button onClick={replayConversation} className="mx-auto flex items-center gap-1.5 rounded-full border border-primary-200 bg-primary-50 px-3 py-1.5 text-xs font-bold text-primary-700 hover:bg-primary-100">
                    <RotateCcw size={13} /> Reiniciar y reproducir conversación
                  </button>
                </div>
              )}

              {/* sugerencias del cliente (solo modo PC) */}
              {channel === 'pc' && outcome === 'open' && diag && !agentBusy && (
                <div className="border-t border-slate-100 bg-slate-50/70 px-3 py-2">
                  <div className="mb-1.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-slate-400"><Activity size={11} /> Responde como el cliente</div>
                  <div className="flex flex-wrap gap-1.5">
                    {[...suggestions.slice(0, 2), ACCEPT_CHIP, REJECT_CHIP].map((s) => {
                      const accept = s === ACCEPT_CHIP; const reject = s === REJECT_CHIP;
                      return (
                        <button key={s} onClick={() => sendCustomer(s)}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-xs font-medium transition ${accept ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100' : reject ? 'border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100' : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700'}`}>
                          {s}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* footer: input en PC · estado en WhatsApp */}
              {channel === 'whatsapp' ? (
                <div className="border-t border-slate-200 bg-white px-3 py-3">
                  <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-3 py-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl text-white" style={{ background: '#25D366' }}><Smartphone size={18} /></span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-emerald-800">Responde desde tu WhatsApp 📱</div>
                      <div className="truncate text-[11px] text-emerald-700/80">{waPhone} · tus mensajes aparecen aquí en vivo</div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2 py-1 text-[10px] font-bold text-emerald-700">
                      <span className="relative flex h-2 w-2">
                        <span className={`absolute inline-flex h-full w-full rounded-full ${waConnected ? 'bg-emerald-400 animate-ping' : 'bg-slate-300'} opacity-75`} />
                        <span className={`relative inline-flex h-2 w-2 rounded-full ${waConnected ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                      </span>
                      {waConnected ? 'en vivo' : 'conectando…'}
                    </span>
                  </div>
                  <div className="mt-1 px-1 text-center text-[10px] text-slate-400">
                    <Smartphone size={9} className="mr-0.5 inline" /> Canal WhatsApp ({waProvider || health?.whatsapp?.provider}) · el agente responde en directo con {health?.deployment ?? 'IA'}
                  </div>
                </div>
              ) : (
                <div className="border-t border-slate-200 bg-white px-3 py-2.5">
                  <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-[#f6f6f6] px-3 py-2 focus-within:ring-2 focus-within:ring-emerald-500/30">
                    <input
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && sendCustomer(input)}
                      placeholder={outcome === 'won' ? 'Conversación cerrada · venta recuperada 🎉' : outcome === 'lost' ? 'Conversación finalizada · no recuperada' : 'Escribe como el cliente…'}
                      disabled={agentBusy || outcome !== 'open' || !diag}
                      className="flex-1 bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400 disabled:opacity-60"
                    />
                    <button onClick={() => sendCustomer(input)} disabled={agentBusy || outcome !== 'open' || !input.trim()}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-white transition disabled:opacity-40" style={{ background: '#25D366' }}>
                      {agentBusy ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                    </button>
                  </div>
                  <div className="mt-1 px-1 text-center text-[10px] text-slate-400">
                    <TrendingUp size={9} className="mr-0.5 inline" /> Tú escribes como el cliente · el agente responde en directo con {health?.deployment ?? 'IA'}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
