import type { Company, Expr, GameState, Offer, Room, RivalPlan, StartupTemplate } from './types';
import type { Rng } from './rng';
import { RIVALS, RIVAL_BY_ID, type RivalDef } from './data/investors';
import { equityValue } from './valuation';
import { askPost, evaluateOffer, founderTheta } from './negotiation';
import { runwayMonths } from './company';
import { INDUSTRIES } from './data/industries';
import { clamp, fmtMoney, r2 } from './finance';
import { badness, topCustomer, type Answer, type Question } from './diligence';
import { netWorth } from './ledger';
import {
  BANTER, IN_LINES, LATE_ENTRY, LEADING_LINES, LOSE_LINES, OUT_LINES, PARTNER_LINES, PRICEY_LINES, REACT, REGRET_LINES, RETORT, STREAK_LINES, TOLDYOU_LINES,
  TRAILING_LINES, WIN_JABS, WIN_LINES, WITHDRAW, type SharkId,
} from './data/banter';

const q4 = (x: number) => Math.round(x * 400) / 400;
const START = 1000;
const pctStr = (e: number) => `${(e * 100).toFixed(2).replace(/\.?0+$/, '')}%`;

export type Say = (who: string, text: string, tone?: 'good' | 'bad' | 'neutral' | 'hint', expr?: Expr, kind?: 'banter' | 'offer' | 'out') => void;

/** No-repeat picker: remembers what was said this season so shark dialogue stays fresh. */
export function fresh(s: GameState, rng: Rng, lines: readonly string[]): string {
  const pool = lines.filter((l) => !s.season.used.includes(l));
  const text = (pool.length ? pool : lines)[Math.floor(rng.next() * (pool.length ? pool.length : lines.length))];
  s.season.used.push(text);
  if (s.season.used.length > 200) s.season.used.splice(0, 60);
  return text;
}

/** How a shark is feeling about the race: leaders protect, laggards swing. */
export function posture(s: GameState, id: string): { mult: number; thr: number; mood: 'lead' | 'chase' | 'even'; rank: number; protect: boolean } {
  const ranking = Object.keys(s.investors).map((i) => ({ i, nw: netWorth(s, i) })).sort((a, b) => b.nw - a.nw || a.i.localeCompare(b.i));
  const rank = ranking.findIndex((x) => x.i === id) + 1;
  let mult = 1, thr = 0.5, mood: 'lead' | 'chase' | 'even' = 'even';
  if (s.pitchNo >= 3) {
    if (rank === 1) { mult = 0.95; thr = 0.56; mood = 'lead'; }
    else if (rank >= 4) { mult = 1.07; thr = 0.44; mood = 'chase'; }
  }
  const protect = s.investors[id].cash < START * 0.25;
  if (protect) { thr += 0.08; mult *= 0.95; }
  return { mult, thr, mood, rank, protect };
}

const adjOf = (s: GameState, id: string, ind: StartupTemplate['industry']) => s.season.rivalAdj[id]?.[ind] ?? 0;

const decideIn = (s: GameState, r: RivalDef, c: Company, plan: RivalPlan): boolean => {
  const affordable = s.investors[r.id].cash >= c.ask.amount * 1.05 + 5;
  return plan.conviction >= (plan.thr ?? 0.5) && (plan.pref ?? 0.5) >= 0.55 && affordable && plan.ceiling >= askPost(c) * 0.7;
};

