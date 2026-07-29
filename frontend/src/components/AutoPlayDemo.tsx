import { useEffect, useReducer, useRef, useState } from 'react';
import {
  X, Play, Pause, SkipForward, SkipBack, RotateCcw, Sparkles, Radar, Brain, Target,
  MessageCircle, Clock, Gift, CheckCircle2, PartyPopper, Euro, TrendingUp, Send, ArrowDownRight,
} from 'lucide-react';
import { AnimatedNumber, ProgressRing, BrandLogo, useCountUp } from '../lib/ui';
import { BRAND } from '../brand';
import { CARTS, FUNNEL, LIVE_TICKER, PRODUCT_EMOJI } from '../data/cart';

interface Props { open: boolean; onClose: () => void; }

const CART = CARTS[0]; // Marta · Hogar · Pago · precio

// ── Confetti -----------------------------------------------------------------
function Confetti({ run }: { run: boolean }) {
  const pieces = useRef(
    Array.from({ length: 70 }, (_, i) => ({
      id: i, left: Math.random() * 100, delay: Math.random() * 0.7, dur: 2.4 + Math.random() * 1.6,
      drift: (Math.random() - 0.5) * 220, rot: (Math.random() - 0.5) * 900,
      color: ['#4F46E5', '#FF6B5B', '#FFB347', '#10B981', '#7C3AED', '#FFD24C'][i % 6], size: 6 + Math.random() * 7,
    })),
  ).current;
  if (!run) return null;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {pieces.map((p) => (
        <span key={p.id} className="animate-confetti-fall absolute top-0" style={{
          left: `${p.left}%`, width: p.size, height: p.size * 0.6, background: p.color, borderRadius: 2,
          ['--confetti-drift' as string]: `${p.drift}px`, ['--confetti-rotate' as string]: `${p.rot}deg`,
          animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s`,
        }} />
      ))}
    </div>
  );
}

// ── Scene 1: intro -----------------------------------------------------------
function SceneIntro({ active }: { active: boolean }) {
  return (
    <div className="flex h-full flex-col items-center justify-center text-center">
      <div className={`mb-7 flex items-center gap-4 ${active ? 'animate-fade-in' : ''}`}>
        <div className="rounded-2xl bg-white px-4 py-3 shadow-2xl"><BrandLogo className="h-7 w-auto" /></div>
        <span className="text-2xl text-white/30">×</span>
        <span className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-4 py-3 backdrop-blur">
          <img src={BRAND.microsoftLogo} alt="" className="h-6 w-6" /><span className="text-lg font-semibold text-white">Microsoft</span>
        </span>
      </div>
      <div className={`inline-flex items-center gap-2 rounded-full border border-primary-400/30 bg-primary-500/10 px-4 py-1.5 text-sm font-semibold text-primary-200 ${active ? 'animate-pop-in' : ''}`}>
        <Sparkles size={15} /> Recuperación de carritos
      </div>
      <h1 className={`mt-6 text-5xl font-black tracking-tight text-white sm:text-7xl ${active ? 'animate-slide-in' : ''}`}>
        Anatomía de una <span className="bg-gradient-to-r from-primary-400 to-rose-300 bg-clip-text text-transparent">recuperación</span>
      </h1>
      <p className={`mt-4 max-w-xl text-balance text-lg text-white/60 ${active ? 'animate-fade-in' : ''}`}>
        Marta abandonó su seguro de Hogar en el último paso. Mira cómo la IA la recupera — paso a paso.
      </p>
    </div>
  );
}

// ── Scene 2: detección -------------------------------------------------------
function SceneDetect({ active }: { active: boolean }) {
  const [ping, setPing] = useState(false);
  useEffect(() => { if (active) { const t = setTimeout(() => setPing(true), 700); return () => clearTimeout(t); } setPing(false); }, [active]);
  return (
    <div className="mx-auto grid h-full w-full max-w-5xl items-center gap-10 lg:grid-cols-2">
      {/* radar */}
      <div className={`flex items-center justify-center ${active ? 'animate-slide-in-left' : ''}`}>
        <div className="relative h-72 w-72">
          {[1, 2, 3, 4].map((i) => <div key={i} className="absolute rounded-full border border-primary-400/20" style={{ inset: `${i * 11}%` }} />)}
          <div className="absolute inset-0 origin-center animate-radar" style={{ background: 'conic-gradient(from 0deg, rgba(79,70,229,0.4), transparent 35%)', borderRadius: '9999px' }} />
          <div className="absolute left-1/2 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary-400" />
          {/* blip de Marta */}
          <div className={`absolute left-[62%] top-[40%] transition-all duration-700 ${ping ? 'scale-100 opacity-100' : 'scale-0 opacity-0'}`}>
            <div className="relative">
              <span className="absolute -inset-3 rounded-full bg-primary-500/30 animate-ring-pulse" />
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-xl shadow-xl">{PRODUCT_EMOJI[CART.product]}</div>
            </div>
          </div>
        </div>
      </div>
      {/* timeline del journey */}
      <div className={active ? 'animate-slide-in-right' : ''}>
        <div className="inline-flex items-center gap-2 rounded-full bg-primary-500/15 px-3 py-1 text-xs font-bold text-primary-200"><Radar size={13} /> ABANDONO DETECTADO · hace {CART.minsAgo} min</div>
        <h2 className="mt-3 text-3xl font-black text-white">{CART.customer}</h2>
        <p className="text-white/50">{CART.segment} · seguro de {CART.product} · €{CART.premium}/año</p>
        <div className="mt-5 space-y-1.5">
          {FUNNEL.map((f, i) => {
            const dropped = f.stage === CART.stage;
            const passed = FUNNEL.findIndex((x) => x.stage === CART.stage) >= i;
            return (
              <div key={f.stage} className={`flex items-center gap-3 rounded-xl border px-4 py-2.5 transition-all duration-500 ${dropped ? 'border-primary-400/40 bg-primary-500/15' : passed ? 'border-white/10 bg-white/[0.05]' : 'border-white/5 bg-white/[0.02] opacity-40'}`} style={{ transitionDelay: `${i * 120}ms` }}>
                <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${dropped ? 'bg-primary-500 text-white' : passed ? 'bg-emerald-500/80 text-white' : 'bg-white/10 text-white/40'}`}>{i + 1}</span>
                <span className={`flex-1 font-semibold ${dropped ? 'text-white' : 'text-white/70'}`}>{f.stage}</span>
                {dropped && <span className="inline-flex items-center gap-1 text-sm font-bold text-primary-300"><ArrowDownRight size={15} /> abandonó aquí</span>}
                {passed && !dropped && <CheckCircle2 size={16} className="text-emerald-400" />}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ── Scene 3: diagnóstico -----------------------------------------------------
function SceneDiagnose({ active }: { active: boolean }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!active) { setShown(0); return; }
    const timers = CART.signals.map((_, i) => setTimeout(() => setShown((s) => Math.max(s, i + 1)), 900 + i * 650));
    return () => timers.forEach(clearTimeout);
  }, [active]);
  return (
    <div className="mx-auto grid h-full w-full max-w-5xl items-center gap-8 lg:grid-cols-2">
      <div className={active ? 'animate-slide-in-left' : ''}>
        <div className="inline-flex items-center gap-2 rounded-full bg-primary-500/15 px-3 py-1 text-xs font-bold text-primary-200"><Brain size={13} /> DIAGNÓSTICO DEL AGENTE</div>
        <h2 className="mt-4 text-2xl font-black text-white">¿Por qué abandonó Marta?</h2>
        <div className="mt-5 flex items-center gap-6">
          <ProgressRing value={CART.recovProb} size={132} stroke={12} run={active} color="#10B981" track="rgba(255,255,255,0.1)">
            <div className="text-3xl font-black text-white"><AnimatedNumber value={CART.recovProb} run={active} suffix="%" /></div>
            <div className="text-[10px] font-semibold uppercase text-white/45">recuperable</div>
          </ProgressRing>
          <div className="rounded-2xl border border-primary-400/30 bg-primary-500/10 px-5 py-4">
            <div className="text-xs font-semibold uppercase text-primary-300">Motivo deducido</div>
            <div className="text-2xl font-black text-white">Duda de precio</div>
            <div className="mt-1 text-sm text-white/60">No es falta de interés: es una objeción resoluble.</div>
          </div>
        </div>
      </div>
      <div className={active ? 'animate-slide-in-right' : ''}>
        <div className="rounded-3xl border border-white/10 bg-white/[0.05] p-6 backdrop-blur">
          <div className="text-xs font-bold uppercase tracking-wide text-white/40">Señales cruzadas en tiempo real</div>
          <div className="mt-3 space-y-2">
            {CART.signals.map((s, i) => (
              <div key={s} className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-all duration-500 ${i < shown ? 'border-emerald-400/30 bg-emerald-500/10 opacity-100' : 'border-white/5 bg-white/[0.02] opacity-30'}`}>
                <CheckCircle2 size={16} className={i < shown ? 'text-emerald-400' : 'text-white/20'} />
                <span className="text-sm font-medium text-white/85">{s}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Scene 4: estrategia ------------------------------------------------------
function SceneStrategy({ active }: { active: boolean }) {
  const cards = [
    { icon: MessageCircle, label: 'Canal óptimo', value: CART.channel, sub: 'Mayor apertura para este perfil', color: '#25D366', d: 0.2 },
    { icon: Clock, label: 'Momento ideal', value: CART.delay, sub: 'Ventana de máxima respuesta', color: '#7C3AED', d: 0.7 },
    { icon: Gift, label: 'Incentivo', value: '−10% 1er año', sub: 'Fidelidad cliente vinculado', color: '#4F46E5', d: 1.2 },
  ];
  return (
    <div className="mx-auto flex h-full w-full max-w-4xl flex-col justify-center">
      <div className={`mb-6 text-center ${active ? 'animate-slide-in' : ''}`}>
        <div className="inline-flex items-center gap-2 rounded-full bg-primary-500/15 px-3 py-1 text-xs font-bold text-primary-200"><Target size={13} /> ESTRATEGIA DE RECUPERACIÓN</div>
        <h2 className="mt-3 text-3xl font-black text-white">El agente decide cómo, cuándo y con qué</h2>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {cards.map((c) => (
          <div key={c.label} className="rounded-3xl border border-white/10 bg-white/[0.05] p-6 text-center backdrop-blur" style={{ animation: active ? `popIn 0.6s ease-out ${c.d}s both` : undefined }}>
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background: `${c.color}22` }}>
              <c.icon size={26} style={{ color: c.color }} />
            </div>
            <div className="text-xs font-semibold uppercase text-white/40">{c.label}</div>
            <div className="mt-1 text-xl font-black text-white">{c.value}</div>
            <div className="mt-1 text-xs text-white/50">{c.sub}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Scene 5: mensaje ---------------------------------------------------------
function SceneMessage({ active }: { active: boolean }) {
  const lines = [
    `Hola Marta 👋 Soy el asistente de Acme.`,
    `Vi que estabas a un paso de proteger tu hogar 🏠 ¿Te quedó alguna duda con el precio?`,
    `Por ser cliente vinculada te aplico un −10% el primer año: quedaría en 486 €/año.`,
    `🔗 Completar mi seguro de Hogar`,
  ];
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!active) { setN(0); return; }
    const timers = lines.map((_, i) => setTimeout(() => setN((v) => Math.max(v, i + 1)), 700 + i * 1100));
    return () => timers.forEach(clearTimeout);
  }, [active]);
  return (
    <div className="mx-auto flex h-full w-full max-w-lg flex-col justify-center">
      <div className={`mb-4 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-primary-300 ${active ? 'animate-fade-in' : ''}`}>
        <Sparkles size={15} /> Mensaje generado por IA · en la voz de la marca
      </div>
      <div className="overflow-hidden rounded-3xl border border-white/10 shadow-2xl">
        <div className="flex items-center gap-2 px-4 py-3 text-white" style={{ background: '#25D366' }}>
          <MessageCircle size={18} /> <span className="font-bold">WhatsApp Business</span>
          <span className="ml-1 text-sm font-normal text-white/80">· Acme</span>
          <span className="ml-auto h-2 w-2 rounded-full bg-white/80" />
        </div>
        <div className="space-y-2.5 bg-[#ECE5DD] px-4 py-5" style={{ minHeight: 280 }}>
          {lines.slice(0, n).map((line, i) => (
            <div key={i} className="max-w-[85%] rounded-2xl rounded-tl-sm bg-white px-3.5 py-2.5 text-[15px] text-slate-700 shadow animate-slide-in-left">
              {line.startsWith('🔗') ? <span className="font-bold text-primary-600">{line}</span> : line}
              <div className="mt-1 text-right text-[9px] text-slate-400">11:0{i} ✓✓</div>
            </div>
          ))}
          {n < lines.length && active && (
            <div className="flex max-w-[40%] items-center gap-1 rounded-2xl rounded-tl-sm bg-white px-3 py-2.5 shadow">
              {[0, 1, 2].map((i) => <span key={i} className="h-2 w-2 rounded-full bg-slate-400 animate-pulse-soft" style={{ animationDelay: `${i * 160}ms` }} />)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Scene 6: conversión ------------------------------------------------------
function SceneConvert({ active }: { active: boolean }) {
  const [phase, setPhase] = useState(0);
  useEffect(() => { if (!active) { setPhase(0); return; } const t = setTimeout(() => setPhase(1), 700); return () => clearTimeout(t); }, [active]);
  const recovered = useCountUp(486, 1500, phase >= 1);
  return (
    <div className="relative mx-auto flex h-full w-full max-w-3xl flex-col items-center justify-center text-center">
      <Confetti run={phase >= 1} />
      <div className={`flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-emerald-400 to-emerald-600 shadow-2xl ${active ? 'animate-pop-in' : ''}`}>
        <PartyPopper size={42} className="text-white" />
      </div>
      <h2 className={`mt-6 text-4xl font-black text-white sm:text-5xl ${active ? 'animate-slide-in' : ''}`}>Marta completó su compra 🎉</h2>
      <p className="mt-2 text-lg text-white/60">Seguro de Hogar · €486/año · recuperada vía WhatsApp en 4 minutos</p>
      <div className="mt-8 grid w-full grid-cols-3 gap-4">
        <div className={`rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-5 ${phase >= 1 ? 'animate-pop-in' : 'opacity-0'}`}>
          <Euro className="mx-auto mb-1 text-emerald-300" size={22} />
          <div className="text-3xl font-black text-emerald-300">€{recovered}</div>
          <div className="text-xs text-white/50">prima rescatada</div>
        </div>
        <div className={`rounded-2xl border border-primary-400/30 bg-primary-500/10 px-4 py-5 ${phase >= 1 ? 'animate-pop-in' : 'opacity-0'}`} style={{ animationDelay: '0.15s' }}>
          <Clock className="mx-auto mb-1 text-primary-300" size={22} />
          <div className="text-3xl font-black text-primary-300">4 min</div>
          <div className="text-xs text-white/50">de abandono a venta</div>
        </div>
        <div className={`rounded-2xl border border-violet-400/30 bg-violet-500/10 px-4 py-5 ${phase >= 1 ? 'animate-pop-in' : 'opacity-0'}`} style={{ animationDelay: '0.3s' }}>
          <TrendingUp className="mx-auto mb-1 text-violet-300" size={22} />
          <div className="text-3xl font-black text-violet-300">0</div>
          <div className="text-xs text-white/50">intervención humana</div>
        </div>
      </div>
    </div>
  );
}

// ── Scene 7: resumen ---------------------------------------------------------
function SceneSummary({ active }: { active: boolean }) {
  const stats = [
    { icon: Radar, value: 1742, label: 'carritos detectados hoy' },
    { icon: Send, value: 1742, label: 'mensajes personalizados' },
    { icon: CheckCircle2, value: 488, label: 'recuperados (28%)' },
    { icon: Euro, value: 214900, prefix: '€', label: 'prima rescatada hoy' },
  ];
  return (
    <div className="mx-auto flex h-full w-full max-w-3xl flex-col items-center justify-center text-center">
      <div className={`inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-sm font-semibold text-white/80 ${active ? 'animate-fade-in' : ''}`}>
        <Sparkles size={15} className="text-primary-300" /> Y esto pasa 1.742 veces al día
      </div>
      <h2 className={`mt-5 text-4xl font-black text-white sm:text-5xl ${active ? 'animate-slide-in' : ''}`}>Cada carrito, una oportunidad rescatada</h2>
      <div className="mt-8 grid w-full grid-cols-2 gap-4 sm:grid-cols-4">
        {stats.map((s, i) => (
          <div key={s.label} className="rounded-2xl border border-white/10 bg-white/[0.05] p-5 backdrop-blur" style={{ animation: active ? `popIn 0.5s ease-out ${0.12 * i}s both` : undefined }}>
            <s.icon className="mx-auto mb-2 text-primary-300" size={22} />
            <div className="text-2xl font-black text-white"><AnimatedNumber value={s.value} run={active} prefix={s.prefix} /></div>
            <div className="mt-1 text-xs text-white/50">{s.label}</div>
          </div>
        ))}
      </div>
      <div className={`mt-9 flex items-center gap-3 ${active ? 'animate-fade-in' : ''}`}>
        <div className="rounded-xl bg-white px-3 py-2 shadow-lg"><BrandLogo className="h-5 w-auto" /></div>
        <span className="text-white/30">×</span>
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-white/70"><img src={BRAND.microsoftLogo} alt="" className="h-5 w-5" /> Microsoft</span>
      </div>
      <p className="mt-3 text-sm text-white/40">Recuperación Inteligente de Carritos · event-driven, gobernado y auditable</p>
    </div>
  );
}

// ── Engine -------------------------------------------------------------------
const STEPS = [
  { id: 'intro', label: 'Intro', dur: 4200, render: (a: boolean) => <SceneIntro active={a} /> },
  { id: 'detect', label: 'Detección', dur: 8000, render: (a: boolean) => <SceneDetect active={a} /> },
  { id: 'diagnose', label: 'Diagnóstico', dur: 8500, render: (a: boolean) => <SceneDiagnose active={a} /> },
  { id: 'strategy', label: 'Estrategia', dur: 7000, render: (a: boolean) => <SceneStrategy active={a} /> },
  { id: 'message', label: 'Mensaje', dur: 8500, render: (a: boolean) => <SceneMessage active={a} /> },
  { id: 'convert', label: 'Conversión', dur: 7500, render: (a: boolean) => <SceneConvert active={a} /> },
  { id: 'summary', label: 'Resumen', dur: 7000, render: (a: boolean) => <SceneSummary active={a} /> },
];

type State = { idx: number; progress: number; playing: boolean };
type Action = { type: 'tick'; dt: number } | { type: 'play' } | { type: 'pause' } | { type: 'next' } | { type: 'prev' } | { type: 'goto'; idx: number } | { type: 'restart' };

function reducer(s: State, a: Action): State {
  switch (a.type) {
    case 'play': return { ...s, playing: true };
    case 'pause': return { ...s, playing: false };
    case 'next': return { idx: Math.min(STEPS.length - 1, s.idx + 1), progress: 0, playing: s.idx + 1 < STEPS.length };
    case 'prev': return { idx: Math.max(0, s.idx - 1), progress: 0, playing: true };
    case 'goto': return { idx: a.idx, progress: 0, playing: true };
    case 'restart': return { idx: 0, progress: 0, playing: true };
    case 'tick': {
      if (!s.playing) return s;
      const total = STEPS[s.idx].dur;
      const p = s.progress + a.dt;
      if (p >= total) {
        if (s.idx >= STEPS.length - 1) return { ...s, progress: total, playing: false };
        return { idx: s.idx + 1, progress: 0, playing: true };
      }
      return { ...s, progress: p };
    }
    default: return s;
  }
}

export default function AutoPlayDemo({ open, onClose }: Props) {
  const [state, dispatch] = useReducer(reducer, { idx: 0, progress: 0, playing: true });
  const last = useRef<number>(performance.now());

  useEffect(() => { if (open) dispatch({ type: 'restart' }); }, [open]);

  useEffect(() => {
    if (!open) return;
    let raf = 0;
    last.current = performance.now();
    const loop = (now: number) => { const dt = now - last.current; last.current = now; dispatch({ type: 'tick', dt }); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') dispatch({ type: 'next' });
      if (e.key === 'ArrowLeft') dispatch({ type: 'prev' });
      if (e.key === ' ') { e.preventDefault(); dispatch({ type: state.playing ? 'pause' : 'play' }); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, state.playing, onClose]);

  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!open) return;
    const id = setInterval(() => setTick((t) => (t + 1) % LIVE_TICKER.length), 3200);
    return () => clearInterval(id);
  }, [open]);

  if (!open) return null;
  const step = STEPS[state.idx];
  const finished = state.idx === STEPS.length - 1 && !state.playing;

  return (
    <div className="fixed inset-0 z-[200] flex flex-col bg-surface-950">
      <div className="pointer-events-none absolute inset-0 bg-grid-dark opacity-50" />
      <div className="pointer-events-none absolute -top-40 right-0 h-[34rem] w-[34rem] rounded-full bg-primary-600/20 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-40 left-0 h-[34rem] w-[34rem] rounded-full bg-rose-600/10 blur-[120px]" />

      <div className="relative z-10 flex items-center gap-2 px-6 pt-5">
        {STEPS.map((st, i) => (
          <button key={st.id} onClick={() => dispatch({ type: 'goto', idx: i })} className="group flex-1">
            <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-primary-500" style={{ width: i < state.idx ? '100%' : i === state.idx ? `${(state.progress / step.dur) * 100}%` : '0%', transition: i === state.idx ? 'none' : 'width 0.3s' }} />
            </div>
            <div className={`mt-1.5 hidden text-left text-[10px] font-semibold sm:block ${i === state.idx ? 'text-white' : 'text-white/30'}`}>{st.label}</div>
          </button>
        ))}
        <button onClick={onClose} className="ml-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white/70 transition hover:bg-white/20 hover:text-white"><X size={18} /></button>
      </div>

      <div className="relative z-10 flex-1 overflow-hidden px-6 py-4">{step.render(true)}</div>

      <div className="relative z-10 mx-6 mb-3 flex items-center gap-3 overflow-hidden rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 backdrop-blur">
        <span className="flex shrink-0 items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-primary-300"><span className="h-2 w-2 animate-pulse rounded-full bg-primary-500" /> En vivo</span>
        <div className="relative h-5 flex-1 overflow-hidden">
          <div key={tick} className="absolute inset-0 flex items-center text-sm text-white/70 animate-slide-in-right">{LIVE_TICKER[tick]}</div>
        </div>
      </div>

      <div className="relative z-10 flex items-center justify-center gap-3 pb-6">
        <button onClick={() => dispatch({ type: 'prev' })} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white/80 transition hover:bg-white/20"><SkipBack size={17} /></button>
        {finished ? (
          <button onClick={() => dispatch({ type: 'restart' })} className="flex items-center gap-2 rounded-full bg-primary-600 px-6 py-2.5 font-bold text-white transition hover:bg-primary-500"><RotateCcw size={17} /> Repetir</button>
        ) : (
          <button onClick={() => dispatch({ type: state.playing ? 'pause' : 'play' })} className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-600 text-white shadow-lg shadow-primary-900/40 transition hover:bg-primary-500">
            {state.playing ? <Pause size={20} /> : <Play size={20} className="ml-0.5" />}
          </button>
        )}
        <button onClick={() => dispatch({ type: 'next' })} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white/80 transition hover:bg-white/20"><SkipForward size={17} /></button>
      </div>
    </div>
  );
}
