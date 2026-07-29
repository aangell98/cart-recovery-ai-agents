import { useState } from 'react';
import { Sparkles, Radar, Wand2, BarChart3, Cpu, PlayCircle, Menu, X, Zap } from 'lucide-react';
import { BRAND } from './brand';
import { BrandLogo } from './lib/ui';
import HeroView from './components/HeroView';
import RadarView from './components/RadarView';
import RecoveryView from './components/RecoveryView';
import ResultsView from './components/ResultsView';
import TechView from './components/TechView';
import AutoPlayDemo from './components/AutoPlayDemo';
import LiveRecovery from './live/LiveRecovery';
import { useHealth } from './live/api';
import { LiveBadge } from './live/LiveBadge';
import { LIVE_TICKER } from './data/cart';

type Tab = 'inicio' | 'radar' | 'recuperacion' | 'resultados' | 'tecnologia';

const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
  { id: 'inicio', label: 'Inicio', icon: Sparkles },
  { id: 'radar', label: 'Radar', icon: Radar },
  { id: 'recuperacion', label: 'Recuperación', icon: Wand2 },
  { id: 'resultados', label: 'Resultados', icon: BarChart3 },
  { id: 'tecnologia', label: 'Tecnología', icon: Cpu },
];

export default function App() {
  const [mode, setMode] = useState<'intro' | 'vivo'>('intro');
  const [tab, setTab] = useState<Tab>('inicio');
  const [demo, setDemo] = useState(false);
  const [menu, setMenu] = useState(false);
  const [selectedCart, setSelectedCart] = useState<string | undefined>(undefined);
  const { health, status } = useHealth();

  const goToRecovery = (cartId: string) => { setSelectedCart(cartId); setTab('recuperacion'); };

  return (
    <div className="min-h-screen bg-[#F6F7F9]">
      <div className="overflow-hidden border-b border-slate-200 bg-surface-900 py-1.5">
        <div className="flex w-max animate-marquee items-center gap-10 whitespace-nowrap text-xs text-white/60">
          {[...LIVE_TICKER, ...LIVE_TICKER].map((t, i) => (
            <span key={i} className="inline-flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-primary-500" />{t}</span>
          ))}
        </div>
      </div>

      <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3">
          <div className="flex items-center gap-3">
            <BrandLogo className="h-7 w-auto" />
            <div className="hidden h-8 w-px bg-slate-200 sm:block" />
            <div className="hidden sm:block">
              <h1 className="text-sm font-bold leading-tight text-slate-900">{BRAND.product} <span className="text-primary-600">{BRAND.productAccent}</span></h1>
              <p className="text-[10px] text-slate-400">{BRAND.unit} · gobernado por Microsoft</p>
            </div>
          </div>

          {mode === 'intro' && (
            <nav className="hidden items-center gap-1 md:flex">
              {TABS.map(({ id, label, icon: Icon }) => (
                <button key={id} onClick={() => setTab(id)}
                  className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition ${tab === id ? 'bg-primary-50 text-primary-700' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'}`}>
                  <Icon size={15} /> {label}
                </button>
              ))}
            </nav>
          )}

          <div className="flex items-center gap-2">
            {mode === 'vivo' && <span className="hidden lg:block"><LiveBadge health={health} status={status} /></span>}
            <div className="hidden items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5 sm:flex">
              <button onClick={() => setMode('intro')} className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${mode === 'intro' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Intro</button>
              <button onClick={() => setMode('vivo')} className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${mode === 'vivo' ? 'bg-primary-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                <Zap size={12} className={mode === 'vivo' ? 'fill-white' : ''} /> {health?.service === 'offline-preservation' ? 'PRESERVADO' : 'EN VIVO'}
              </button>
            </div>
            {mode === 'intro' && (
              <button onClick={() => setDemo(true)} className="hidden items-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-bold text-white shadow-lg shadow-primary-900/20 transition hover:bg-primary-700 lg:flex">
                <PlayCircle size={16} /> Demo automática
              </button>
            )}
            <button onClick={() => setMenu(!menu)} className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 md:hidden">
              {menu ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        {menu && (
          <div className="border-t border-slate-100 px-5 py-2 md:hidden">
            <div className="mb-2 flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-0.5">
              <button onClick={() => setMode('intro')} className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-bold ${mode === 'intro' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>Intro</button>
              <button onClick={() => { setMode('vivo'); setMenu(false); }} className={`flex flex-1 items-center justify-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold ${mode === 'vivo' ? 'bg-primary-600 text-white shadow-sm' : 'text-slate-500'}`}><Zap size={12} className={mode === 'vivo' ? 'fill-white' : ''} /> EN VIVO</button>
            </div>
            {mode === 'intro' && TABS.map(({ id, label, icon: Icon }) => (
              <button key={id} onClick={() => { setTab(id); setMenu(false); }}
                className={`flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold ${tab === id ? 'bg-primary-50 text-primary-700' : 'text-slate-600'}`}>
                <Icon size={16} /> {label}
              </button>
            ))}
            {mode === 'intro' && (
              <button onClick={() => { setDemo(true); setMenu(false); }} className="mt-1 flex w-full items-center gap-2 rounded-lg bg-primary-600 px-3 py-2.5 text-sm font-bold text-white">
                <PlayCircle size={16} /> Demo automática
              </button>
            )}
          </div>
        )}
      </header>

      <main className="mx-auto max-w-7xl px-5 py-8">
        {mode === 'vivo' ? (
          <LiveRecovery health={health} status={status} />
        ) : (
          <>
            {tab === 'inicio' && <HeroView onStartDemo={() => setDemo(true)} onExplore={() => setTab('radar')} onGoLive={() => setMode('vivo')} />}
            {tab === 'radar' && <RadarView onSelectCart={goToRecovery} />}
            {tab === 'recuperacion' && <RecoveryView initialCart={selectedCart} />}
            {tab === 'resultados' && <ResultsView />}
            {tab === 'tecnologia' && <TechView />}
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-3 px-5 text-center">
          <div className="flex items-center gap-3">
            <BrandLogo className="h-6 w-auto" />
            <span className="text-slate-300">×</span>
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600"><img src={BRAND.microsoftLogo} alt="Microsoft" className="h-5 w-5" /> Microsoft</span>
          </div>
          <p className="max-w-xl text-xs text-slate-400">
            Demo conceptual · Caso de uso {BRAND.caseId} «{BRAND.caseTitle}». Datos ficticios.
            Construido con Microsoft Agent Framework · Azure AI Foundry · Azure OpenAI · Communication Services · Cosmos DB · API Management.
          </p>
        </div>
      </footer>

      <AutoPlayDemo open={demo} onClose={() => setDemo(false)} />
    </div>
  );
}
