import { motion } from 'motion/react';
import { Area, AreaChart, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import { Counter } from './ui';
import { Logo, Portrait } from './art';
import { RIVAL_BY_ID } from '../../engine/data/investors';
import { STARTUP_BY_ID } from '../../engine/data/startups';
import { VOICES } from '../../engine/data/voices';
import { fmtMoney } from '../../engine/finance';
import type { Expr, RevealCard, Standing } from '../../engine/types';
import { Check, TrendingDown, TrendingUp, X } from 'lucide-react';
import { useGame } from '../../store/useGame';
import { useEffect } from 'react';
import { sfx } from '../audio';

const TONE = { good: '#36c98f', gold: '#c6a66b', bad: '#d0605a', neutral: '#8290a4' } as const;
const OUTCOME_LABEL: Record<RevealCard['outcome'], string> = { boom: 'SOARING', steady: 'GROWING', flat: 'FLAT', struggle: 'STRUGGLING', exit: 'EXIT', failed: 'COLLAPSED' };
const first = (id: string) => RIVAL_BY_ID[id]?.name.split(' ')[0] ?? id;

const fmtStat = (fmt: 'money' | 'x' | 'pct' | 'num') => (n: number) => (fmt === 'money' ? (n < 0.05 ? '₹0' : fmtMoney(n)) : fmt === 'x' ? `${n.toFixed(1)}×` : fmt === 'pct' ? `${(n * 100).toFixed(0)}%` : Math.round(n).toString());

/** One dramatic outcome: counters roll, a stamp lands, the founder speaks. */
export function CardView({ card, grand = false }: { card: RevealCard; grand?: boolean }) {
  const t = card.companyId ? STARTUP_BY_ID[card.companyId] : null;
  const col = TONE[card.tone];
  const founderExpr: Expr = card.outcome === 'boom' || (card.outcome === 'exit' && (card.moic ?? 0) >= 1.2) ? 'excited' : card.outcome === 'failed' || card.outcome === 'struggle' ? 'sad' : 'neutral';
  const reduce = useGame((s) => s.settings.reduceMotion);
  useEffect(() => {
    const id = setTimeout(() => { if (card.kind === 'exit' && (card.moic ?? 0) >= 1) sfx.cash(); else if (card.tone === 'gold' || card.tone === 'good') sfx.achievement(); else if (card.tone === 'bad' && card.kind !== 'missed') sfx.crash(); else if (card.kind === 'missed') sfx.fail(); }, reduce ? 0 : 1500);
    return () => clearTimeout(id);
  }, [card.id]);
  const series = card.series.map((x, k) => ({ y: k === 0 ? 'Pitch' : `Y${x.year}`, revenue: x.revenue }));
  const rival = card.rival && RIVAL_BY_ID[card.rival];
  const voice = t ? VOICES[t.personality] : null;
  void voice;
  return (
    <div className="grid md:grid-cols-[1.1fr_1fr] gap-6 items-stretch">
      <div className="flex flex-col justify-center">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-4">
          {t ? <Logo name={t.name} seed={t.id} size={56} industry={t.industry} /> : rival ? <Portrait seed={rival.id} size={56} accent={rival.color} /> : null}
          <div>
            <div className="serif text-[clamp(1.5rem,3.2vw,2.5rem)] leading-tight">{card.title}</div>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7 }} className="text-slate text-lg mt-1">{card.line}</motion.div>
          </div>
        </motion.div>
        <div className="grid grid-cols-3 gap-5 mt-8">
          {card.stats.filter((s) => !(s.from === 0 && s.to === 0)).map((s, i) => (
            <div key={s.label}>
              <div className="eyebrow">{s.label}</div>
              <div className="mt-1.5 flex flex-col"><span className="mono text-[11px] dim line-through decoration-white/20">{s.fmt === 'x' ? '1.0×' : fmtStat(s.fmt)(s.from)}</span>
                <Counter from={s.from} to={s.to} fmt={fmtStat(s.fmt)} ms={1500} delay={900 + i * 350} tick={i === 2} className={`text-[clamp(1.3rem,2.4vw,2rem)] ${s.fmt === 'x' ? (s.to >= 1 ? 'pos' : 'neg') : ''}`} /></div>
            </div>
          ))}
        </div>
        {card.quote && t && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2.2 }} className="mt-8 flex gap-4 items-start">
            <Portrait seed={t.founder.name} gender={t.founder.gender} size={56} expr={founderExpr} />
            <div><div className="eyebrow">{t.founder.name}</div><div className="serif italic text-[17px] mt-0.5">“{card.quote}”</div></div>
          </motion.div>
        )}
        {card.kind === 'dodged' && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.8 }} className="mt-8 flex items-center gap-2 pos"><Check size={18} /> You passed on this one. Good call.</motion.div>}
        {card.kind === 'missed' && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.8 }} className="mt-8 text-[14px] text-slate"><span className="neg">You passed.</span> {rival ? `${first(rival.id)} did not.` : 'Nobody else saw it either.'}</motion.div>}
      </div>
      <div className="panel p-5 flex flex-col relative overflow-hidden" style={{ boxShadow: `inset 0 0 0 1px ${col}55, 0 0 60px -20px ${col}66` }}>
        <div className="flex items-center justify-between">
          <span className="eyebrow">{grand ? 'Ten-year path' : 'Revenue path'}</span>
          <motion.span initial={{ scale: 2, opacity: 0, rotate: -6 }} animate={{ scale: 1, opacity: 1, rotate: -2 }} transition={{ delay: 1.5, type: 'spring', stiffness: 200, damping: 14 }} className="px-3 py-0.5 text-[11px] tracking-[.3em] font-semibold" style={{ border: `1.5px solid ${col}`, color: col }}>
            {card.kind === 'missed' ? 'MISSED' : card.kind === 'dodged' ? 'DODGED' : card.kind === 'rival' ? 'RIVAL' : OUTCOME_LABEL[card.outcome]}
          </motion.span>
        </div>
        <div className="flex-1 min-h-[190px] mt-3">
          {series.length > 1 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ left: 0, right: 4, top: 8, bottom: 0 }}>
                <defs><linearGradient id={`rv${card.id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={col} stopOpacity={0.45} /><stop offset="1" stopColor={col} stopOpacity={0} /></linearGradient></defs>
                <XAxis dataKey="y" stroke="#4b586b" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} /><YAxis hide domain={[0, 'auto']} />
                <Area type="monotone" dataKey="revenue" stroke={col} strokeWidth={2.5} fill={`url(#rv${card.id})`} isAnimationActive={!reduce} animationDuration={1800} />
              </AreaChart>
            </ResponsiveContainer>
          ) : <div className="h-full flex items-center justify-center dim text-sm">Not enough history to chart.</div>}
        </div>
        <div className="mt-2 flex items-center gap-2 text-[12px]" style={{ color: col }}>{(card.moic ?? 1) >= 1 ? <TrendingUp size={15} /> : <TrendingDown size={15} />}{card.moic !== undefined ? `${card.moic.toFixed(2)}× on ${fmtMoney(card.invested ?? 0)}` : ''}</div>
        {card.outcome === 'failed' && card.kind !== 'dodged' && <X className="absolute -right-3 -bottom-3 opacity-[.06]" size={150} />}
      </div>
    </div>
  );
}

