import type { GameState, Position } from './types';
import { investorStats, PLAYER, netWorth } from './ledger';
import { clamp } from './finance';
import { ACHIEVEMENTS } from './data/investors';
import { STARTUP_BY_ID } from './data/startups';
import { INDUSTRIES } from './data/industries';

const START = 1000;
const lastRevenue = (s: GameState, id: string) => {
  const h = s.companies[id].hist;
  return h[h.length - 1]?.revenue ?? 1;
};
const entryRevenue = (s: GameState, id: string) => {
  const c = s.companies[id];
  return c.hist.find((h) => h.year === c.year0)?.revenue ?? c.hist[0]?.revenue ?? 1;
};

export interface ScoreParts { perf: number; eff: number; exits: number; rep: number; impact: number }
export interface FinalScore { id: string; name: string; parts: ScoreParts; total: number; netWorth: number; moic: number }

/** Final score, all components normalised to 0..1 on an absolute scale (not relative to rivals). */
export function scoreInvestor(s: GameState, id: string): FinalScore {
  const inv = s.investors[id];
  const st = investorStats(s, id);
  const perf = clamp((Math.log2(Math.max(st.netWorth, 1) / START) + 1) / 5, 0, 1);
  const utilisation = s.snapshots.length ? s.snapshots.reduce((a, sn) => a + Math.min(1, (sn.rows[id]?.atWork ?? 0) / START), 0) / Math.max(1, s.snapshots.length) : 0;
  const eff = st.invested > 0 ? clamp((st.moic - 0.8) / 2.2, 0, 1) * clamp(utilisation / 0.5, 0, 1) : 0;
  let pts = 0;
  let wSurv = 0, wTot = 0, growthSum = 0, growthW = 0, n = 0;
  for (const p of Object.values(inv.positions) as Position[]) {
    n++;
    const c = s.companies[p.companyId];
    if (p.closed && c.status !== 'bankrupt' && p.proceedsTotal >= p.investedTotal) pts += Math.min(p.proceedsTotal / Math.max(p.investedTotal, 1), 5);
    wTot += p.investedTotal;
    if (c.status !== 'bankrupt') wSurv += p.investedTotal;
    const mult = lastRevenue(s, p.companyId) / Math.max(entryRevenue(s, p.companyId), 1);
    growthSum += clamp(Math.log2(Math.max(mult, 0.1)) / 2, 0, 1) * p.investedTotal;
    growthW += p.investedTotal;
  }
  const exits = clamp(pts / 8, 0, 1);
  const supportTerm = id === PLAYER ? clamp(s.stats.supports / Math.max(1, n * 2), 0, 1) : 0.3;
  const impact = n === 0 ? 0 : 0.45 * (wSurv / Math.max(wTot, 1)) + 0.35 * (growthSum / Math.max(growthW, 1)) + 0.2 * supportTerm;
  const rep = inv.reputation / 100;
  const parts = { perf, eff, exits, rep, impact };
  const total = 100 * (0.4 * perf + 0.2 * eff + 0.15 * exits + 0.15 * rep + 0.1 * impact);
  return { id, name: inv.name, parts, total, netWorth: st.netWorth, moic: st.moic };
}
export const finalRanking = (s: GameState) => Object.keys(s.investors).map((id) => scoreInvestor(s, id)).sort((a, b) => b.total - a.total);

export function leaderboard(s: GameState) {
  return Object.keys(s.investors)
    .map((id) => ({ id, name: s.investors[id].name, reputation: s.investors[id].reputation, ...investorStats(s, id), deals: s.investors[id].deals }))
    .sort((a, b) => b.netWorth - a.netWorth);
}

