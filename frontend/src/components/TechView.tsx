import {
  ShieldCheck, ArrowRight, Cpu, Database, Radar, Lock, GitBranch, Activity,
  CheckCircle2, Zap, Send,
} from 'lucide-react';
import { Card, useInView } from '../lib/ui';
import { MS_STACK, publicAsset } from '../brand';

const FLOW = [
  { logo: publicAsset('logos/functions.svg'), title: 'Abandono detectado', text: 'Event Grid + Functions capturan el evento del journey en milisegundos.' },
  { logo: publicAsset('logos/foundry.svg'), title: 'Agente en AI Foundry', text: 'Microsoft Agent Framework activa el agente de recuperación.' },
  { logo: publicAsset('logos/azure-openai.svg'), title: 'Azure OpenAI', text: 'Diagnostica el motivo del abandono y redacta el mensaje personalizado.' },
  { logo: publicAsset('logos/communication.svg'), title: 'Entrega multicanal', text: 'Communication Services envía por WhatsApp, email, SMS o push.' },
  { logo: publicAsset('logos/cosmos-db.svg'), title: 'Traza y mide', text: 'Cosmos DB + Fabric registran el resultado y la prima rescatada.' },
];

const GOVERNANCE = [
  { icon: Lock, title: 'Consentimiento y Entra ID', text: 'Solo se contacta a clientes con consentimiento; identidad y acceso gobernados.' },
  { icon: ShieldCheck, title: 'AI Gateway (APIM)', text: 'Cada mensaje generado pasa por políticas de seguridad, límites y auditoría.' },
  { icon: GitBranch, title: 'Gobierno con GitHub', text: 'Plantillas y prompts versionados; eval gate de tono y cumplimiento en cada cambio.' },
  { icon: Activity, title: 'Observabilidad', text: 'App Insights traza cada recuperación: canal, latencia, coste y conversión.' },
];

function FlowNode({ logo, title, text, i, run }: { logo: string; title: string; text: string; i: number; run: boolean }) {
  return (
    <div className="flex items-stretch gap-3">
      <div className="relative flex w-44 shrink-0 flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" style={{ animation: run ? `slideIn 0.5s ease-out ${0.12 * i}s both` : undefined }}>
        <img src={logo} alt="" className="mb-2 h-7 w-7" />
        <div className="text-sm font-bold text-slate-900">{title}</div>
        <div className="mt-1 text-[11px] leading-snug text-slate-500">{text}</div>
      </div>
      {i < FLOW.length - 1 && <div className="flex items-center self-center text-primary-400"><ArrowRight size={20} className="animate-pulse-soft" /></div>}
    </div>
  );
}

export default function TechView() {
  const [ref, seen] = useInView<HTMLDivElement>(0.05);
  return (
    <div ref={ref} className="space-y-8">
      <div className="text-center">
        <div className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white"><Cpu size={13} /> La tecnología detrás del rescate</div>
        <h2 className="mt-4 text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">Recuperación event-driven sobre Microsoft</h2>
        <p className="mx-auto mt-3 max-w-2xl text-balance text-slate-600">Desde el instante del abandono hasta la venta recuperada: una arquitectura de eventos, agentes y entrega multicanal, segura y auditable.</p>
      </div>

      <Card className="overflow-hidden p-6">
        <h3 className="mb-5 flex items-center gap-2 text-sm font-bold text-slate-900"><Radar size={16} className="text-primary-600" /> Flujo de una recuperación</h3>
        <div className="scrollbar-clean overflow-x-auto pb-2">
          <div className="flex min-w-max items-stretch gap-3">
            {FLOW.map((f, i) => <FlowNode key={f.title} {...f} i={i} run={seen} />)}
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-700"><Zap size={16} /> <span>Reacción en <strong>&lt; 90 segundos</strong> desde el abandono.</span></div>
          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700"><CheckCircle2 size={16} /> <span>Mensaje con fuentes y registro de auditoría completo.</span></div>
        </div>
      </Card>

      <div>
        <h3 className="mb-4 flex items-center gap-2 text-lg font-bold text-slate-900"><Database size={18} className="text-primary-600" /> Stack tecnológico</h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {MS_STACK.map((t, i) => (
            <Card key={t.name} className="p-5" hover>
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-slate-50 ring-1 ring-slate-100" style={{ animation: seen ? `popIn 0.5s ease-out ${0.06 * i}s both` : undefined }}>
                <img src={t.logo} alt={t.name} className="h-6 w-6" />
              </div>
              <div className="text-sm font-bold text-slate-900">{t.name}</div>
              <div className="mt-1 text-xs leading-relaxed text-slate-500">{t.role}</div>
            </Card>
          ))}
        </div>
      </div>

      <Card className="bg-gradient-to-br from-surface-900 to-surface-850 p-6 text-white">
        <h3 className="mb-1 flex items-center gap-2 text-lg font-bold"><ShieldCheck size={18} className="text-primary-400" /> Gobierno y confianza</h3>
        <p className="mb-5 text-sm text-white/60">Contactar a un cliente exige responsabilidad. Cada capa protege marca, datos y cumplimiento.</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {GOVERNANCE.map((g) => (
            <div key={g.title} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur">
              <g.icon size={20} className="mb-2.5 text-primary-300" />
              <div className="text-sm font-bold">{g.title}</div>
              <div className="mt-1 text-xs leading-relaxed text-white/55">{g.text}</div>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { icon: Radar, big: '< 90 s', label: 'de abandono a primera acción', tone: 'text-primary-600' },
          { icon: Send, big: '5 canales', label: 'orquestados por el agente', tone: 'text-emerald-600' },
          { icon: Activity, big: '100%', label: 'mensajes trazables y auditables', tone: 'text-violet-600' },
        ].map((s) => (
          <Card key={s.label} className="flex items-center gap-4 p-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-50"><s.icon size={22} className={s.tone} /></div>
            <div><div className={`text-2xl font-black ${s.tone}`}>{s.big}</div><div className="text-xs text-slate-500">{s.label}</div></div>
          </Card>
        ))}
      </div>
    </div>
  );
}