export function StandingsList({ rows, meId, animate = true, scores }: { rows: Standing[]; meId: string; animate?: boolean; scores?: Record<string, number> }) {
  const g = useGame((s) => s.game!);
  const avatar = g.player.avatar;
  return (
    <div className="space-y-1.5">
      {rows.map((r, i) => {
        const me = r.id === meId;
        const rv = RIVAL_BY_ID[r.id];
        const move = r.prevRank - r.rank;
        return (
          <motion.div key={r.id} layout initial={animate ? { opacity: 0, x: -20 } : false} animate={{ opacity: 1, x: 0 }} transition={{ delay: animate ? 0.1 * i : 0 }} className={`flex items-center gap-3 px-3 py-2 ${me ? 'bg-gold/12' : 'bg-white/[.04]'}`} style={me ? { boxShadow: 'inset 0 0 0 1px #c6a66b66' } : undefined}>
            <span className="mono text-lg w-6 text-center">{r.rank}</span>
            {rv ? <Portrait seed={r.id} size={34} accent={rv.color} /> : <Portrait seed={`avatar-${avatar}`} size={34} />}
            <span className="flex-1 truncate">{me ? g.player.name : rv?.name}</span>
            {move !== 0 && <span className={`text-[11px] mono ${move > 0 ? 'pos' : 'neg'}`}>{move > 0 ? `▲${move}` : `▼${-move}`}</span>}
            <span className={`mono text-[12px] ${r.delta >= 0 ? 'pos' : 'neg'}`}>{r.delta >= 0 ? '+' : ''}{fmtMoney(r.delta)}</span>
            <span className="mono w-24 text-right">{fmtMoney(r.netWorth)}</span>
            {scores && <span className="mono w-12 text-right gold">{scores[r.id]?.toFixed(1)}</span>}
          </motion.div>
        );
      })}
    </div>
  );
}