/** A rival's private view of a startup. Uses only things a diligent investor could discover (financials, noisy read on the founder). */
export function appraise(s: GameState, r: RivalDef, c: Company, t: StartupTemplate, rng: Rng): RivalPlan {
  const base = equityValue(c, t, s.market);
  const noise = rng.gauss(0, (r.acumen / 100) * 1.8);
  const qEst = clamp(0.5 + ((c.traits.execution - 55) * 0.2 + (c.traits.honesty - 60) * 0.15 + (t.moat - 45) * 0.25) / 100 + noise, 0, 1.2);
  const profitable = c.fin.profit > 0;
  const post = posture(s, r.id);
  let fair = base * (0.6 + 0.8 * qEst);
  fair *= 1 + (r.growthBias - 0.9) * 0.2 * clamp(c.fin.growth, 0, 1.5);
  fair *= 1 + (r.profitBias - 0.8) * 0.3 * (profitable ? 1 : -0.5);
  const pref = (r.pref[t.industry] ?? 0.4) + adjOf(s, r.id, t.industry);
  const rw = runwayMonths(c);
  const risky = (rw < 6 ? 0.4 : 0) + (c.fin.debt > c.fin.revenue * 0.5 ? 0.25 : 0) + (c.traits.honesty < 40 ? 0.25 : 0) + (c.fin.profit < -c.fin.revenue * 0.5 ? 0.2 : 0);
  let conviction = (pref / 1.6) * 0.45 + qEst * 0.5 + (c.fin.growth > 0.5 ? 0.05 * r.growthBias : 0) - Math.max(0, risky - r.risk) * 0.5 + rng.gauss(0, 0.05);
  conviction = clamp(conviction, 0, 1);
  const ceiling = fair * r.discipline * post.mult;
  const plan: RivalPlan = { in: false, fair: r2(fair), ceiling: r2(ceiling), conviction, opened: false, withdrawn: false, thr: post.thr, pref, base: conviction };
  plan.in = decideIn(s, r, c, plan);
  return plan;
}

export function openingOffer(s: GameState, r: RivalDef, c: Company, plan: RivalPlan): Offer | null {
  if (!plan.in) return null;
  const aPost = askPost(c);
  const post = Math.min(plan.ceiling, aPost * (0.74 + 0.22 * plan.conviction));
  const inv = s.investors[r.id];
  const amount = Math.min(c.ask.amount * (plan.conviction > 0.75 ? 1.15 : 1), Math.max(0, inv.cash - 5));
  if (amount < c.ask.amount * 0.7) return null;
  return { by: r.id, amount: r2(amount), equity: clamp(q4(amount / post), 0.01, 0.45), perks: [...r.perks.slice(0, 1)] };
}

const FIRST: Record<SharkId, string[]> = {
  arjun: ['Show me the growth.', 'Is this software, or just a shop?'],
  meera: ['Tell me about the customer.', 'I want to see the product in a customer\'s hands.'],
  vikram: ['Numbers first. Stories later.', 'I will need to see the books.'],
  rhea: ['Interesting. I cannot decide if that is brilliant or mad.', 'Hm. Keep talking.'],
};

