import { ArrowRight, PlayCircle, Sparkles, Radar, MessageCircle, Brain, Zap, ShieldCheck, RotateCcw } from 'lucide-react';
import { AnimatedNumber, BrandLogo, useInView } from '../lib/ui';
import { BRAND, MS_STACK } from '../brand';

interface Props { onStartDemo: () => void; onExplore: () => void; onGoLive?: () => void; }

const HERO_METRICS = [
  { icon: Radar, value: 1742, suffix: '', label: 'Carritos detectados hoy', sub: 'journeys abandonados en tiempo real' },
  { icon: RotateCcw, value: 28, suffix: '%', label: 'Tasa de recuperación', sub: 'vs. 9% de un email genérico' },
  { icon: Zap, value: 214900, prefix: '€', label: 'Prima rescatada hoy', sub: 'este mes: €2,1M' },
  { icon: Brain, value: 90, suffix: 's', label: 'De abandono a acción', sub: 'antes: ~40 horas' },
];

const PILLARS = [
  { icon: Radar, title: 'Detección en tiempo real', text: 'El instante en que un cliente abandona una cotización o compra, el agente lo sabe — no horas después.' },
  { icon: Brain, title: 'Diagnóstico del “por qué”', text: 'No reenvía un email genérico: deduce el motivo real (precio, dudas, fricción) y actúa en consecuencia.' },
  { icon: MessageCircle, title: 'Recuperación personalizada', text: 'Elige canal, momento, incentivo y redacta el mensaje perfecto en la voz de Acme.' },
];

export default function HeroView({ onStartDemo, onExplore, onGoLive }: Props) {
  const [ref, seen] = useInView<HTMLDivElement>(0.2);
  return (
    <div ref={ref} className="space-y-10">
      <section className="relative overflow-hidden rounded-3xl bg-surface-900 text-white">
        <div className="absolute inset-0 bg-grid-dark opacity-60" />
        <div className="absolute -top-32 -right-24 h-96 w-96 rounded-full bg-primary-600/30 blur-3xl" />
        <div className="absolute -bottom-40 -left-24 h-96 w-96 rounded-full bg-primary-500/20 blur-3xl" />

        {/* radar decorativo */}
        <div className="pointer-events-none absolute right-10 top-1/2 hidden -translate-y-1/2 lg:block">
          <div className="relative h-80 w-80">
            {[1, 2, 3].map((i) => (
              <div key={i} className="absolute rounded-full border border-primary-400/20" style={{ inset: `${i * 14}%` }} />
            ))}
            <div className="absolute inset-0 origin-center animate-radar" style={{ background: 'conic-gradient(from 0deg, rgba(79,70,229,0.35), transparent 35%)', borderRadius: '9999px' }} />
            <div className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary-400" />
            {[[28, 34], [66, 60], [44, 72], [72, 30]].map(([x, y], i) => (
              <span key={i} className="absolute h-2.5 w-2.5 rounded-full bg-primary-400 animate-pulse-soft" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${i * 0.4}s` }} />
            ))}
          </div>
        </div>

        <div className="relative px-7 py-12 sm:px-12 sm:py-16">
          <div className="mb-8 flex items-center gap-4">
            <div className="rounded-xl bg-white px-3 py-2 shadow-lg"><BrandLogo className="h-6 w-auto" /></div>
            <span className="text-white/30">×</span>
            <span className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 backdrop-blur">
              <img src={BRAND.microsoftLogo} alt="Microsoft" className="h-5 w-5" />
              <span className="text-sm font-semibold text-white/90">Microsoft</span>
            </span>
          </div>

          <div className="inline-flex items-center gap-2 rounded-full border border-primary-400/30 bg-primary-500/10 px-3 py-1 text-xs font-semibold text-primary-200">
            <Sparkles size={13} /> Recuperación de carritos · IA agéntica
          </div>

          <h1 className="mt-5 max-w-3xl text-balance text-4xl font-black leading-[1.05] tracking-tight sm:text-6xl">
            Cada cotización abandonada,<br className="hidden sm:block" /> <span className="bg-gradient-to-r from-primary-400 to-rose-300 bg-clip-text text-transparent">rescatada por IA</span>
          </h1>

          <p className="mt-5 max-w-xl text-balance text-lg text-white/70">
            El 70% de quien empieza un seguro online no lo termina. Nuestro agente detecta el abandono al instante,
            entiende <strong className="text-white">por qué</strong> y recupera al cliente con el mensaje justo, en el canal y momento perfectos.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button onClick={onStartDemo} className="group inline-flex items-center gap-2.5 rounded-xl bg-primary-600 px-6 py-3.5 text-base font-bold shadow-xl shadow-primary-900/40 transition hover:bg-primary-500 hover:scale-[1.02]">
              <PlayCircle size={20} /> Ver una recuperación en vivo
              <span className="ml-1 rounded-md bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide">45&quot;</span>
            </button>
            {onGoLive && (
              <button onClick={onGoLive} className="group inline-flex items-center gap-2 rounded-xl border border-emerald-300/40 bg-emerald-500/15 px-5 py-3.5 text-base font-bold text-emerald-200 backdrop-blur transition hover:bg-emerald-500/25">
                <Zap size={18} className="fill-emerald-300 text-emerald-300" /> Probar EN VIVO con IA real
              </button>
            )}
            <button onClick={onExplore} className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 py-3.5 text-base font-semibold text-white/90 backdrop-blur transition hover:bg-white/10">
              Ver el radar <ArrowRight size={17} />
            </button>
          </div>

          <div className="mt-12 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {HERO_METRICS.map((m, i) => (
              <div key={m.label} className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur" style={{ animation: seen ? `fadeInSoft 0.6s ease-out ${0.15 * i}s both` : undefined }}>
                <m.icon className="mb-3 h-5 w-5 text-primary-300" />
                <div className="text-3xl font-black tracking-tight"><AnimatedNumber value={m.value} run={seen} prefix={m.prefix} suffix={m.suffix} duration={1400} /></div>
                <div className="mt-1 text-sm font-semibold text-white/80">{m.label}</div>
                <div className="text-xs text-white/45">{m.sub}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="grid gap-5 md:grid-cols-3">
        {PILLARS.map((p, i) => (
          <div key={p.title} className="card-hover group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-6" style={{ animation: seen ? `slideIn 0.6s ease-out ${0.1 * i}s both` : undefined }}>
            <div className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-primary-50 transition-transform group-hover:scale-150" />
            <div className="relative">
              <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary-600 text-white shadow-lg shadow-primary-900/20"><p.icon size={20} /></div>
              <h3 className="text-lg font-bold text-slate-900">{p.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{p.text}</p>
            </div>
          </div>
        ))}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-700"><ShieldCheck size={16} className="text-primary-600" /> Orquestado sobre la nube y la IA de Microsoft</div>
          <span className="hidden text-xs text-slate-400 sm:block">Event-driven · Gobernado · Auditable</span>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {MS_STACK.map((t) => (
            <div key={t.name} className="flex items-center gap-2.5 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5">
              <img src={t.logo} alt={t.name} className="h-5 w-5 shrink-0" />
              <span className="truncate text-xs font-semibold text-slate-700">{t.name}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
