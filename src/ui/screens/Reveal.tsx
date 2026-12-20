import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useGame } from '../../store/useGame';
import { CardView, StandingsList } from '../components/reveal';
import { Portrait } from '../components/art';
import { continueAfterReveal } from '../../engine/game';
import { PLAYER } from '../../engine/ledger';
import { RIVAL_BY_ID } from '../../engine/data/investors';
import { fmtMoney } from '../../engine/finance';
import { ArrowRight, ChevronsRight, Newspaper } from 'lucide-react';
import { sfx } from '../audio';

/** The cinematic between rounds: title, one card per company, then the table. */
export function RevealScreen() {
  const { game: g, act } = useGame();
  const seq = g?.reveal;
  const [i, setI] = useState(-1);
  const n = seq?.cards.length ?? 0;
  const next = useMemo(() => {
    if (!g) return '';
    const seg = g.season.plan[g.season.seg];
    return seg?.kind === 'pitches' ? seg.title.split('·').pop()!.trim() : 'the next round';
  }, [g?.season.seg]);
  if (!g || !seq) return null;
  const step = i < 0 ? 'title' : i < n ? 'card' : 'table';
  const go = () => { sfx.whoosh(); setI((x) => x + 1); };
  const me = seq.standings.find((s) => s.id === PLAYER)!;
  return (
    <div className="relative min-h-[calc(100vh-56px-var(--demo-h,0px))] grain flex flex-col">
      <div className="absolute inset-0 spot opacity-80 pointer-events-none" />
      <div className="absolute inset-0 vignette pointer-events-none" />
      <div className="relative max-w-[1180px] w-full mx-auto px-5 py-8 flex-1 flex flex-col">
        <div className="flex items-center justify-between">
          <div className="eyebrow gold">{seq.title}</div>
          {step !== 'table' && <button className="btn btn-ghost btn-sm" onClick={() => setI(n)}>Skip <ChevronsRight size={14} /></button>}
        </div>
        <div className="flex-1 flex items-center">
          <div className="w-full">
            <AnimatePresence mode="wait">
              {step === 'title' && (
                <motion.div key="t" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-center max-w-[820px] mx-auto">
                  <div className="eyebrow">Year {seq.yearFrom} → Year {seq.yearTo}</div>
                  <h1 className="serif text-[clamp(2.4rem,6vw,4.6rem)] leading-tight mt-4">{seq.title}</h1>
                  <p className="text-slate text-xl mt-4">{seq.sub}</p>
                  {seq.headlines.length > 0 && (
                    <div className="mt-8 text-left panel p-5 max-w-[640px] mx-auto">
                      <div className="eyebrow flex items-center gap-2 mb-3"><Newspaper size={13} /> The Market Brief</div>
                      <ul className="space-y-2 text-[14px]">{seq.headlines.map((h, k) => <motion.li key={k} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.5 + k * 0.25 }} className="flex gap-2"><span className="gold">▪</span>{h}</motion.li>)}</ul>
                    </div>
                  )}
                  <button autoFocus className="btn btn-gold mt-10 !px-12 !py-3.5" onClick={go}>{n ? 'Reveal' : 'Continue'} <ArrowRight size={16} /></button>
                </motion.div>
              )}
              {step === 'card' && (
                <motion.div key={`c${i}`} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.4 }}>
                  <CardView card={seq.cards[i]} />
                  <div className="flex items-center justify-between mt-8">
                    <div className="flex gap-1.5">{seq.cards.map((_, k) => <span key={k} className={`w-6 h-[3px] ${k <= i ? 'bg-gold' : 'bg-white/15'}`} />)}</div>
                    <button autoFocus className="btn btn-gold !px-10" onClick={go}>{i + 1 < n ? 'Next' : 'See the table'} <ArrowRight size={15} /></button>
                  </div>
                </motion.div>
              )}
              {step === 'table' && (
                <motion.div key="s" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="grid lg:grid-cols-[1.2fr_1fr] gap-8 items-start">
                  <div>
                    <div className="eyebrow gold">The table</div>
                    <h2 className="serif text-4xl mt-2">{me.rank === 1 ? 'You lead the table.' : `You are ${['', '', 'second', 'third', 'fourth', 'last'][me.rank]}.`}</h2>
                    <p className="text-slate mt-2">Net worth <span className="mono text-ivory">{fmtMoney(me.netWorth)}</span>{me.rank !== me.prevRank && <> · {me.rank < me.prevRank ? <span className="pos">up {me.prevRank - me.rank}</span> : <span className="neg">down {me.rank - me.prevRank}</span>} since last time</>}</p>
                    <div className="mt-6"><StandingsList rows={seq.standings} meId={PLAYER} /></div>
                  </div>
                  <div className="space-y-4">
                    {seq.sharkLines.map((l, k) => (
                      <motion.div key={k} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 + k * 0.5 }} className="flex gap-3 items-start">
                        <Portrait seed={l.who} size={46} accent={RIVAL_BY_ID[l.who]?.color} expr={k % 2 ? 'smug' : 'sad'} />
                        <div className="panel px-4 py-3"><div className="eyebrow !text-[9.5px]">{RIVAL_BY_ID[l.who]?.name.split(' ')[0]}</div><div className="serif italic text-[15px] mt-0.5">“{l.text}”</div></div>
                      </motion.div>
                    ))}
                    <button autoFocus className="btn btn-gold !px-10 !py-3.5 mt-4" onClick={() => act((s) => continueAfterReveal(s))}>Continue to {next} <ArrowRight size={16} /></button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}
