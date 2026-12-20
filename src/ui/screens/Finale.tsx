import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useGame } from '../../store/useGame';
import { CardView } from '../components/reveal';
import { Counter } from '../components/ui';
import { Logo, Portrait } from '../components/art';
import { summarise } from '../../engine/scoring';
import { ACHIEVEMENTS, RIVAL_BY_ID } from '../../engine/data/investors';
import { STARTUP_BY_ID } from '../../engine/data/startups';
import { PLAYER } from '../../engine/ledger';
import { fmtMoney } from '../../engine/finance';
import { ArrowRight, ChevronsRight, RotateCcw, Trophy } from 'lucide-react';
import { sfx } from '../audio';

const ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth'];

/** The ending: outcomes one by one, the superlatives, then the leaderboard from fifth place to first. */
export function Finale() {
  const { game: g, newGame, quit, settings } = useGame();
  const sum = useMemo(() => (g ? summarise(g) : null), [g]);
  const cards = g?.reveal?.cards ?? [];
  const n = cards.length;
  const [i, setI] = useState(-1); // -1 title, 0..n-1 cards, n stats, n+1 ranks, n+2 profile
  const [ranksShown, setRanksShown] = useState(0);
  useEffect(() => {
    if (i !== n + 1) return;
    setRanksShown(settings.reduceMotion ? 5 : 0);
    if (settings.reduceMotion) return;
    let k = 0;
    const id = setInterval(() => { k++; setRanksShown(k); sfx.rank(); if (k >= 5) { clearInterval(id); setTimeout(() => sfx.finish(), 300); } }, 1500);
    return () => clearInterval(id);
  }, [i, n]);
  if (!g || !sum) return null;
  const me = sum.ranking.findIndex((r) => r.id === PLAYER) + 1;
  const won = me === 1;
  const go = () => { sfx.whoosh(); setI((x) => x + 1); };
  const earned = g.achievements.map((id) => ACHIEVEMENTS.find((a) => a.id === id)!).filter(Boolean);
  const demo = g.mode === 'demo';
  const startOver = () => newGame(demo ? { name: g.player.name, avatar: g.player.avatar, mode: 'season' } : { name: g.player.name, avatar: g.player.avatar, archetype: g.archetype, difficulty: g.difficulty, mode: g.mode });
  const step = i < 0 ? 'title' : i < n ? 'card' : i === n ? 'stats' : i === n + 1 ? 'ranks' : 'profile';
  const nw = sum.ranking.find((r) => r.id === PLAYER)!.netWorth;
  const nameOf = (id: string) => (id === PLAYER ? g.player.name : RIVAL_BY_ID[id].name);
  const best = sum.best && STARTUP_BY_ID[sum.best.id];
  const worst = sum.worst && sum.worst.id !== sum.best?.id ? STARTUP_BY_ID[sum.worst.id] : null;
  // only a company that ended up worth more than its ask counts as a miss; passing on a loser was right
  const missed = sum.missed[0] && sum.missed[0].multiple >= 1.2 ? sum.missed[0] : undefined;
  const missedT = missed && STARTUP_BY_ID[missed.id];
  const top = sum.topCompany && STARTUP_BY_ID[sum.topCompany.id];
  const rival = sum.bestRival;

  return (
    <div className="relative min-h-screen grain flex flex-col">
      <div className="absolute inset-0 spot opacity-80 pointer-events-none" />
      <div className="absolute inset-0 vignette pointer-events-none" />
      <div className="relative max-w-[1180px] w-full mx-auto px-5 py-8 flex-1 flex flex-col">
        <div className="flex items-center justify-between"><div className="eyebrow gold">The Grand Reveal</div>{step !== 'profile' && step !== 'ranks' && step !== 'stats' && <button className="btn btn-ghost btn-sm" onClick={() => setI(n)}>Skip to results <ChevronsRight size={14} /></button>}</div>
        <div className="flex-1 flex items-center">
          <div className="w-full">
            <AnimatePresence mode="wait">
              {step === 'title' && (
                <motion.div key="t" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-center max-w-[760px] mx-auto">
                  <div className="eyebrow">Year {g.reveal?.yearFrom ?? 5} → Year 10</div>
                  <h1 className="serif text-[clamp(2.6rem,7vw,5.4rem)] leading-none mt-4">Ten years later.</h1>
                  <p className="text-slate text-xl mt-5">Every company has played out. Here is what your decisions became.</p>
                  <button autoFocus className="btn btn-gold mt-10 !px-12 !py-3.5" onClick={go}>Reveal <ArrowRight size={16} /></button>
                </motion.div>
              )}
              {step === 'card' && (
                <motion.div key={`c${i}`} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.4 }}>
                  <CardView card={cards[i]} grand />
                  <div className="flex items-center justify-between mt-8"><div className="flex gap-1.5">{cards.map((_, k) => <span key={k} className={`w-5 h-[3px] ${k <= i ? 'bg-gold' : 'bg-white/15'}`} />)}</div><button autoFocus className="btn btn-gold !px-10" onClick={go}>{i + 1 < n ? 'Next' : 'The numbers'} <ArrowRight size={15} /></button></div>
                </motion.div>
              )}
              {step === 'stats' && (
                <motion.div key="s" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <div className="text-center">
                    <div className="eyebrow">From ₹10 crore to</div>
                    <Counter to={nw} from={1000} ms={2200} tick fmt={(x) => fmtMoney(x)} className={`block text-[clamp(3rem,9vw,6.5rem)] leading-none mt-3 ${nw >= 1000 ? 'gold' : 'neg'}`} />
                    <div className="text-slate mt-3 text-lg">{nw >= 1000 ? 'You created' : 'You lost'} <span className={`mono ${nw >= 1000 ? 'pos' : 'neg'}`}>{fmtMoney(Math.abs(sum.wealth))}</span> of wealth.</div>
                  </div>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-9">
                    {[
                      { k: 'Best investment', v: best ? best.name : 'None', s: sum.best ? `${sum.best.multiple.toFixed(1)}× · +${fmtMoney(sum.best.gain)}` : 'You never invested', tone: 'pos', logo: best },
                      { k: 'Worst investment', v: worst ? worst.name : '—', s: sum.worst && worst ? `${sum.worst.multiple.toFixed(2)}× · ${fmtMoney(sum.worst.gain)}` : 'No losers', tone: 'neg', logo: worst },
                      { k: 'Biggest missed opportunity', v: missedT ? missedT.name : '—', s: missed ? `${missed.multiple.toFixed(1)}× on the ask · ${missed.lostToRival ? 'a shark took it' : 'you passed'}` : 'Nothing slipped by', tone: 'neg', logo: missedT },
                      { k: 'Most successful company', v: top ? top.name : '—', s: sum.topCompany ? `Worth ${fmtMoney(sum.topCompany.value)}` : '', tone: 'gold', logo: top },
                      { k: 'Most profitable rival', v: rival ? RIVAL_BY_ID[rival.id].name : '—', s: rival ? (rival.netWorth > 1000.5 ? `Net worth ${fmtMoney(rival.netWorth)}` : 'No rival made any money') : '', tone: 'gold', rival: rival?.id },
                      { k: 'Your record', v: `${sum.dealsWon} deals won`, s: `${sum.stars} ${sum.stars === 1 ? 'star' : 'stars'} (3×+) · ${sum.failed} collapsed · ${sum.negotiation.lost} lost to sharks`, tone: '' },
                    ].map((t, k) => (
                      <motion.div key={t.k} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.2 + k * 0.28 }} className="panel p-4 flex gap-3 items-center">
                        {t.logo ? <Logo name={t.logo.name} seed={t.logo.id} size={40} industry={t.logo.industry} /> : t.rival ? <Portrait seed={t.rival} size={40} accent={RIVAL_BY_ID[t.rival].color} /> : <Trophy size={26} className="gold" />}
                        <div className="min-w-0"><div className="eyebrow !text-[9.5px]">{t.k}</div><div className="text-[17px] truncate">{t.v}</div><div className={`mono text-[11.5px] ${t.tone === 'pos' ? 'pos' : t.tone === 'neg' ? 'neg' : 'text-slate'}`}>{t.s}</div></div>
                      </motion.div>
                    ))}
                  </div>
                  <div className="text-center mt-9"><button autoFocus className="btn btn-gold !px-12 !py-3.5" onClick={go}>The final ranking <ArrowRight size={16} /></button></div>
                </motion.div>
              )}
              {step === 'ranks' && (
                <motion.div key="r" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="max-w-[820px] mx-auto">
                  <div className="text-center mb-8"><div className="eyebrow gold">Final ranking</div><h2 className="serif text-4xl mt-2">{ranksShown >= 5 ? (won ? 'Shark of the Season.' : `${nameOf(sum.ranking[0].id)} wins. You finish ${ORD[me]}.`) : 'And in…'}</h2></div>
                  <div className="space-y-2.5">
                    {[4, 3, 2, 1, 0].map((idx, k) => {
                      const r = sum.ranking[idx];
                      const shown = ranksShown > k;
                      const rv = RIVAL_BY_ID[r.id];
                      const mine = r.id === PLAYER;
                      return (
                        <div key={r.id} className="h-[68px]">
                          {shown && (
                            <motion.div initial={{ opacity: 0, x: -50, scale: 0.97 }} animate={{ opacity: 1, x: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 150, damping: 16 }} className={`flex items-center gap-4 px-4 h-full ${idx === 0 ? 'bg-gold/18' : mine ? 'bg-white/[.09]' : 'bg-white/[.04]'}`} style={idx === 0 ? { boxShadow: 'inset 0 0 0 1px #c6a66b, 0 0 50px -12px #c6a66b88' } : mine ? { boxShadow: 'inset 0 0 0 1px #8290a488' } : undefined}>
                              <span className={`mono text-3xl w-9 ${idx === 0 ? 'gold' : ''}`}>{idx + 1}</span>
                              {rv ? <Portrait seed={r.id} size={46} accent={rv.color} expr={idx === 0 ? 'happy' : idx === 4 ? 'sad' : 'neutral'} /> : <Portrait seed={`avatar-${g.player.avatar}`} size={46} expr={won ? 'excited' : idx === 4 ? 'sad' : 'neutral'} />}
                              <div className="flex-1 min-w-0"><div className="text-[18px] truncate">{mine ? g.player.name : rv.name}{mine && <span className="chip chip-gold ml-2">you</span>}</div><div className="text-[11px] dim">{rv ? rv.title : 'Investor'}</div></div>
                              <div className="text-right"><div className="mono text-lg">{fmtMoney(r.netWorth)}</div><div className="mono text-[11px] dim">{r.moic > 0 ? `${r.moic.toFixed(2)}× MOIC` : 'no investments'}</div></div>
                              <div className="text-right w-16"><div className="mono text-xl gold">{r.total.toFixed(1)}</div><div className="eyebrow !text-[8.5px]">score</div></div>
                            </motion.div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <div className="text-[11px] dim text-center mt-4">Score: performance 40% · capital efficiency 20% · exits 15% · reputation 15% · impact on companies 10%</div>
                  <div className="text-center mt-6 h-12">{ranksShown >= 5 && <motion.button initial={{ opacity: 0 }} animate={{ opacity: 1 }} autoFocus className="btn btn-gold !px-12 !py-3.5" onClick={go}>Your investor profile <ArrowRight size={16} /></motion.button>}</div>
                </motion.div>
              )}
              {step === 'profile' && (
                <motion.div key="p" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="grid lg:grid-cols-[1.1fr_1fr] gap-10 items-start">
                  <div>
                    <div className="eyebrow gold">Your investor profile</div>
                    <h2 className="serif text-[clamp(2.4rem,5vw,4rem)] leading-tight mt-2">{sum.persona.title}</h2>
                    <p className="text-slate text-lg mt-3 leading-relaxed max-w-[52ch]">{sum.persona.blurb}</p>
                    <div className="mt-6 grid grid-cols-3 gap-5 max-w-[520px]">
                      <div><div className="eyebrow !text-[9.5px]">Avg price paid</div><div className="mono text-xl">{sum.negotiation.deals ? `${(sum.negotiation.avgRatio * 100).toFixed(0)}%` : '—'}<span className="text-[11px] dim"> of ask</span></div></div>
                      <div><div className="eyebrow !text-[9.5px]">Rounds per deal</div><div className="mono text-xl">{sum.negotiation.deals ? sum.negotiation.avgRounds.toFixed(1) : '—'}</div></div>
                      <div><div className="eyebrow !text-[9.5px]">Reputation</div><div className="mono text-xl">{Math.round(g.investors[PLAYER].reputation)}</div></div>
                    </div>
                    {earned.length > 0 && <div className="mt-7"><div className="eyebrow mb-2">Achievements</div><div className="flex flex-wrap gap-2">{earned.map((a) => <span key={a.id} title={a.desc} className="chip chip-gold !text-[11px]">★ {a.name}</span>)}</div></div>}
                    {demo && (
                      <div className="mt-7 panel p-4 text-[13px] text-slate">
                        <div className="eyebrow gold mb-2">What the demo showed</div>
                        <ul className="space-y-1 list-disc pl-5">
                          <li>Pitch and valuation: every ask is money for equity, and the price implies a valuation.</li>
                          <li>Due diligence: a few questions, real hidden facts, spin you have to see through.</li>
                          <li>Rival sharks with their own tastes and limited cash, bidding against you.</li>
                          <li>Negotiation: founders weigh price, reputation, perks and rival offers.</li>
                          <li>Walking away, and learning later whether you were right.</li>
                          <li>Time jumps driven by a seeded financial engine, with crisis decisions on the way.</li>
                          <li>A final score built from net worth, capital efficiency, exits, reputation and impact.</li>
                        </ul>
                      </div>
                    )}
                    <div className="mt-8 flex flex-wrap gap-3">
                      <button autoFocus className="btn btn-gold !text-base !px-12 !py-4 tracking-[.14em] pulse-ring" onClick={() => { sfx.click(); startOver(); }}><RotateCcw size={17} /> {demo ? 'PLAY THE FULL GAME' : 'PLAY AGAIN'}</button>
                      <button className="btn" onClick={() => { sfx.click(); newGame(demo ? { name: g.player.name, avatar: g.player.avatar, mode: 'demo' } : { name: g.player.name, avatar: g.player.avatar, archetype: g.archetype, difficulty: g.difficulty, mode: g.mode, seed: g.seed }); }}>{demo ? 'Replay the demo' : 'Replay this seed'}</button>
                      <button className="btn btn-ghost" onClick={quit}>Title screen</button>
                    </div>
                  </div>
                  <div className="panel p-5">
                    <div className="eyebrow mb-3">What the season taught</div>
                    <ul className="space-y-3 text-[14px] leading-relaxed">{sum.lessons.map((l, k) => <li key={k} className="flex gap-3"><span className="gold">▪</span><span>{l}</span></li>)}</ul>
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