/** What the sharks say while the founder pitches: challenges drawn from the founder's real numbers, never the sharks' decisions. */
export function pitchChatter(s: GameState, c: Company, t: StartupTemplate, rng: Rng): { who: string; text: string; expr: Expr }[] {
  const out: { who: string; text: string; expr: Expr; w: number }[] = [];
  const f = c.fin;
  const aPost = askPost(c);
  const revMult = aPost / Math.max(1, f.revenue);
  const add = (who: string, text: string, expr: Expr, w = 1) => out.push({ who, text, expr, w });
  if (f.profit < 0) add('vikram', `A ${(Math.abs(f.profit) / f.revenue * 100).toFixed(0)}% operating loss. Where is the path to profit?`, 'skeptical', 1.4);
  if (f.debt > f.revenue * 0.4) add('vikram', `${fmtMoney(f.debt)} of debt on ${fmtMoney(f.revenue)} revenue. Walk me through that.`, 'skeptical', 1.5);
  if (revMult > 4) add('vikram', `You are asking ${revMult.toFixed(1)}× revenue. Justify it.`, 'angry', 1.5);
  if (f.growth > 0.6) add('arjun', `${(f.growth * 100).toFixed(0)}% growth is impressive. Is the moat real, or just spend?`, 'excited', 1.2);
  if (t.moat < 35) add('arjun', fresh(s, rng, ['I do not see technology defensibility. Anyone could build this.', 'What stops a funded rival cloning this in a quarter?', 'Where is the moat? I only see a market.']), 'skeptical', 1.1);
  if (t.retention < 0.4) add('meera', `Only ${(t.retention * 100).toFixed(0)}% of customers come back? That is a leaky bucket, not a brand.`, 'skeptical', 1.3);
  else if (t.retention > 0.65) add('meera', `${(t.retention * 100).toFixed(0)}% repeat. Customers love this.`, 'happy', 1.2);
  if (c.traits.honesty > 70) add('rhea', fresh(s, rng, ['Something about this founder rings true to me.', 'I trust this one. I cannot tell you why yet.', 'No spin. I like that.']), 'happy', 1.1);
  else if (c.traits.honesty < 40) add('rhea', fresh(s, rng, ['I like the audacity, but I would verify every claim before signing.', 'That smile is doing a lot of work.', 'Charming. I will check every number.']), 'skeptical', 1.1);
  if (t.moat > 65) add('rhea', fresh(s, rng, ['The technology is a real edge. That is rare.', 'Somebody here has built something hard to copy.']), 'excited', 1);
  if (topCustomer(t) > 45) add('meera', fresh(s, rng, ['One customer is almost half your revenue. That worries me.', `${topCustomer(t)}% of sales from one buyer. What if they leave?`]), 'skeptical', 1.2);
  const picked: { who: string; text: string; expr: Expr }[] = [];
  const pool = out.slice();
  while (pool.length && picked.length < 2) {
    const e = rng.weighted(pool, (x) => x.w);
    if (!e) break;
    picked.push(e);
    for (let i = pool.length - 1; i >= 0; i--) if (pool[i].who === e.who) pool.splice(i, 1);
  }
  if (!picked.length) {
    const r = rng.pick(RIVALS);
    picked.push({ who: r.id, text: fresh(s, rng, FIRST[r.id as SharkId]), expr: 'neutral' });
  }
  return picked;
}

/** Table talk about the player: playful jabs, streaks, standings. At most one line, only sometimes. */
export function tableTalk(s: GameState, rng: Rng): { who: string; text: string; expr: Expr } | null {
  if (s.pitchNo < 2 || !rng.chance(0.4)) return null;
  const me = s.player.name;
  const fill = (x: string) => x.replace('{p}', me);
  if (s.stats.passStreak >= 2) { const r = rng.pick(RIVALS); return { who: r.id, text: fill(fresh(s, rng, STREAK_LINES[r.id as SharkId])), expr: 'smug' }; }
  const cands = RIVALS.map((r) => ({ r, p: posture(s, r.id) }));
  const lead = cands.find((x) => x.p.mood === 'lead' && x.p.rank === 1);
  const chase = cands.find((x) => x.p.mood === 'chase');
  if (lead && rng.chance(0.5)) return { who: lead.r.id, text: fresh(s, rng, LEADING_LINES[lead.r.id as SharkId]), expr: 'smug' };
  if (chase) return { who: chase.r.id, text: fresh(s, rng, TRAILING_LINES[chase.r.id as SharkId]), expr: 'angry' };
  return null;
}

