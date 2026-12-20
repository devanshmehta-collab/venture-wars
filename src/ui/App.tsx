import { AnimatePresence, motion } from 'motion/react';
import { useEffect } from 'react';
import { useGame, type Drawer } from '../store/useGame';
import { Landing } from './screens/Landing';
import { RoomScreen } from './screens/Room';
import { RevealScreen } from './screens/Reveal';
import { Crisis, ResolutionCard } from './screens/Crisis';
import { Finale } from './screens/Finale';
import { Drawers } from './screens/Drawers';
import { PLAYER, investorStats } from '../engine/ledger';
import { leaderboard } from '../engine/scoring';
import { roundOf, totalPitches } from '../engine/game';
import { fmtMoney } from '../engine/finance';
import { useTween } from './components/ui';
import { DemoGuide } from './components/DemoGuide';
import { Briefcase, Menu as MenuIcon, Newspaper, Trophy } from 'lucide-react';

const NAV: { id: Exclude<Drawer, null>; label: string; icon: typeof Trophy }[] = [
  { id: 'portfolio', label: 'Portfolio', icon: Briefcase },
  { id: 'standings', label: 'Table', icon: Trophy },
  { id: 'market', label: 'Market', icon: Newspaper },
  { id: 'menu', label: 'Menu', icon: MenuIcon },
];

function Hud() {
  const { game: g, setDrawer } = useGame();
  const cash = useTween(g?.investors[PLAYER].cash ?? 0);
  const port = useTween(g ? investorStats(g, PLAYER).portfolio : 0);
  if (!g) return null;
  const rank = leaderboard(g).findIndex((r) => r.id === PLAYER) + 1;
  const total = totalPitches(g);
  const season = g.mode !== 'career';
  const round = roundOf(g);
  const inPitches = g.phase === 'room' || g.phase === 'deal';
  const cur = Math.min(g.pitchNo + (inPitches ? 1 : 0), total);
  const groups = g.mode === 'demo' ? [2, 1, 1] : season ? [4, 4, 4] : null;
  let idx = 0;
  return (
    <header className="sticky top-0 z-30 backdrop-blur-xl bg-navy/85 border-b hair">
      <div className="max-w-[1380px] mx-auto px-4 md:px-6 h-14 flex items-center gap-4 md:gap-7">
        <div className="flex items-center gap-2.5 shrink-0">
          <svg width="20" height="20" viewBox="0 0 32 32"><path d="M6 8l10 17L26 8" stroke="#C6A66B" strokeWidth="2.6" fill="none" /></svg>
          <span className="font-semibold tracking-[.26em] text-[12px] hidden md:inline">VENTURE<span className="gold"> WARS</span></span>
        </div>
        <div className="flex flex-col gap-1 min-w-0" aria-label={`Pitch ${cur} of ${total}`}>
          <div className="flex items-center gap-3">
            {groups ? groups.map((n, gi) => (
              <div key={gi} className="flex gap-[3px]">{Array.from({ length: n }, () => { const k = idx++; return <span key={k} className={`w-3.5 h-[5px] ${k < g.pitchNo ? 'bg-gold' : k === g.pitchNo && inPitches ? 'bg-ivory animate-pulse' : 'bg-white/15'}`} />; })}</div>
            )) : <div className="w-40 h-[5px] bg-white/15"><div className="h-full bg-gold" style={{ width: `${(g.pitchNo / total) * 100}%` }} /></div>}
          </div>
          <div className="eyebrow !text-[9.5px] truncate">{g.phase === 'ended' ? 'Season complete' : g.phase === 'reveal' || g.phase === 'crisis' ? `Year ${g.year}` : `Pitch ${cur} of ${total}${round && season ? ` · ${round.title.split('·').pop()!.trim()}` : ` · Year ${g.year}`}`}</div>
        </div>
        <div className="ml-auto flex items-center gap-4 md:gap-7">
          <div className="text-right"><div className="eyebrow !text-[9.5px]">Capital</div><div className="mono text-[15px] gold whitespace-nowrap">{fmtMoney(cash)}</div></div>
          <div className="text-right hidden sm:block"><div className="eyebrow !text-[9.5px]">Portfolio</div><div className="mono text-[15px] whitespace-nowrap">{fmtMoney(port)}</div></div>
          <button className="text-right cursor-pointer hover:opacity-80" onClick={() => setDrawer('standings')} aria-label={`Rank ${rank} of 5`}><div className="eyebrow !text-[9.5px]">Rank</div><div className="mono text-[15px] whitespace-nowrap">#{rank}<span className="dim text-[11px]"> / 5</span></div></button>
          <nav className="flex items-center gap-0.5">
            {NAV.map((n) => <button key={n.id} onClick={() => setDrawer(n.id)} aria-label={n.label} title={n.label} className="flex items-center gap-1.5 px-2.5 py-2 text-[12px] text-slate hover:text-ivory hover:bg-white/5 cursor-pointer transition-colors"><n.icon size={16} /><span className="hidden xl:inline">{n.label}</span></button>)}
          </nav>
        </div>
      </div>
    </header>
  );
}

function Toasts() {
  const toasts = useGame((s) => s.toasts);
  return (
    <div className="fixed left-5 bottom-5 z-[60] flex flex-col gap-2 items-start pointer-events-none" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div key={t.id} initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }}
            className={`panel px-4 py-2.5 text-[13px] max-w-xs ${t.kind === 'gold' ? 'text-gold' : t.kind === 'bad' ? 'text-[#e08a84]' : t.kind === 'good' ? 'text-emerald' : ''}`}
            style={{ boxShadow: `inset 0 0 0 1px ${t.kind === 'gold' ? '#c6a66b' : t.kind === 'bad' ? '#d0605a66' : '#2a3547'}` }}>
            {t.kind === 'gold' && <span className="mr-1.5">★</span>}{t.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function App() {
  const { game, screen, settings } = useGame();
  useEffect(() => { document.documentElement.classList.toggle('reduce-motion', settings.reduceMotion); }, [settings.reduceMotion]);
  const inGame = screen === 'game' && !!game;
  const body = !inGame ? <Landing /> : game!.phase === 'reveal' ? <RevealScreen /> : game!.phase === 'crisis' ? <Crisis /> : game!.phase === 'ended' ? <Finale /> : <RoomScreen />;
  const key = !inGame ? 'landing' : game!.phase === 'deal' ? 'room' : game!.phase;
  return (
    <div className="min-h-full">
      {inGame && game!.phase !== 'ended' && <Hud />}
      {inGame && <DemoGuide />}
      <AnimatePresence mode="wait">
        <motion.main key={key} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>{body}</motion.main>
      </AnimatePresence>
      {inGame && <Drawers />}
      {inGame && <ResolutionCard />}
      <Toasts />
    </div>
  );
}
