import type { AdvanceState, Company, GameState, RevealCard, RevealSeq, Standing } from './types';
import { derive } from './rng';
import { PLAYER, investorStats, netWorth } from './ledger';
import { RIVALS, RIVAL_BY_ID } from './data/investors';
import { VOICES } from './data/voices';
import { tpl } from './company';
import { fmtMoney } from './finance';
import { leadLine, regretLine, toldYouLine, trailLine } from './rivals';

const outcomeValue = (c: Company) => (c.status === 'active' ? c.valuation : c.exit?.equityValue ?? 0);

/** What an investor owns of a company, in rupees: live stake plus cash already received. */
export function positionWorth(s: GameState, invId: string, companyId: string): { invested: number; worth: number } {
  const p = s.investors[invId]?.positions[companyId];
  const c = s.companies[companyId];
  if (!p || !c) return { invested: 0, worth: 0 };
  const live = c.status === 'active' && !p.closed ? (c.cap[invId] ?? 0) * c.valuation : 0;
  return { invested: p.investedTotal, worth: p.proceedsTotal + live };
}

/** What the player's stake would be worth had they invested at the founder's ask: dilution is replayed from the real follow-on rounds. */
export function ghostWorth(s: GameState, c: Company): { invested: number; worth: number } {
  let pct = c.ask.equity;
  for (const d of s.deals) if (d.startupId === c.id && d.kind === 'followon') pct *= d.pre / d.post;
  return { invested: c.ask.amount, worth: c.status === 'bankrupt' ? 0 : pct * outcomeValue(c) };
}

export function snapshotBefore(s: GameState): AdvanceState['before'] {
  const rev: Record<string, number> = {}, val: Record<string, number> = {}, nw: Record<string, number> = {}, rank: Record<string, number> = {};
  const held: string[] = [];
  for (const [id, c] of Object.entries(s.companies)) rev[id] = c.fin.revenue;
  for (const p of Object.values(s.investors[PLAYER].positions)) { held.push(p.companyId); val[p.companyId] = positionWorth(s, PLAYER, p.companyId).worth; }
  const ids = Object.keys(s.investors);
  for (const id of ids) nw[id] = netWorth(s, id);
  ids.slice().sort((a, b) => nw[b] - nw[a] || a.localeCompare(b)).forEach((id, i) => { rank[id] = i + 1; });
  return { rev, val, nw, rank, held };
}

export function standings(s: GameState, before?: AdvanceState['before']): Standing[] {
  const ids = Object.keys(s.investors);
  const nw: Record<string, number> = {};
  for (const id of ids) nw[id] = netWorth(s, id);
  const order = ids.slice().sort((a, b) => nw[b] - nw[a] || a.localeCompare(b));
  return order.map((id, i) => ({ id, netWorth: nw[id], delta: nw[id] - (before?.nw[id] ?? 1000), rank: i + 1, prevRank: before?.rank[id] ?? i + 1 }));
}

const classify = (c: Company, moic: number): RevealCard['outcome'] => (c.status === 'bankrupt' ? 'failed' : c.status !== 'active' ? 'exit' : moic >= 2.5 ? 'boom' : moic >= 1.2 ? 'steady' : moic >= 0.85 ? 'flat' : 'struggle');
const series = (c: Company) => c.hist.filter((h) => h.year >= c.year0).map((h) => ({ year: h.year, revenue: h.revenue, value: h.valuation }));
const TIME = ['', 'One year later…', 'Two years later…', 'Three years later…', 'Four years later…', 'Five years later…', 'Six years later…', 'Years later…'];

function heldCards(s: GameState, adv: AdvanceState, years: number, grand: boolean): RevealCard[] {
  const out: (RevealCard & { drama: number })[] = [];
  for (const id of adv.before.held) {
    const c = s.companies[id];
    const t = tpl(id);
    const w = positionWorth(s, PLAYER, id);
    if (w.invested <= 0) continue;
    const moic = w.worth / w.invested;
    const outcome = classify(c, moic);
    const v = VOICES[t.personality].rev;
    const rng = derive(s.seed, 'quote', id, s.year);
    const quote = rng.pick(outcome === 'boom' || (outcome === 'exit' && moic >= 1.2) ? v.win : outcome === 'failed' || outcome === 'struggle' || moic < 0.9 ? v.lose : v.mid);
    const rev1 = c.fin.revenue;
    const tone: RevealCard['tone'] = outcome === 'failed' ? 'bad' : moic >= 2 ? 'gold' : moic >= 1.1 ? 'good' : moic < 0.85 ? 'bad' : 'neutral';
    const line = outcome === 'failed' ? (c.exit?.year ? `The doors closed in Year ${c.exit.year}.` : 'It did not survive.')
      : outcome === 'exit' ? `${c.status === 'listed' ? 'Went public' : 'Acquired'} in Year ${c.exit?.year}.` : TIME[Math.min(years, 7)];
    out.push({
      id: `held:${id}:${s.year}`, kind: outcome === 'failed' ? 'collapse' : outcome === 'exit' ? 'exit' : 'held', companyId: id, title: grand ? t.name : `Remember ${t.name}?`, line, quote, outcome,
      stats: [
        { label: 'Revenue', from: adv.before.rev[id] ?? rev1, to: rev1, fmt: 'money' },
        { label: 'Your investment', from: w.invested, to: w.worth, fmt: 'money' },
        { label: 'Return', from: 1, to: moic, fmt: 'x' },
      ],
      invested: w.invested, before: adv.before.val[id], after: w.worth, moic, series: series(c), tone, drama: Math.abs(Math.log(Math.max(moic, 0.05))) + (outcome === 'failed' || outcome === 'exit' ? 1.2 : 0),
    });
  }
  out.sort((a, b) => b.drama - a.drama);
  return out.map(({ drama, ...rest }) => { void drama; return rest; });
}