/** Each shark reacts to a founder's answer. Moves visible interest and may speak. */
export function reactToAnswer(s: GameState, room: Room, c: Company, t: StartupTemplate, q: Question, a: Answer, rng: Rng, say: Say): void {
  const bad = badness(q.id, t, c);
  const topicOf: Record<SharkId, string[]> = {
    vikram: ['profit', 'cash', 'debt', 'breakeven', 'opex', 'valuation'], arjun: ['copy', 'size', 'now', 'competitors', 'scale'],
    meera: ['return', 'cac', 'acquire', 'competitors', 'topcust'], rhea: ['exp', 'why', 'ft', 'own', 'challenge'],
  };
  const hits: { r: RivalDef; delta: number; w: number; fav: number }[] = [];
  for (const r of RIVALS) {
    const plan = room.plans[r.id];
    if (!plan || plan.withdrawn) continue;
    const w = topicOf[r.id as SharkId].includes(q.id) ? 1.7 : 0.8;
    let fav = a.mode === 'evasive' ? -0.75 : 0.55 - 1.4 * bad;
    if (a.mode === 'spun') fav -= 0.15;
    if (r.id === 'rhea' && a.mode === 'clear' && bad > 0.5) fav += 0.35; // she respects candour about risk
    fav = clamp(fav, -1, 1);
    const delta = fav * 0.1 * w;
    plan.conviction = clamp(plan.conviction + delta, 0, 1);
    plan.ceiling = r2(plan.ceiling * (1 + 0.3 * delta));
    room.interest[r.id] = plan.conviction;
    hits.push({ r, delta, w, fav });
  }
  hits.sort((x, y) => Math.abs(y.fav * y.w) - Math.abs(x.fav * x.w));
  let spoke = 0;
  for (const h of hits) {
    if (spoke >= 2) break;
    const impact = Math.abs(h.fav * h.w);
    if (impact < 0.45 && !rng.chance(0.15)) continue;
    const bank = REACT[h.r.id as SharkId];
    const topic = bank.topic[q.id];
    let lines: readonly string[];
    let expr: Expr;
    if (a.mode === 'evasive') { lines = bank.evasive; expr = h.r.id === 'rhea' ? 'skeptical' : 'angry'; }
    else if (h.fav > 0.12) { lines = topic && rng.chance(0.65) ? topic.good : bank.good; expr = h.fav > 0.45 ? 'excited' : 'happy'; }
    else if (h.fav < -0.12) { lines = topic && rng.chance(0.65) ? topic.bad : bank.bad; expr = 'skeptical'; }
    else continue;
    say(h.r.id, fresh(s, rng, lines), h.fav > 0 ? 'good' : 'bad', expr);
    spoke++;
  }
}

/** Lines that cite this particular company, so no two passes sound alike. */
function ctxLines(r: RivalDef, c: Company, t: StartupTemplate, plan: RivalPlan, kind: 'in' | 'out'): string[] {
  const f = c.fin;
  const g = Math.round(f.growth * 100);
  const label = INDUSTRIES[t.industry].label;
  const margin = Math.round((f.profit / Math.max(f.revenue, 1)) * 100);
  const rw = runwayMonths(c);
  const post = askPost(c) / Math.max(f.revenue, 1);
  const ret = Math.round(t.retention * 100);
  const out: string[] = [];
  const id = r.id as SharkId;
  if (kind === 'in') {
    if (id === 'arjun') { if (g >= 40) out.push(`${g}% growth. That is the kind of curve I back.`); if (t.moat >= 55) out.push('A real moat and real growth. That does not come around often.'); }
    if (id === 'meera') { if (ret >= 50) out.push(`${ret}% of customers come back. That is a brand. I am in.`); out.push(`${label} is my home turf. I am in.`); }
    if (id === 'vikram') { if (margin > 0) out.push(`A ${margin}% operating margin. Rare. I am in at my price.`); if (rw > 18) out.push(`${rw === Infinity ? 'Self-funding' : Math.round(rw) + ' months of runway'}. No lifeboat needed. I am in.`); }
    if (id === 'rhea') { out.push(`${t.founder.name.split(' ')[0]} scares me a little. Which means I want in.`); if (pref(plan) > 1) out.push(`${label} is exactly where I like to be wrong.`); }
  } else {
    if (id === 'arjun') { if (g < 30) out.push(`${g}% growth? I need a rocket, not a bicycle.`); if (t.moat < 40) out.push('No moat, no deal.'); if (pref(plan) < 0.7) out.push(`${label} is not a technology play. Out.`); }
    if (id === 'meera') { if (ret < 40) out.push(`${ret}% repeat is not a brand. I am out.`); if (pref(plan) < 0.7) out.push(`${label}? I do not know that shelf. Out.`); }
    if (id === 'vikram') { if (margin < 0) out.push(`A ${Math.abs(margin)}% loss and no path out of it. I am out.`); if (f.debt > f.revenue * 0.3) out.push(`${fmtMoney(f.debt)} of debt. No.`); if (post > 4) out.push(`${post.toFixed(1)}× revenue? Out.`); if (rw < 9) out.push(`${Math.round(rw)} months of runway. I do not buy lifeboats.`); }
    if (id === 'rhea') { if (g < 30 && margin > 0) out.push('A profitable, boring business. Out.'); if (pref(plan) < 0.7) out.push(`${label} does not scare me enough. Out.`); }
  }
  return out;
}
const pref = (p: RivalPlan) => p.pref ?? 0.5;