export function checkAchievements(s: GameState, final = false): string[] {
  const have = new Set(s.achievements);
  const add: string[] = [];
  const ok = (id: string, cond: boolean) => { if (cond && !have.has(id)) { have.add(id); add.push(id); } };
  const p = s.investors[PLAYER];
  const positions = Object.values(p.positions).filter((x) => x.investedTotal > 0);
  const worth = (x: Position) => { const c = s.companies[x.companyId]; return x.proceedsTotal + (c.status === 'active' && !x.closed ? (c.cap[PLAYER] ?? 0) * c.valuation : 0); };
  ok('first_deal', s.stats.wonByPlayer >= 1);
  ok('deal_stealer', s.stats.stolen >= 1);
  ok('negotiator', s.stats.negotiationLog.filter((n) => n.won && n.ratio <= 0.85 && n.ratio > 0).length >= 2);
  ok('hidden_gem', positions.some((x) => (s.season.pass[x.companyId]?.length ?? 0) >= 4 && worth(x) >= 2 * x.investedTotal));
  ok('dodged', Object.values(s.companies).some((c) => !p.positions[c.id] && c.status === 'bankrupt' && s.schedule.indexOf(c.id) < s.pitchNo));
  ok('ten_bagger', positions.some((x) => worth(x) >= 10 * x.investedTotal));
  ok('founder_fav', p.reputation >= 70);
  ok('comeback', Object.values(s.companies).some((c) => c.positionNote === 'rescued' && c.status === 'active' && c.fin.profit > 0 && (c.cap[PLAYER] ?? 0) > 0));
  ok('last_laugh', Object.values(s.companies).some((c) => {
    if (!s.stats.negotiationLog.some((n) => n.startupId === c.id && !n.won && n.ratio > 0)) return false;
    return Object.keys(s.investors).some((id) => {
      const pos = s.investors[id].positions[c.id];
      if (id === PLAYER || !pos || pos.investedTotal <= 0) return false;
      const w = pos.proceedsTotal + (c.status === 'active' && !pos.closed ? (c.cap[id] ?? 0) * c.valuation : 0);
      return c.status === 'bankrupt' || w < pos.investedTotal * 0.5;
    });
  }));
  if (final) ok('shark_season', finalRanking(s)[0]?.id === PLAYER);
  s.achievements.push(...add);
  return add;
}

export interface Summary {
  ranking: FinalScore[]; wealth: number; dealsWon: number; failed: number; stars: number; bestRival: { id: string; netWorth: number } | null; best?: { id: string; multiple: number; gain: number }; worst?: { id: string; multiple: number; gain: number };
  missed: { id: string; multiple: number; lostToRival: boolean; finalValue: number; status: string }[]; topCompany?: { id: string; value: number }; persona: Persona;
  negotiation: { deals: number; avgRatio: number; fair: number; harsh: number; avgRounds: number; lost: number; walked: number }; lessons: string[];
}
export function companyOutcomeValue(s: GameState, id: string): number {
  const c = s.companies[id];
  return c.status === 'active' ? c.valuation : c.exit?.equityValue ?? 0;
}

export interface Persona { title: string; blurb: string }
export function investorPersona(s: GameState, avgRatio: number, atWork: number): Persona {
  const n = Math.max(1, s.schedule.length), deals = s.stats.wonByPlayer, k = s.stats;
  const cands: { score: number; p: Persona }[] = [
    { score: deals / n >= 0.7 ? deals / n + 0.2 : 0, p: { title: 'The Deal Addict', blurb: 'You could not resist a handshake. You backed nearly every founder who walked in, and let the portfolio sort itself out.' } },
    { score: deals <= n * 0.3 ? 1 - deals / n : 0, p: { title: 'The Conservative', blurb: 'You said no far more than yes. Your capital was safe, and mostly idle. Safety has a price too.' } },
    { score: k.lowballs >= 3 || (deals >= 3 && avgRatio < 0.82) ? 0.55 + 0.07 * k.lowballs : 0, p: { title: 'The Negotiator', blurb: 'Every ask was an opening bid. You made founders fight for every percent, and sometimes they paid for the privilege.' } },
    { score: k.contrarian >= 2 ? 0.58 + 0.1 * k.contrarian : 0, p: { title: 'The Contrarian', blurb: 'You backed founders all four sharks ignored. When the room says no, you lean in.' } },
    { score: k.emerging >= 3 ? 0.5 + 0.08 * k.emerging : 0, p: { title: 'The Visionary', blurb: 'You put your money where the future was: robotics, AI, climate, EVs. You buy the story before it has numbers.' } },
    { score: k.stolen >= 2 ? 0.5 + 0.1 * k.stolen : 0, p: { title: 'The Opportunist', blurb: 'You waited for sharks to show their hand, then outbid them. You win deals that other people have already made.' } },
    { score: k.questions / n >= 2 && deals >= 3 ? 0.6 + 0.03 * k.reports : 0.25, p: { title: 'The Calculated Risk Taker', blurb: 'You asked, you checked, you priced. You took risks, but never blind ones.' } },
  ];
  void atWork;
  cands.sort((a, b) => b.score - a.score);
  return cands[0].p;
}