function missedCards(s: GameState, years: number, cap: number, grand: boolean): { cards: RevealCard[]; lines: { who: string; text: string }[] } {
  const me = s.investors[PLAYER];
  const cands: { c: Company; kind: 'missed' | 'dodged'; rival?: string; mult: number; invested: number; worth: number; rivalMoic?: number }[] = [];
  for (const c of Object.values(s.companies)) {
    if (me.positions[c.id] || s.season.shown.includes(c.id) || !s.schedule.slice(0, s.pitchNo + 1).includes(c.id)) continue;
    if (s.room?.startupId === c.id) continue;
    if (!s.passed.includes(c.id)) continue;
    // did a rival fund it?
    let best: { id: string; invested: number; worth: number } | null = null;
    for (const r of RIVALS) { const w = positionWorth(s, r.id, c.id); if (w.invested > 0 && (!best || w.invested > best.invested)) best = { id: r.id, ...w }; }
    if (best) {
      const mult = best.worth / best.invested;
      if (mult >= 2.2) cands.push({ c, kind: 'missed', rival: best.id, mult, invested: best.invested, worth: best.worth, rivalMoic: mult });
      else if (mult <= 0.35) cands.push({ c, kind: 'dodged', rival: best.id, mult, invested: best.invested, worth: best.worth });
    } else {
      const g = ghostWorth(s, c);
      const mult = g.worth / g.invested;
      if (mult >= 2.2) cands.push({ c, kind: 'missed', mult, invested: g.invested, worth: g.worth });
      else if (mult <= 0.35 && (c.status === 'bankrupt' || c.valuation < c.entryPost * 0.5)) cands.push({ c, kind: 'dodged', mult, invested: g.invested, worth: g.worth });
    }
  }
  const missed = cands.filter((x) => x.kind === 'missed').sort((a, b) => b.mult - a.mult);
  const dodged = cands.filter((x) => x.kind === 'dodged').sort((a, b) => a.mult - b.mult);
  const picks = [...missed.slice(0, Math.max(1, cap - 1)), ...dodged.slice(0, 1)].slice(0, cap);
  const cards: RevealCard[] = [];
  const lines: { who: string; text: string }[] = [];
  for (const p of picks) {
    const t = tpl(p.c.id);
    const rng = derive(s.seed, 'missed', p.c.id, s.year);
    const rname = p.rival ? RIVAL_BY_ID[p.rival].name.split(' ')[0] : null;
    const lostTo = p.rival && s.stats.negotiationLog.some((n) => n.startupId === p.c.id && !n.won && n.ratio > 0);
    const ghost = ghostWorth(s, p.c);
    if (p.kind === 'missed') {
      cards.push({
        id: `missed:${p.c.id}`, kind: 'missed', companyId: p.c.id, rival: p.rival, title: lostTo ? `Remember ${t.name}? ${rname} got it.` : `Remember the founder you turned down? ${t.founder.name} of ${t.name}.`,
        line: rname ? `${rname} invested ${fmtMoney(p.invested)}. That stake is now worth ${fmtMoney(p.worth)}.` : `At the ask, ${fmtMoney(p.invested)} would now be worth ${fmtMoney(p.worth)}.`,
        quote: VOICES[t.personality].lostOut[0], outcome: 'boom',
        stats: [
          { label: rname ? `${rname}'s stake` : 'If you had invested', from: p.invested, to: p.worth, fmt: 'money' },
          { label: 'Return', from: 1, to: p.mult, fmt: 'x' },
          { label: 'You', from: 0, to: 0, fmt: 'money' },
        ],
        invested: p.invested, after: p.worth, moic: p.mult, series: series(p.c), tone: 'bad',
      });
      if (p.rival) lines.push({ who: p.rival, text: toldYouLine(s, rng, p.rival) });
      const regretter = RIVALS.find((r) => r.id !== p.rival && (s.season.pass[p.c.id] ?? []).includes(r.id));
      if (regretter) lines.push({ who: regretter.id, text: regretLine(s, rng, regretter.id) });
    } else {
      cards.push({
        id: `dodged:${p.c.id}`, kind: 'dodged', companyId: p.c.id, rival: p.rival, title: `You were right about ${t.name}.`,
        line: p.rival ? `${rname} put in ${fmtMoney(p.invested)}. It is now worth ${fmtMoney(p.worth)}.` : `At the ask, ${fmtMoney(ghost.invested)} would now be worth ${fmtMoney(ghost.worth)}.`,
        quote: undefined, outcome: 'failed',
        stats: [{ label: p.rival ? `${rname}'s stake` : 'If you had invested', from: p.invested, to: p.worth, fmt: 'money' }, { label: 'Return', from: 1, to: p.mult, fmt: 'x' }, { label: 'Your cash', from: p.invested, to: p.invested, fmt: 'money' }],
        invested: p.invested, after: p.worth, moic: p.mult, series: series(p.c), tone: 'good',
      });
    }
    s.season.shown.push(p.c.id);
  }
  void years;
  return { cards, lines };
}