/** Stage C. The sharks decide, one after another, in character. */
export function sharksDecide(s: GameState, room: Room, c: Company, t: StartupTemplate, rng: Rng, say: Say): void {
  const aPost = askPost(c);
  const revMult = aPost / Math.max(1, c.fin.revenue);
  const order = RIVALS.slice().sort((a, b) => (room.plans[b.id]?.conviction ?? 0) - (room.plans[a.id]?.conviction ?? 0));
  const ins: RivalDef[] = [];
  for (const r of order) {
    const plan = room.plans[r.id];
    if (!plan) continue;
    plan.in = decideIn(s, r, c, plan);
    const off = plan.in ? openingOffer(s, r, c, plan) : null;
    const id = r.id as SharkId;
    if (off) {
      room.offers[r.id] = off;
      plan.opened = true;
      ins.push(r);
      const extra = off.perks.length ? `, plus ${off.perks.join(' and ')} support` : '';
      const ctx = ctxLines(r, c, t, plan, 'in');
      const intro = ctx.length && rng.chance(0.65) ? fresh(s, rng, ctx) : fresh(s, rng, IN_LINES[id]);
      say(r.id, `${intro} ${fmtMoney(off.amount)} for ${pctStr(off.equity)}${extra}.`, 'neutral', plan.conviction > 0.7 ? 'excited' : 'happy', 'offer');
    } else {
      plan.in = false;
      const pricey = revMult > 4.5 && r.profitBias > 1;
      const pricey2 = plan.conviction >= 0.45 && (plan.pref ?? 0) >= 0.55 && plan.ceiling < aPost * 0.7;
      const ctx = ctxLines(r, c, t, plan, 'out');
      const lines = pricey || pricey2 ? PRICEY_LINES[id] : ctx.length && rng.chance(0.7) ? ctx : OUT_LINES[id];
      say(r.id, fresh(s, rng, lines), 'neutral', 'skeptical', 'out');
    }
  }
  // interruptions
  if (ins.length && order.length > 1 && rng.chance(0.75)) {
    const a = ins[0];
    const others = order.filter((o) => o.id !== a.id);
    const b = others.find((o) => !ins.includes(o) && BANTER[a.id as SharkId][o.id as SharkId]) ?? others.find((o) => BANTER[a.id as SharkId][o.id as SharkId]);
    if (b) {
      const l1 = BANTER[a.id as SharkId][b.id as SharkId];
      const l2 = RETORT[b.id as SharkId][a.id as SharkId];
      if (l1) say(a.id, fresh(s, rng, l1), 'neutral', 'smug', 'banter');
      if (l2) say(b.id, fresh(s, rng, l2), 'neutral', 'angry', 'banter');
    }
  }
}

