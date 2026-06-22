import { useEffect, useMemo, useState } from 'react';
import {
  Brain, MessageCircle, Mail, Phone, Smartphone, Bell, Sparkles, Zap, Clock,
  Target, Gift, Send, CheckCircle2, Loader2, ArrowRight, PartyPopper,
} from 'lucide-react';
import {
  CARTS, REASONS, PRODUCT_EMOJI, type Cart, type Channel,
} from '../data/cart';
import { Card, Chip, useCountUp } from '../lib/ui';

const CHANNEL_ICON: Record<Channel, React.ElementType> = {
  WhatsApp: MessageCircle, Email: Mail, 'Llamada': Phone, SMS: Smartphone, 'Push app': Bell,
};
const CHANNEL_COLOR: Record<Channel, string> = {
  WhatsApp: '#25D366', Email: '#4F46E5', 'Llamada': '#7C3AED', SMS: '#0EA5E9', 'Push app': '#F59E0B',
};

function buildMessage(cart: Cart): string[] {
  const first = cart.customer.split(' ')[0];
  const emoji = PRODUCT_EMOJI[cart.product];
  const price = cart.incentive?.includes('−10%') ? Math.round(cart.premium * 0.9) : cart.premium;
  switch (cart.reason) {
    case 'precio':
      return [
        `Hola ${first} 👋 Soy el asistente de Acme.`,
        `Vi que estabas a un paso de proteger tu ${cart.product.toLowerCase()} ${emoji}. ¿Te quedó alguna duda con el precio?`,
        `Por ser cliente vinculado puedo aplicarte el incentivo de fidelidad: quedaría en ${price} €/año.`,
        `Retomas justo donde lo dejaste 👇`,
        `🔗 Completar mi seguro de ${cart.product}`,
      ];
    case 'dudas':
      return [
        `Hola ${first} 👋 Soy tu asistente de Acme.`,
        `Tu seguro de ${cart.product} ${emoji} estaba casi listo. Vi que mirabas las coberturas — te resuelvo cualquier duda en un momento.`,
        `Te resumo qué incluye y, si encaja, lo dejamos cerrado hoy.`,
        `🔗 Ver coberturas y terminar`,
      ];
    case 'comparando':
      return [
        `Hola ${first} 👋`,
        `Sé que comparar es lo más sensato antes de contratar tu ${cart.product} ${emoji}.`,
        `Te paso una comparativa honesta: dónde ganamos (cuadro médico, sin esperas) y el precio final con tu ventaja de cliente.`,
        `🔗 Ver comparativa y decidir`,
      ];
    case 'distraccion':
      return [
        `Hola ${first} 👋 Tu cotización de ${cart.product} ${emoji} sigue guardada.`,
        `Sé que el día a día se come el tiempo — la dejé lista para que la termines en 1 clic.`,
        `🔗 Retomar donde lo dejé`,
      ];
    case 'friccion':
      return [
        `Hola ${first} 👋 Soy el asistente de Acme.`,
        `Vi que el último paso de tu ${cart.product} ${emoji} se complicó. Lo he simplificado: te quedan 2 datos y lo precargo yo.`,
        `🔗 Terminar en 30 segundos`,
      ];
    default:
      return [
        `Hola ${first} 👋 Tu seguro de ${cart.product} ${emoji} quedó a un paso.`,
        `Te ayudo a adjuntar lo que faltaba — carga asistida, sin complicaciones.`,
        `🔗 Completar mi seguro`,
      ];
  }
}