function rivalCard(s: GameState, adv: AdvanceState, exclude: Set<string>): RevealCard | null {
  let best: { r: string; id: string; moic: number; invested: number; worth: number; drama: number } | null = null;
  for (const r of RIVALS) {
    for (const p of Object.values(s.investors[r.id].positions)) {
      if (exclude.has(p.companyId) || s.season.shown.includes(p.companyId)) continue;
      const w = positionWorth(s, r.id, p.companyId);
      if (w.invested <= 0) continue;
      const moic = w.worth / w.invested;
      const drama = Math.abs(Math.log(Math.max(moic, 0.05))) * Math.sqrt(w.invested);
      if (!best || drama > best.drama) best = { r: r.id, id: p.companyId, moic, invested: w.invested, worth: w.worth, drama };
    }
  }
  if (!best || (best.moic < 1.8 && best.moic > 0.4)) return null;
  const t = tpl(best.id), c = s.companies[best.id];
  const name = RIVAL_BY_ID[best.r].name.split(' ')[0];
  s.season.shown.push(best.id);
  return {
    id: `rival:${best.id}`, kind: 'rival', companyId: best.id, rival: best.r, title: `${name}'s bet on ${t.name}`, line: best.moic >= 1 ? `${name} is celebrating.` : `${name} is not.`, outcome: best.moic >= 1 ? 'boom' : 'failed',
    stats: [{ label: `${name}'s stake`, from: best.invested, to: best.worth, fmt: 'money' }, { label: 'Return', from: 1, to: best.moic, fmt: 'x' }], invested: best.invested, after: best.worth, moic: best.moic, series: series(c), tone: best.moic >= 1 ? 'neutral' : 'good',
  };
}

export function buildReveal(s: GameState, adv: AdvanceState, kind: RevealSeq['kind'], years: number, ended: boolean): RevealSeq {
  const grand = kind === 'grand';
  const caps = { first: 4, mid: 5, annual: 3, grand: 7 };
  const held = heldCards(s, adv, years, grand);
  const keepHeld = held.slice(0, caps[kind]);
  const missedCap = grand ? 3 : kind === 'annual' ? 1 : 2;
  const { cards: missed, lines } = missedCards(s, years, missedCap, grand);
  const exclude = new Set<string>([...adv.before.held, ...missed.map((m) => m.companyId!).filter(Boolean)]);
  const rc = !grand && kind !== 'annual' ? rivalCard(s, adv, exclude) : null;
  const cards = [...keepHeld, ...(rc ? [rc] : []), ...missed];
  const yearTo = ended ? s.year : s.year;
  const standing = standings(s, adv.before);
  const news = s.news.filter((n) => n.year >= adv.from && n.year <= yearTo && (n.kind === 'macro' || n.kind === 'sector' || n.kind === 'company')).slice(-4).map((n) => n.headline);
  const me = standing.find((x) => x.id === PLAYER)!;
  const leader = standing[0];
  const sharkLines = lines.slice(0, 3);
  const trng = derive(s.seed, 'table', s.year, kind);
  if (leader.id !== PLAYER && sharkLines.length < 3) sharkLines.push({ who: leader.id, text: leadLine(s, trng, leader.id) });
  else if (leader.id === PLAYER && standing[1] && sharkLines.length < 3) sharkLines.push({ who: standing[1].id, text: trailLine(s, trng, standing[1].id) });
  const last = standing[standing.length - 1];
  if (last.id !== PLAYER && last.id !== standing[1]?.id && last.id !== leader.id && sharkLines.length < 3) sharkLines.push({ who: last.id, text: trailLine(s, trng, last.id) });
  void me;
  const titles = { first: 'The First Reveal', mid: 'The Mid-Season Reveal', grand: 'The Grand Reveal', annual: `Year ${adv.from} in review` };
  const subs = { first: 'One year on. How did your first four founders do?', mid: `${years} years have passed. Some bets paid off. Others did not.`, grand: 'Ten years. Every company, every rupee.', annual: 'A year of results.' };
  return { kind, title: titles[kind], sub: subs[kind], yearFrom: adv.from, yearTo, cards, headlines: news, standings: standing, sharkLines };
}

export { investorStats };