/** After the player moves, each rival decides whether to improve, hold, withdraw, or storm in late. */
export function rivalReact(s: GameState, room: Room, c: Company, t: StartupTemplate, rng: Rng, say: Say): void {
  const pOffer = room.offers.player;
  const theta = founderTheta(s, room, t);
  const pu = pOffer ? evaluateOffer(s, room, c, t, pOffer).u : -9;
  const rivals = RIVALS.filter((r) => room.plans[r.id]?.in && !room.plans[r.id].withdrawn && room.offers[r.id]);
  const board = rivals.map((r) => ({ r, ru: evaluateOffer(s, room, c, t, room.offers[r.id]!).u }));
  const topRival = board.reduce((m, b) => Math.max(m, b.ru), -9);
  for (const { r, ru } of board) {
    const plan = room.plans[r.id];
    const cur = room.offers[r.id]!;
    const leader = ru >= pu && ru >= topRival - 1e-9;
    if (leader && rng.chance(0.55)) continue; // comfortable holding the lead
    const inv = s.investors[r.id];
    const curPost = cur.amount / cur.equity;
    const maxPost = Math.min(plan.ceiling, curPost * 1.18);
    if (maxPost <= curPost * 1.01 || inv.cash < cur.amount + 5) {
      plan.withdrawn = true; room.offers[r.id] = null; room.interest[r.id] = 0;
      say(r.id, pOffer && pu >= theta ? `${fresh(s, rng, PRICEY_LINES[r.id as SharkId])} I withdraw.` : fresh(s, rng, WITHDRAW[r.id as SharkId]), 'neutral', 'sad', 'out');
      continue;
    }
    const willing = rng.chance(0.45 + 0.5 * plan.conviction);
    if (!willing && ru < pu) { plan.withdrawn = true; room.offers[r.id] = null; room.interest[r.id] = 0; say(r.id, fresh(s, rng, WITHDRAW[r.id as SharkId]), 'neutral', 'sad', 'out'); continue; }
    // search the smallest improvement (in post-money) that beats current best by a hair
    const bestOther = Math.max(pu, ...board.filter((b) => b.r.id !== r.id).map((b) => b.ru));
    let post = curPost * 1.04;
    for (let i = 0; i < 8 && post < maxPost; i++) {
      const eq = clamp(q4(cur.amount / post), 0.01, 0.49);
      const e = evaluateOffer(s, room, c, t, { ...cur, equity: eq }).u;
      if (e > bestOther + 0.015) break;
      post *= 1.03;
    }
    post = Math.min(post, maxPost);
    const eq = clamp(q4(cur.amount / post), 0.01, 0.49);
    if (eq < cur.equity - 1e-9) {
      const perks = Array.from(new Set([...cur.perks, ...(rng.chance(0.4) ? r.perks.slice(0, 1) : [])]));
      room.offers[r.id] = { ...cur, equity: eq, perks };
      const raise = perks.length > cur.perks.length ? ` And I will add ${perks[perks.length - 1]} support.` : '';
      say(r.id, `${fresh(s, rng, IMPROVE[r.id as SharkId])} ${fmtMoney(cur.amount)} for ${pctStr(eq)}.${raise}`, 'neutral', 'angry', 'offer');
    }
  }
  // a shark who sat out can storm back in
  if (!room.exclusive) {
    for (const r of RIVALS) {
      const plan = room.plans[r.id];
      if (!plan || plan.in || plan.withdrawn || room.offers[r.id]) continue;
      if (room.round < 1 || plan.conviction < (plan.thr ?? 0.5) - 0.1 || (plan.pref ?? 0) < 0.45 || !rng.chance(0.3)) continue;
      const trial: RivalPlan = { ...plan, in: true, conviction: Math.max(plan.conviction, (plan.thr ?? 0.5) + 0.02), pref: Math.max(plan.pref ?? 0.55, 0.55) };
      trial.ceiling = Math.max(trial.ceiling, askPost(c) * 0.85);
      if (s.investors[r.id].cash < c.ask.amount * 1.05 + 5) continue;
      const off = openingOffer(s, r, c, trial);
      if (!off) continue;
      Object.assign(plan, trial, { opened: true });
      room.offers[r.id] = off; room.interest[r.id] = plan.conviction;
      say(r.id, `${fresh(s, rng, LATE_ENTRY[r.id as SharkId])} ${fmtMoney(off.amount)} for ${pctStr(off.equity)}.`, 'neutral', 'excited', 'offer');
      break;
    }
  }
}

