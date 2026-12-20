import type { DealRecord, GameState, Investor, Perk, Position } from './types';
import { capTotal, issueShares, r2, validateInvestment } from './finance';

export const PLAYER = 'player';
export const pctOf = (s: GameState, inv: string, co: string) => s.companies[co]?.cap[inv] ?? 0;
export const stakeValue = (s: GameState, inv: string, co: string) => {
  const c = s.companies[co];
  return c && c.status === 'active' ? r2((c.cap[inv] ?? 0) * c.valuation) : 0;
};

function position(s: GameState, inv: Investor, companyId: string, year: number): Position {
  return (inv.positions[companyId] ??= {
    companyId, investedTotal: 0, cost: 0, proceedsTotal: 0, realized: 0, year0: year, entryPost: s.companies[companyId].valuation, entryPct: 0, closed: false, support: 0, perks: [],
  });
}

export interface Buyer { id: string; amount: number }
export type RoundResult = { ok: true; deal: DealRecord } | { ok: false; reason: string };

/**
 * Primary issuance. `equity` is the TOTAL new stake sold; buyers split it pro-rata to amounts (joint investments).
 * All validation happens before any state is touched so a failed call leaves the game unchanged.
 */
export function executeRound(s: GameState, companyId: string, buyers: Buyer[], equity: number, perks: Perk[], kind: DealRecord['kind'], rounds = 0): RoundResult {
  const c = s.companies[companyId];
  if (!c || c.status !== 'active') return { ok: false, reason: 'Company is not available for investment.' };
  const total = r2(buyers.reduce((a, b) => a + b.amount, 0));
  if (buyers.length === 0 || new Set(buyers.map((b) => b.id)).size !== buyers.length) return { ok: false, reason: 'Invalid investor list.' };
  for (const b of buyers) {
    if (b.id === 'outside') continue;
    const inv = s.investors[b.id];
    if (!inv) return { ok: false, reason: 'Unknown investor.' };
    const share = b.amount / total;
    const v = validateInvestment(inv.cash, b.amount, Math.min(0.999, equity * share), 0.99);
    if (!v.ok) return { ok: false, reason: `${inv.name}: ${v.reason}` };
  }
  const v = validateInvestment(Infinity, total, equity, kind === 'initial' ? 0.49 : 0.6);
  if (!v.ok) return v;
  const post = total / equity;
  const pre = post - total;
  // commit
  const newCap = issueShares(c.cap, buyers.map((b) => ({ id: b.id, amount: b.amount })), pre);
  c.cap = newCap;
  c.fin.cash = r2(c.fin.cash + total);
  c.funded = true;
  c.rounds += 1;
  c.valuation = r2(Math.max(c.valuation, 0) + 0); // valuation re-marked at year end by the model
  if (kind === 'initial') c.entryPost = r2(post);
  for (const b of buyers) {
    if (b.id === 'outside') continue;
    const inv = s.investors[b.id];
    inv.cash = r2(inv.cash - b.amount);
    const pos = position(s, inv, companyId, s.year);
    if (pos.closed) { pos.closed = false; }
    if (pos.investedTotal === 0) { pos.entryPost = r2(post); pos.year0 = s.year; }
    pos.investedTotal = r2(pos.investedTotal + b.amount);
    pos.cost = r2(pos.cost + b.amount);
    pos.entryPct = c.cap[b.id] ?? 0;
    pos.perks = Array.from(new Set([...pos.perks, ...perks]));
    inv.deployedTotal = r2(inv.deployedTotal + b.amount);
    if (kind === 'initial') inv.deals += 1;
  }
  const deal: DealRecord = { startupId: companyId, year: s.year, investors: buyers.filter((b) => b.id !== 'outside').map((b) => ({ id: b.id, amount: b.amount, equity: equity * (b.amount / total) })), post: r2(post), pre: r2(pre), perks, rounds, kind };
  s.deals.push(deal);
  return { ok: true, deal };
}

/** Sell a fraction of an investor's remaining stake for cash to an outside buyer. */
export function sellStake(s: GameState, invId: string, companyId: string, frac: number, priceMult: number): number {
  const c = s.companies[companyId];
  const inv = s.investors[invId];
  const pos = inv?.positions[companyId];
  if (!c || !pos || pos.closed || c.status !== 'active') return 0;
  const f = Math.min(1, Math.max(0, frac));
  const pct = c.cap[invId] ?? 0;
  if (pct <= 0 || f <= 0) return 0;
  const price = r2(pct * f * c.valuation * priceMult);
  c.cap[invId] = pct * (1 - f);
  c.cap['outside'] = (c.cap['outside'] ?? 0) + pct * f;
  if (f >= 0.9999) { c.cap[invId] = 0; }
  inv.cash = r2(inv.cash + price);
  const costSold = pos.cost * f;
  pos.realized = r2(pos.realized + price - costSold);
  pos.cost = r2(pos.cost - costSold);
  pos.proceedsTotal = r2(pos.proceedsTotal + price);
  if (f >= 0.9999) pos.closed = true;
  return price;
}

