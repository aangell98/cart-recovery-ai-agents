import { useEffect, useState } from 'react';
import {
  Radar, TrendingUp, TrendingDown, Clock, ArrowDownRight, Filter, Zap, ChevronRight,
} from 'lucide-react';
import {
  KPIS, CARTS, FUNNEL, REASON_MIX, REASONS, PRODUCT_EMOJI, TONE_BY_REASON,
  type Cart, type Kpi,
} from '../data/cart';
import { AnimatedNumber, Card, Chip, Bar, TONE, fmtEur, useInView } from '../lib/ui';

function KpiCard({ kpi, run }: { kpi: Kpi; run: boolean }) {
  const t = TONE[kpi.tone];
  return (
    <Card className="p-5" hover>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">{kpi.label}</span>
        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${kpi.deltaUp ? 'bg-emerald-50 text-emerald-700' : 'bg-primary-50 text-primary-700'}`}>
          {kpi.deltaUp ? <TrendingUp size={11} /> : <TrendingDown size={11} />}{kpi.delta}
        </span>
      </div>
      <div className={`mt-3 text-3xl font-black tracking-tight ${t.text}`}>
        <AnimatedNumber value={kpi.value} run={run} prefix={kpi.prefix} suffix={kpi.suffix} />
      </div>
      <div className="mt-1 text-xs text-slate-500">{kpi.sub}</div>
    </Card>
  );
}

function CartRow({ cart, fresh, onSelect }: { cart: Cart; fresh: boolean; onSelect: () => void }) {
  const r = REASONS[cart.reason];
  return (
    <button
      onClick={onSelect}
      className={`group flex w-full items-center gap-3 rounded-xl border bg-white px-3 py-2.5 text-left transition hover:border-primary-200 hover:shadow-md ${fresh ? 'border-primary-200 animate-slide-in-right' : 'border-slate-200'}`}
    >
      <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-lg">
        {PRODUCT_EMOJI[cart.product]}
        {fresh && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-primary-500 ring-2 ring-white animate-pulse-soft" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-bold text-slate-900">{cart.customer}</span>
          <Chip tone={r.tone} className="shrink-0">{r.label}</Chip>
        </div>
        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
          <span className="font-medium text-slate-600">{cart.product}</span>
          <span className="text-slate-300">·</span>
          <ArrowDownRight size={11} className="text-primary-400" /> abandonó en <span className="font-medium">{cart.stage}</span>
          <span className="text-slate-300">·</span>
          <Clock size={10} /> hace {cart.minsAgo} min
        </div>
      </div>
      <div className="hidden shrink-0 text-right sm:block">
        <div className="text-[10px] font-semibold uppercase text-slate-400">Prob.</div>
        <div className="text-sm font-black text-emerald-600">{cart.recovProb}%</div>
      </div>
      <div className="shrink-0 rounded-lg bg-slate-50 px-2.5 py-1 text-right">
        <div className="text-[10px] font-semibold uppercase text-slate-400">Prima</div>
        <div className="text-sm font-black text-slate-800">€{cart.premium}</div>
      </div>
      <ChevronRight size={16} className="shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-primary-500" />
    </button>
  );
}

function Funnel({ run }: { run: boolean }) {
  const max = FUNNEL[0].entered;
  return (
    <Card className="p-5">
      <h3 className="mb-1 flex items-center gap-2 text-sm font-bold text-slate-900"><Filter size={16} className="text-primary-600" /> Embudo del journey online</h3>
      <p className="mb-4 text-xs text-slate-400">Dónde se pierde el cliente — y dónde el agente interviene</p>
      <div className="space-y-2.5">
        {FUNNEL.map((f, i) => {
          const wPct = Math.round((f.entered / max) * 100);
          const dropPct = Math.round((f.dropped / f.entered) * 100);
          return (
            <div key={f.stage}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">{i + 1}. {f.stage}</span>
                <span className="text-slate-400">{fmtEur(f.entered)} entran · <span className="font-semibold text-primary-600">{dropPct}% abandona</span></span>
              </div>
              <div className="relative h-7 overflow-hidden rounded-lg bg-slate-100">
                <div className="h-full rounded-lg bg-gradient-to-r from-slate-700 to-slate-900" style={{ width: run ? `${wPct}%` : '0%', transition: `width 1s cubic-bezier(0.22,1,0.36,1) ${i * 0.1}s` }} />
                <div className="absolute right-0 top-0 h-full bg-primary-500/80" style={{ width: run ? `${(f.dropped / max) * 100}%` : '0%', transition: `width 1s cubic-bezier(0.22,1,0.36,1) ${i * 0.1 + 0.2}s` }} />
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-4 flex items-center gap-2 rounded-xl bg-primary-50 px-3 py-2.5 text-xs text-primary-700">
        <Zap size={14} /> <span><strong>6.640 carritos/día</strong> abandonados → el agente recupera el 28% automáticamente.</span>
      </div>
    </Card>
  );
}

function ReasonMix({ run }: { run: boolean }) {
  return (
    <Card className="p-5">
      <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-900"><Radar size={16} className="text-primary-600" /> ¿Por qué abandonan?</h3>
      <div className="space-y-3">
        {REASON_MIX.map((r) => {
          const meta = REASONS[r.key];
          return (
            <div key={r.key}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">{meta.label}</span>
                <span className="font-bold text-slate-800">{r.pct}%</span>
              </div>
              <Bar value={r.pct} color={TONE_BY_REASON[r.key]} run={run} height={7} />
              <div className="mt-0.5 text-[10px] text-slate-400">→ {meta.play}</div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

export default function RadarView({ onSelectCart }: { onSelectCart?: (id: string) => void }) {
  const [ref, seen] = useInView<HTMLDivElement>(0.05);
  const [freshId, setFreshId] = useState<string | null>(CARTS[0].id);

  // simula entrada de carritos "frescos" rotando el indicador
  useEffect(() => {
    let i = 0;
    const id = setInterval(() => { i = (i + 1) % CARTS.length; setFreshId(CARTS[i].id); }, 2600);
    return () => clearInterval(id);
  }, []);

  return (
    <div ref={ref} className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {KPIS.map((k) => <KpiCard key={k.id} kpi={k} run={seen} />)}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* feed en vivo */}
        <div className="lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary-600 text-white"><Radar size={15} /></span>
              Radar de abandono en vivo
            </h3>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1 text-xs font-bold text-primary-700">
              <span className="h-2 w-2 animate-pulse rounded-full bg-primary-500" /> Tiempo real
            </span>
          </div>
          <div className="space-y-2.5">
            {CARTS.map((c) => (
              <CartRow key={c.id} cart={c} fresh={c.id === freshId} onSelect={() => onSelectCart?.(c.id)} />
            ))}
          </div>
          <div className="mt-3 text-center text-xs text-slate-400">Mostrando 7 de 1.742 carritos · el agente actúa sobre todos automáticamente</div>
        </div>

        {/* columna derecha */}
        <div className="space-y-6">
          <Funnel run={seen} />
          <ReasonMix run={seen} />
        </div>
      </div>
    </div>
  );
}
