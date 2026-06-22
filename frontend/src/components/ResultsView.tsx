import {
  TrendingUp, BarChart3, Trophy, Euro, RotateCcw, Sparkles, ArrowRight, Target,
} from 'lucide-react';
import { CHANNEL_PERF, RECOVERED_TREND } from '../data/cart';
import { AnimatedNumber, Card, Bar, useInView, fmtEur } from '../lib/ui';

function TrendChart({ run }: { run: boolean }) {
  const data = RECOVERED_TREND;
  const max = Math.max(...data);
  const w = 100, h = 100;
  const step = w / (data.length - 1);
  const pts = data.map((d, i) => [i * step, h - (d / max) * (h - 8) - 2]);
  const line = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${line} L${w},${h} L0,${h} Z`;
  return (
    <Card className="p-5">
      <div className="mb-1 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900"><TrendingUp size={16} className="text-emerald-600" /> Prima rescatada · últimos 14 días</h3>
        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">+203% acumulado</span>
      </div>
      <div className="mt-3 flex items-end gap-4">
        <div className="shrink-0">
          <div className="text-3xl font-black text-slate-900">€<AnimatedNumber value={188} run={run} />k</div>
          <div className="text-xs text-slate-400">último día</div>
        </div>
        <div className="relative h-28 flex-1">
          <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="h-full w-full overflow-visible">
            <defs>
              <linearGradient id="trend" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#10B981" stopOpacity="0.3" />
                <stop offset="1" stopColor="#10B981" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={area} fill="url(#trend)" style={{ opacity: run ? 1 : 0, transition: 'opacity 1s' }} />
            <path d={line} fill="none" stroke="#10B981" strokeWidth="2" vectorEffect="non-scaling-stroke"
              strokeDasharray="300" strokeDashoffset={run ? 0 : 300} style={{ transition: 'stroke-dashoffset 1.6s ease-out' }} />
          </svg>
        </div>
      </div>
    </Card>
  );
}

export default function ResultsView() {
  const [ref, seen] = useInView<HTMLDivElement>(0.05);
  const maxRec = Math.max(...CHANNEL_PERF.map((c) => c.recovery));

  const outcome = [
    { label: 'Carritos detectados', value: 6640, pct: 100, color: '#0B1220' },
    { label: 'Contactados por el agente', value: 6640, pct: 100, color: '#475569' },
    { label: 'Reabrieron el journey', value: 2789, pct: 42, color: '#FB923C' },
    { label: 'Recuperados (compra)', value: 1859, pct: 28, color: '#10B981' },
  ];

  return (
    <div ref={ref} className="space-y-6">
      <div className="text-center">
        <h2 className="text-2xl font-black tracking-tight text-slate-900">Impacto de la recuperación</h2>
        <p className="mx-auto mt-2 max-w-2xl text-slate-600">De carritos perdidos a prima rescatada — medible, atribuible y creciendo cada día.</p>
      </div>

      {/* big numbers */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { icon: Euro, big: 2.1, prefix: '€', suffix: 'M', dec: 1, label: 'prima rescatada este mes', tone: 'text-primary-600' },
          { icon: RotateCcw, big: 28, suffix: '%', label: 'tasa de recuperación', tone: 'text-emerald-600' },
          { icon: TrendingUp, big: 3.1, suffix: '×', dec: 1, label: 'vs. email genérico (9%)', tone: 'text-violet-600' },
          { icon: Target, big: 11900, label: 'carritos rescatados (mes)', tone: 'text-amber-600' },
        ].map((s) => (
          <Card key={s.label} className="p-5" hover>
            <s.icon className={`mb-2 h-5 w-5 ${s.tone}`} />
            <div className={`text-3xl font-black tracking-tight ${s.tone}`}>
              <AnimatedNumber value={s.big} run={seen} prefix={s.prefix} suffix={s.suffix} decimals={s.dec ?? 0} />
            </div>
            <div className="mt-1 text-xs text-slate-500">{s.label}</div>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <TrendChart run={seen} />

        {/* embudo de resultado */}
        <Card className="p-5">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-900"><BarChart3 size={16} className="text-primary-600" /> Del abandono a la compra</h3>
          <div className="space-y-3">
            {outcome.map((o, i) => (
              <div key={o.label}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">{o.label}</span>
                  <span className="text-slate-400"><span className="font-bold text-slate-700">{fmtEur(o.value)}</span> · {o.pct}%</span>
                </div>
                <div className="h-6 overflow-hidden rounded-lg bg-slate-100">
                  <div className="flex h-full items-center justify-end rounded-lg pr-2 text-[10px] font-bold text-white" style={{ width: seen ? `${o.pct}%` : '0%', background: o.color, transition: `width 1s cubic-bezier(0.22,1,0.36,1) ${i * 0.12}s` }}>
                    {o.pct >= 25 && `${o.pct}%`}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs text-emerald-700">
            <Sparkles size={14} /> <span>Por cada 100 carritos abandonados, el agente recupera <strong>28 ventas</strong> que antes se perdían.</span>
          </div>
        </Card>
      </div>

      {/* rendimiento por canal */}
      <Card className="p-5">
        <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-900"><Trophy size={16} className="text-amber-500" /> Rendimiento por canal</h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {CHANNEL_PERF.map((c) => (
            <div key={c.channel} className="rounded-2xl border border-slate-200 p-4 text-center">
              <div className="text-2xl">{c.emoji}</div>
              <div className="mt-1 text-sm font-bold text-slate-800">{c.channel}</div>
              <div className="mt-3 flex items-center justify-center gap-1">
                <span className="text-2xl font-black" style={{ color: c.color }}>{c.recovery}%</span>
              </div>
              <div className="text-[10px] uppercase text-slate-400">recuperación</div>
              <div className="mt-2"><Bar value={Math.round((c.recovery / maxRec) * 100)} color={c.color} run={seen} height={5} /></div>
              <div className="mt-2 text-[11px] text-slate-400">{c.share}% del volumen</div>
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
          <ArrowRight size={13} className="text-primary-500" /> El agente elige el canal por cliente: la <strong className="text-slate-700">llamada</strong> convierte más en alto valor; <strong className="text-slate-700">WhatsApp</strong> escala en volumen.
        </div>
      </Card>
    </div>
  );
}
