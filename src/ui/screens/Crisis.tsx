import { motion, AnimatePresence } from 'motion/react';
import { useGame } from '../../store/useGame';
import { Logo, Portrait, ProductArt } from '../components/art';
import { resolveEvent, advisoryCap } from '../../engine/game';
import { STARTUP_BY_ID } from '../../engine/data/startups';
import { INDUSTRIES } from '../../engine/data/industries';
import { PLAYER } from '../../engine/ledger';
import { monthlyBurn, runwayMonths } from '../../engine/company';
import { fmtMoney } from '../../engine/finance';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import { sfx } from '../audio';

/** One real decision at a time: what happened, what it costs, what could go wrong. */
export function Crisis() {
  const { game: g, act, setResolution } = useGame();
  if (!g) return null;
  const p = g.pending[0];
  if (!p) return null;
  const c = g.companies[p.companyId];
  const t = STARTUP_BY_ID[p.companyId];
  const pos = g.investors[PLAYER].positions[p.companyId];
  const stake = c.cap[PLAYER] ?? 0;
  const burn = monthlyBurn(c);
  const rw = runwayMonths(c);
  const cash = g.investors[PLAYER].cash;
  const total = g.pending.length;
  const choose = (idx: number) => {
    const r = act((s) => resolveEvent(s, p.id, idx));
    if (r.ok) { const last = useGame.getState().game!.season.last; if (last) setResolution(last); sfx.click(); }
  };
  const round = g.season.mode !== 'career' && g.year >= 4;
  const ODDS = { good: ['Good odds', 'chip-em'], even: ['Coin flip', 'chip-gold'], long: ['Long shot', 'chip-loss'] } as const;
  return (
    <div className="relative min-h-[calc(100vh-56px-var(--demo-h,0px))] grain">
      <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(ellipse 60% 50% at 50% 0%, #d0605a1f 0%, transparent 70%)' }} />
      <div className="absolute inset-0 vignette pointer-events-none" />
      <div className="relative max-w-[1100px] mx-auto px-5 py-8">
        <div className="flex items-center gap-3 eyebrow"><AlertTriangle size={14} className="text-loss" /><span className="neg">{round ? 'The Crisis Round' : 'Decision needed'}</span><span className="dim">· Year {round ? g.year + 1 : g.year} · {total} {total === 1 ? 'decision' : 'decisions'} left</span></div>
        <AnimatePresence mode="wait">
          <motion.div key={p.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-5 grid md:grid-cols-[260px_1fr] gap-7">
            <div>
              <div className="panel overflow-hidden"><ProductArt id={t.id} industry={t.industry} height={130} /><div className="p-4 flex gap-3 items-center"><Logo name={t.name} seed={t.id} size={42} industry={t.industry} /><div><div className="text-lg font-medium leading-tight">{t.name}</div><div className="eyebrow">{INDUSTRIES[t.industry].label}</div></div></div></div>
              <div className="panel p-4 mt-4 space-y-3 text-[13px]">
                <div className="flex gap-3 items-center"><Portrait seed={t.founder.name} gender={t.founder.gender} size={46} expr="nervous" /><div><div className="font-medium">{t.founder.name}</div><div className="text-[11px] dim">Founder</div></div></div>
                <div className="flex justify-between"><span className="text-slate">Your stake</span><span className="mono">{(stake * 100).toFixed(1)}% · {fmtMoney(stake * c.valuation)}</span></div>
                <div className="flex justify-between"><span className="text-slate">You invested</span><span className="mono">{fmtMoney(pos?.investedTotal ?? 0)}</span></div>
                <div className="flex justify-between"><span className="text-slate">Cash in the company</span><span className="mono">{fmtMoney(c.fin.cash)}</span></div>
                <div className="flex justify-between"><span className="text-slate">Runway</span><span className={`mono ${rw < 6 ? 'neg' : ''}`}>{burn <= 0 ? 'self-funding' : `${rw.toFixed(1)} months`}</span></div>
                <div className="flex justify-between"><span className="text-slate">Your cash</span><span className="mono gold">{fmtMoney(cash)}</span></div>
              </div>
            </div>
            <div>
              <h1 className="serif text-[clamp(1.7rem,3.4vw,2.7rem)] leading-tight">{p.title}</h1>
              <p className="text-[17px] text-ivory/85 mt-4 leading-relaxed max-w-[60ch]">{p.body}</p>
              <div className="mt-7 space-y-2.5">
                {p.options.map((o, idx) => {
                  const poor = o.cost > cash + 1e-9;
                  const noAdv = o.adv > 0 && g.advisoryUsed + o.adv > advisoryCap(g);
                  const dis = poor || noAdv;
                  return (
                    <button key={idx} disabled={dis} onClick={() => choose(idx)} className="w-full text-left p-4 bg-white/[.05] hover:bg-white/[.1] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors flex items-start gap-4 group">
                      <span className="mono dim w-5 mt-0.5">{idx + 1}</span>
                      <span className="flex-1"><span className="flex items-center gap-2.5"><span className="text-[16px] font-medium">{o.label}</span>{o.odds && <span className={`chip ${ODDS[o.odds][1]} !text-[9px]`}>{ODDS[o.odds][0]}</span>}</span><span className="block text-[13px] text-slate mt-1 leading-snug">{o.hint}</span>{o.up && o.down && o.up !== o.down && <span className="block text-[11.5px] mt-1.5 leading-snug"><span className="pos">Best case:</span> <span className="text-slate">{o.up}</span><br /><span className="neg">Worst case:</span> <span className="text-slate">{o.down}</span></span>}{poor && <span className="block text-[11px] neg mt-1">You cannot afford this.</span>}</span>
                      <span className="text-right shrink-0">{o.cost > 0 ? <span className="mono gold text-[15px]">{fmtMoney(o.cost)}</span> : <span className="mono dim text-[13px]">free</span>}<ArrowRight size={15} className="ml-auto mt-2 opacity-0 group-hover:opacity-70 transition-opacity" /></span>
                    </button>
                  );
                })}
              </div>
              <div className="text-[12px] dim mt-4">No option is a sure thing. Each one changes the odds, not the outcome.</div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

/** What your choice did. Shown over the next screen until acknowledged. */
export function ResolutionCard() {
  const { resolution, setResolution } = useGame();
  return (
    <AnimatePresence>
      {resolution && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <motion.div initial={{ scale: 0.92, y: 20 }} animate={{ scale: 1, y: 0 }} className="panel max-w-[560px] w-full p-7" style={{ boxShadow: `inset 0 0 0 1px ${resolution.tone === 'good' ? '#36c98f77' : resolution.tone === 'bad' ? '#d0605a77' : '#2a3547'}` }}>
            <div className={`eyebrow ${resolution.tone === 'good' ? 'pos' : resolution.tone === 'bad' ? 'neg' : ''}`}>{resolution.tone === 'good' ? 'It worked' : resolution.tone === 'bad' ? 'It did not go well' : 'Outcome'}</div>
            <div className="serif text-2xl mt-2 leading-snug">{resolution.title}</div>
            <p className="text-slate text-[15px] mt-3 leading-relaxed">{resolution.text}</p>
            <button autoFocus className="btn btn-gold mt-6 !px-9" onClick={() => setResolution(null)}>Continue <ArrowRight size={15} /></button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