function AgentPlan({ cart }: { cart: Cart }) {
  const [phase, setPhase] = useState(0); // 0 thinking, 1 diag, 2 strategy, 3 message, 4 converting, 5 done
  const reason = REASONS[cart.reason];
  const message = useMemo(() => buildMessage(cart), [cart]);
  const ChannelIcon = CHANNEL_ICON[cart.channel];
  const recovered = useCountUp(cart.premium, 1400, phase >= 5);

  // reinicia y avanza la secuencia cuando cambia el carrito
  useEffect(() => {
    setPhase(0);
    const timers = [
      setTimeout(() => setPhase(1), 1100),
      setTimeout(() => setPhase(2), 2100),
      setTimeout(() => setPhase(3), 3100),
    ];
    return () => timers.forEach(clearTimeout);
  }, [cart.id]);

  const launch = () => { setPhase(4); setTimeout(() => setPhase(5), 1900); };

  return (
    <div className="space-y-3">
      {/* cabecera cliente */}
      <div className="flex items-center gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-white">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-xl">{PRODUCT_EMOJI[cart.product]}</div>
        <div className="min-w-0 flex-1">
          <div className="truncate font-bold">{cart.customer}</div>
          <div className="text-xs text-white/55">{cart.segment} · seguro de {cart.product} · €{cart.premium}/año</div>
        </div>
        <Chip tone="amber" className="!bg-white/10 !border-white/10 !text-white">abandonó en {cart.stage}</Chip>
      </div>

      {/* thinking */}
      {phase === 0 && (
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-4 animate-fade-in">
          <Loader2 size={18} className="animate-spin text-primary-500" />
          <span className="text-sm font-medium text-slate-600">El agente analiza el journey y las señales…</span>
          <span className="ml-auto flex gap-1">
            {[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 rounded-full bg-primary-400 animate-pulse-soft" style={{ animationDelay: `${i * 160}ms` }} />)}
          </span>
        </div>
      )}

      {/* 1. Diagnóstico */}
      {phase >= 1 && (
        <Card className="p-4 animate-slide-in">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-primary-600"><Brain size={13} /> Diagnóstico · paso 1</div>
          <div className="mt-2 flex items-center gap-2">
            <Chip tone={reason.tone}>{reason.label}</Chip>
            <span className="text-sm text-slate-500">probabilidad de recuperación</span>
            <span className="ml-auto text-lg font-black text-emerald-600">{cart.recovProb}%</span>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {cart.signals.map((s) => (
              <span key={s} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600">{s}</span>
            ))}
          </div>
        </Card>
      )}

      {/* 2. Estrategia */}
      {phase >= 2 && (
        <Card className="p-4 animate-slide-in">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-violet-600"><Target size={13} /> Estrategia · paso 2</div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-slate-200 p-2.5 text-center">
              <ChannelIcon size={18} className="mx-auto mb-1" style={{ color: CHANNEL_COLOR[cart.channel] }} />
              <div className="text-[10px] uppercase text-slate-400">canal</div>
              <div className="text-sm font-bold text-slate-800">{cart.channel}</div>
            </div>
            <div className="rounded-xl border border-slate-200 p-2.5 text-center">
              <Clock size={18} className="mx-auto mb-1 text-slate-500" />
              <div className="text-[10px] uppercase text-slate-400">momento</div>
              <div className="text-sm font-bold text-slate-800">{cart.delay}</div>
            </div>
            <div className="rounded-xl border border-slate-200 p-2.5 text-center">
              <Gift size={18} className="mx-auto mb-1 text-primary-500" />
              <div className="text-[10px] uppercase text-slate-400">incentivo</div>
              <div className="text-[11px] font-bold leading-tight text-slate-800">{cart.incentive ?? '—'}</div>
            </div>
          </div>
        </Card>
      )}

      {/* 3. Mensaje */}
      {phase >= 3 && (
        <Card className="overflow-hidden animate-slide-in">
          <div className="flex items-center gap-2 px-4 py-2.5 text-white" style={{ background: CHANNEL_COLOR[cart.channel] }}>
            <ChannelIcon size={16} /> <span className="text-sm font-bold">{cart.channel} · Acme</span>
            <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold"><Sparkles size={10} /> generado por IA</span>
          </div>
          <div className="space-y-2 bg-[#ECE5DD]/50 px-4 py-3">
            {message.map((line, i) => (
              <div key={i} className="max-w-[88%] rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-sm text-slate-700 shadow-sm" style={{ animation: `slideIn 0.4s ease-out ${i * 0.25}s both` }}>
                {line.startsWith('🔗') ? <span className="font-semibold text-primary-600">{line}</span> : line}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* 4/5. Lanzar + conversión */}
      {phase >= 3 && phase < 4 && (
        <button onClick={launch} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary-600 px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-primary-900/20 transition hover:bg-primary-700">
          <Send size={16} /> Lanzar recuperación
        </button>
      )}
      {phase === 4 && (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-sm font-semibold text-slate-600">
          <Loader2 size={16} className="animate-spin text-primary-500" /> Enviando y esperando respuesta del cliente…
        </div>
      )}
      {phase >= 5 && (
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-600 px-5 py-4 text-white animate-pop-in">
          <div className="flex items-center gap-3">
            <PartyPopper size={26} />
            <div className="flex-1">
              <div className="font-black">¡Carrito recuperado!</div>
              <div className="text-xs text-white/80">{cart.customer.split(' ')[0]} completó su seguro de {cart.product}</div>
            </div>
            <div className="text-right">
              <div className="text-[10px] uppercase text-white/70">prima rescatada</div>
              <div className="text-2xl font-black">€{recovered}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function RecoveryView({ initialCart }: { initialCart?: string }) {
  const [selected, setSelected] = useState<string>(initialCart ?? CARTS[0].id);
  useEffect(() => { if (initialCart) setSelected(initialCart); }, [initialCart]);
  const cart = CARTS.find((c) => c.id === selected) ?? CARTS[0];

  return (
    <div className="space-y-5">
      <div className="text-center">
        <h2 className="text-2xl font-black tracking-tight text-slate-900">Motor de recuperación</h2>
        <p className="mx-auto mt-2 max-w-2xl text-slate-600">Elige un carrito abandonado y observa cómo el agente lo diagnostica, decide la estrategia y redacta el mensaje perfecto — en segundos.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* lista */}
        <div className="lg:col-span-2">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-700"><Zap size={15} className="text-primary-600" /> Carritos en cola de recuperación</div>
          <div className="space-y-2">
            {CARTS.map((c) => {
              const active = c.id === selected;
              return (
                <button key={c.id} onClick={() => setSelected(c.id)}
                  className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${active ? 'border-primary-300 bg-primary-50/60 shadow-sm' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-base">{PRODUCT_EMOJI[c.product]}</div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold text-slate-800">{c.customer}</div>
                    <div className="text-[11px] text-slate-500">{c.product} · €{c.premium} · {REASONS[c.reason].label}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-black text-emerald-600">{c.recovProb}%</div>
                    {active && <ArrowRight size={13} className="ml-auto text-primary-500" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* plan del agente */}
        <div className="lg:col-span-3">
          <AgentPlan key={cart.id} cart={cart} />
        </div>
      </div>
    </div>
  );
}