/** Acquisition / IPO: every holder is paid pro-rata in cash. */
export function payoutExit(s: GameState, companyId: string, kind: 'acquired' | 'listed', equityValue: number): void {
  const c = s.companies[companyId];
  if (!c || c.status !== 'active') return;
  for (const id of Object.keys(s.investors)) {
    const pct = c.cap[id] ?? 0;
    const pos = s.investors[id].positions[companyId];
    if (pct <= 0 || !pos || pos.closed) continue;
    const bonus = id === PLAYER && s.archetype === 'value' ? 1.06 : 1;
    const proceeds = r2(pct * equityValue * bonus);
    s.investors[id].cash = r2(s.investors[id].cash + proceeds);
    pos.proceedsTotal = r2(pos.proceedsTotal + proceeds);
    pos.realized = r2(pos.realized + proceeds - pos.cost);
    pos.cost = 0;
    pos.closed = true;
    c.cap[id] = 0;
  }
  c.status = kind;
  c.valuation = r2(equityValue);
  c.exit = { year: s.year, kind, equityValue: r2(equityValue) };
}

export function writeOff(s: GameState, companyId: string): void {
  const c = s.companies[companyId];
  if (!c || c.status !== 'active') return;
  for (const id of Object.keys(s.investors)) {
    const pos = s.investors[id].positions[companyId];
    if (!pos || pos.closed) continue;
    pos.realized = r2(pos.realized - pos.cost);
    pos.cost = 0;
    pos.closed = true;
    c.cap[id] = 0;
  }
  c.status = 'bankrupt';
  c.valuation = 0;
  c.fin.cash = 0;
  c.exit = { year: s.year, kind: 'bankrupt', equityValue: 0 };
}

export function portfolioValue(s: GameState, invId: string): number {
  let v = 0;
  for (const p of Object.values(s.investors[invId].positions)) if (!p.closed) v += stakeValue(s, invId, p.companyId);
  return r2(v);
}
export const netWorth = (s: GameState, invId: string) => r2(s.investors[invId].cash + portfolioValue(s, invId));

export interface InvStats {
  netWorth: number; cash: number; portfolio: number; invested: number; atWork: number; realized: number; unrealized: number; proceeds: number;
  moic: number; roi: number; active: number; exits: number; failures: number;
}
export function investorStats(s: GameState, invId: string): InvStats {
  const inv = s.investors[invId];
  let invested = 0, atWork = 0, realized = 0, unrealized = 0, proceeds = 0, active = 0, exits = 0, failures = 0;
  for (const p of Object.values(inv.positions)) {
    invested += p.investedTotal; realized += p.realized; proceeds += p.proceedsTotal;
    const c = s.companies[p.companyId];
    if (!p.closed) { active++; atWork += p.cost; unrealized += stakeValue(s, invId, p.companyId) - p.cost; }
    else if (c?.status === 'bankrupt') failures++;
    else if (p.closed) { if (p.proceedsTotal >= p.investedTotal * 0.5) exits++; else failures++; }
  }
  const portfolio = portfolioValue(s, invId);
  const moic = invested > 0 ? (proceeds + portfolio) / invested : 0;
  return { netWorth: r2(inv.cash + portfolio), cash: inv.cash, portfolio, invested: r2(invested), atWork: r2(atWork), realized: r2(realized), unrealized: r2(unrealized), proceeds: r2(proceeds), moic, roi: invested > 0 ? moic - 1 : 0, active, exits, failures };
}

/** Invariants used by tests and the playthrough simulator. Returns a list of violations. */
export function checkInvariants(s: GameState): string[] {
  const errs: string[] = [];
  for (const inv of Object.values(s.investors)) {
    if (inv.cash < -1e-6) errs.push(`negative cash ${inv.id}: ${inv.cash}`);
    if (!Number.isFinite(inv.cash)) errs.push(`NaN cash ${inv.id}`);
  }
  for (const c of Object.values(s.companies)) {
    const t = capTotal(c.cap);
    if (c.status === 'active' && Math.abs(t - 1) > 1e-6) errs.push(`cap sum ${c.id}: ${t}`);
    for (const [k, v] of Object.entries(c.cap)) if (v < -1e-9) errs.push(`negative stake ${c.id}.${k}`);
    if (c.valuation < 0 || !Number.isFinite(c.valuation)) errs.push(`bad valuation ${c.id}: ${c.valuation}`);
    if (c.fin.cash < -1e-6 && c.status === 'active') errs.push(`negative company cash ${c.id}: ${c.fin.cash}`);
    if (!Number.isFinite(c.fin.revenue)) errs.push(`bad revenue ${c.id}`);
  }
  return errs;
}