export function summarise(s: GameState): Summary {
  const ranking = finalRanking(s);
  const p = s.investors[PLAYER];
  const st = investorStats(s, PLAYER);
  const rows = Object.values(p.positions).filter((x) => x.investedTotal > 0).map((x) => {
    const c = s.companies[x.companyId];
    const value = x.proceedsTotal + (c.status === 'active' ? (c.cap[PLAYER] ?? 0) * c.valuation : 0);
    return { id: x.companyId, multiple: value / x.investedTotal, gain: value - x.investedTotal };
  }).sort((a, b) => b.multiple - a.multiple);
  const missed = Object.values(s.companies).filter((c) => !p.positions[c.id]).map((c) => {
    const entry = c.ask.amount / c.ask.equity;
    const v = companyOutcomeValue(s, c.id);
    const lost = s.stats.negotiationLog.some((n) => n.startupId === c.id && !n.won && n.ratio > 0);
    return { id: c.id, multiple: v / entry, lostToRival: lost, finalValue: v, status: c.status };
  }).sort((a, b) => b.multiple - a.multiple);
  const top = Object.values(s.companies).map((c) => ({ id: c.id, value: companyOutcomeValue(s, c.id) })).sort((a, b) => b.value - a.value)[0];
  const won = s.stats.negotiationLog.filter((n) => n.won);
  const avgRatio = won.length ? won.reduce((a, n) => a + n.ratio, 0) / won.length : 0;
  const avgRounds = won.length ? won.reduce((a, n) => a + n.rounds, 0) / won.length : 0;
  const deals = won.length;
  const exitsN = st.exits;
  const persona = investorPersona(s, avgRatio, st.atWork);
  const lessons: string[] = [];
  const fraudPos = rows.find((r) => STARTUP_BY_ID[r.id].destiny === 'fraud');
  if (fraudPos) lessons.push(`${STARTUP_BY_ID[fraudPos.id].name} looked brilliant on the surface, but its founder's evasive answers were the warning. Diligence is cheaper than a write-off.`);
  const rocketMissed = missed.find((m) => STARTUP_BY_ID[m.id].destiny === 'rocket' && m.multiple > 2);
  if (rocketMissed) lessons.push(`You passed on ${STARTUP_BY_ID[rocketMissed.id].name} (${rocketMissed.multiple.toFixed(1)}×). Unglamorous numbers can hide an exceptional moat — look at defensibility, not just revenue.`);
  if (rows.length && rows[rows.length - 1].multiple < 0.5) lessons.push(`Your worst bet, ${STARTUP_BY_ID[rows[rows.length - 1].id].name}, lost most of its value. Pay closer attention to runway, debt and customer concentration before you price a deal.`);
  if (avgRatio > 0.95 && deals > 2) lessons.push('You usually paid close to the founder\'s ask. Every 10% off the valuation is a 10% bump to your return.');
  if (s.stats.harshDeals > 1) lessons.push('Some of your negotiations were punishing. Reputation compounds, too — founders talk.');
  if (st.atWork < 300 && deals < 5) lessons.push('Idle cash is a drag on returns. Consider deploying capital more steadily across the ten years.');
  const bestInd = (() => { const m: Record<string, number> = {}; for (const r of rows) { const i = STARTUP_BY_ID[r.id].industry; m[i] = (m[i] ?? 0) + r.gain; } const e = Object.entries(m).sort((a, b) => b[1] - a[1])[0]; return e ? INDUSTRIES[e[0] as keyof typeof INDUSTRIES].label : null; })();
  if (bestInd) lessons.push(`Your biggest profit pool was ${bestInd}. Concentrating where you have an edge pays.`);
  if (lessons.length < 3) lessons.push('Markets move in cycles: the best deals are made when others are afraid. Read THE MARKET BRIEF before you set your price.');
  return {
    ranking, wealth: st.netWorth - START, dealsWon: deals, failed: rows.filter((r) => s.companies[r.id].status === 'bankrupt').length, stars: rows.filter((r) => r.multiple >= 3).length,
    bestRival: Object.keys(s.investors).filter((i) => i !== PLAYER).map((i) => ({ id: i, netWorth: investorStats(s, i).netWorth })).sort((a, b) => b.netWorth - a.netWorth)[0] ?? null, best: rows[0], worst: rows[rows.length - 1], missed: missed.slice(0, 5), topCompany: top, persona,
    negotiation: { deals, avgRatio, fair: s.stats.fairDeals, harsh: s.stats.harshDeals, avgRounds, lost: s.stats.lostToRival, walked: s.stats.walkAways }, lessons: lessons.slice(0, 5),
  };
}
export { netWorth };
export const ACH = ACHIEVEMENTS;