const IMPROVE: Record<SharkId, string[]> = {
  arjun: ['Let me be more aggressive.', 'I will sharpen that.', 'Fine. Growth deserves a better price.'],
  meera: ['Let me make this easy for you.', 'I really want this one. Better offer.', 'Let me add a little more.'],
  vikram: ['Slightly better. No further.', 'A concession, at my discipline.', 'I will move once. Only once.'],
  rhea: ['Oh, let us make it interesting.', 'Fine, I will be reckless again.', 'You want a fight? Here.'],
};

export function rivalJoint(s: GameState, room: Room, c: Company, t: StartupTemplate, rng: Rng): Offer | null {
  // A rival that likes the company but cannot take the whole round proposes a joint deal if player reputation is decent
  void t;
  const rep = s.investors.player.reputation;
  const cands = RIVALS.filter((r) => room.plans[r.id] && !room.plans[r.id].withdrawn && room.plans[r.id].conviction > 0.38 && s.investors[r.id].cash > c.ask.amount * 0.4);
  if (!cands.length || rep < 45 || !rng.chance(0.25 + (rep - 45) / 100)) return null;
  const r = rng.pick(cands);
  const post = askPost(c) * 0.88;
  const amount = c.ask.amount;
  const share = 0.4;
  return { by: r.id, amount, equity: clamp(q4(amount / post), 0.01, 0.45), perks: r.perks.slice(0, 1), partners: [{ id: 'player', share: 1 - share }, { id: r.id, share }], note: `${fresh(s, rng, PARTNER_LINES[r.id as SharkId])} (You ${(100 - share * 100).toFixed(0)}% / ${r.name.split(' ')[0]} ${share * 100}%.)` };
}

/** Would this shark join a partnership the player proposes? */
export function jointAnswer(s: GameState, room: Room, c: Company, rivalId: string): { ok: boolean; reason: string } {
  const plan = room.plans[rivalId];
  const inv = s.investors[rivalId];
  if (!plan || room.exclusive) return { ok: false, reason: 'They are not at the table.' };
  if (plan.withdrawn) return { ok: false, reason: `${RIVAL_BY_ID[rivalId].name.split(' ')[0]} already walked away.` };
  if (inv.cash < c.ask.amount * 0.35) return { ok: false, reason: `${RIVAL_BY_ID[rivalId].name.split(' ')[0]} cannot afford a meaningful share.` };
  const rep = s.investors.player.reputation;
  if (plan.conviction < 0.35) return { ok: false, reason: `${RIVAL_BY_ID[rivalId].name.split(' ')[0]} is not interested in this company.` };
  if (rep < 40) return { ok: false, reason: 'They do not trust your reputation yet.' };
  return { ok: true, reason: '' };
}

export const closingLine = (s: GameState, rng: Rng, rivalId: string, playerName: string): { win: string; jab: string } => ({
  win: fresh(s, rng, WIN_LINES[rivalId as SharkId]),
  jab: fresh(s, rng, WIN_JABS[rivalId as SharkId]).replace('{p}', playerName),
});
export const loseLine = (s: GameState, rng: Rng, rivalId: string, playerName: string) => fresh(s, rng, LOSE_LINES[rivalId as SharkId]).replace('{p}', playerName);
export const regretLine = (s: GameState, rng: Rng, rivalId: string) => fresh(s, rng, REGRET_LINES[rivalId as SharkId]);
export const toldYouLine = (s: GameState, rng: Rng, rivalId: string) => fresh(s, rng, TOLDYOU_LINES[rivalId as SharkId]);

export const RIVAL_FIRST = (id: string) => RIVAL_BY_ID[id].name.split(' ')[0];

export const leadLine = (s: GameState, rng: Rng, id: string) => fresh(s, rng, LEADING_LINES[id as SharkId]);
export const trailLine = (s: GameState, rng: Rng, id: string) => fresh(s, rng, TRAILING_LINES[id as SharkId]);
