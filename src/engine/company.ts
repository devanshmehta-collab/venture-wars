import type { Company, Market, StartupTemplate } from './types';
import { makeTraits } from './personalities';
import { INDUSTRIES } from './data/industries';
import { equityValue, neutralMarket, PRICING_FACTOR, roundEq } from './valuation';
import { clamp, fmtMoney, r2 } from './finance';
import { STARTUP_BY_ID } from './data/startups';

export interface AskTerms { amount: number; equity: number; post: number; pre: number }

/** Founder's ask is anchored on the neutral-market model value times a pricing factor (cheap/fair/rich/absurd), jittered per startup. */
export function askTerms(t: StartupTemplate, seed: number): AskTerms {
  const c = { fin: { revenue: t.revenue, growth: t.growth, gm: t.gm, opex: t.revenue * (t.gm - t.pm), cash: t.cash, debt: t.debt, profit: t.revenue * t.pm } };
  const base = equityValue(c, t, neutralMarket());
  const j = 0.93 + ((Math.abs(Math.sin(seed * 0.001 + t.id.length * 7 + t.revenue)) * 1000) % 1) * 0.14;
  const post = base * PRICING_FACTOR[t.pricing] * j;
  let equity = roundEq(t.askAmount / post);
  let amount = t.askAmount;
  if (equity > 0.3) { equity = 0.3; amount = Math.round((0.3 * post) / 5) * 5; }
  if (equity < 0.03) { equity = 0.03; amount = Math.max(25, Math.round((0.03 * post) / 5) * 5); }
  const p = amount / equity;
  return { amount, equity, post: p, pre: p - amount };
}

export function makeCompany(t: StartupTemplate, seed: number, year: number, m: Market): Company {
  const revenue = t.revenue;
  const profit = r2(revenue * t.pm);
  const fin = { revenue, growth: t.growth, gm: t.gm, opex: r2(revenue * (t.gm - t.pm)), cash: t.cash, debt: t.debt, profit };
  const prev1 = revenue / (1 + t.growth);
  const prev2 = prev1 / (1 + t.growth * 1.15);
  const val = equityValue({ fin }, t, m);
  const hist = [
    { year: year - 2, revenue: r2(prev2), profit: r2(prev2 * (t.pm - 0.15)), cash: 0, valuation: 0, gm: t.gm - 0.02, growth: t.growth * 1.2 },
    { year: year - 1, revenue: r2(prev1), profit: r2(prev1 * (t.pm - 0.07)), cash: 0, valuation: 0, gm: t.gm - 0.01, growth: t.growth * 1.1 },
    { year, revenue, profit, cash: t.cash, valuation: r2(val), gm: t.gm, growth: t.growth },
  ];
  return {
    id: t.id, traits: makeTraits(t.id, seed, t.personality, t.tweak), year0: year, status: 'active', fin,
    cap: { founder: t.own.founder, esop: t.own.esop, legacy: t.own.legacy }, valuation: r2(val), ask: (({ amount, equity }) => ({ amount, equity }))(askTerms(t, seed)), entryPost: r2(val), hist,
    mod: { growth: 0, margin: 0, surv: 0, valMult: 1, support: 0, opexPct: 0 },
    flags: { founderGone: false, fraud: false, distress: false, revealedFraud: false }, funded: false, updates: [], rounds: 0,
  };
}

export const tpl = (id: string) => STARTUP_BY_ID[id];
export const monthlyBurn = (c: Company) => Math.max(0, -c.fin.profit) / 12;
export function runwayMonths(c: Company): number {
  const b = monthlyBurn(c);
  return b <= 0 ? Infinity : c.fin.cash / b;
}
export const breakevenRevenue = (c: Company) => (c.fin.gm > 0 ? c.fin.opex / c.fin.gm : Infinity);

export function survivalProb(c: Company, m: Market): number {
  if (c.status !== 'active') return c.status === 'bankrupt' ? 0 : 1;
  const rw = runwayMonths(c);
  let p = 0.93;
  if (rw < 6) p -= 0.25; else if (rw < 12) p -= 0.1;
  if (c.fin.debt > c.fin.revenue * 0.5) p -= 0.07;
  if (c.fin.profit > 0) p += 0.04;
  p += (c.traits.execution - 50) / 600 + c.mod.surv + (m.funding - 0.5) * 0.06;
  if (c.flags.founderGone) p -= 0.05;
  return clamp(p, 0.05, 0.99);
}

export function industryMetrics(t: StartupTemplate, c: Company): { label: string; value: string; fact?: 'gm' | 'cac' | 'retention' | 'burn' }[] {
  const rev = c.fin.revenue;
  const rupees = rev * 100000;
  const customers = Math.max(1, Math.round(rupees / Math.max(t.unit, 1)));
  const meta = INDUSTRIES[t.industry];
  const base: { label: string; value: string }[] = [];
  const inv = Math.round(((rev * (1 - t.gm)) / 365) * (t.kind === 'retail' ? 75 : t.kind === 'hardware' ? 60 : 20) * 100) / 100;
  switch (t.kind) {
    case 'saas':
      base.push({ label: 'ARR', value: fmtMoney(rev) }, { label: 'Monthly churn', value: `${(((1 - t.retention) / 12) * 100 * 2.2).toFixed(1)}%` }, { label: 'Avg contract value', value: `₹${(t.unit / 1000).toFixed(0)}k` }, { label: 'Customers', value: customers.toLocaleString('en-IN') });
      break;
    case 'retail':
      base.push({ label: 'Avg order value', value: `₹${t.unit.toLocaleString('en-IN')}` }, { label: 'Repeat purchase rate', value: `${Math.round(t.retention * 100)}%` }, { label: 'Orders / yr', value: customers.toLocaleString('en-IN') }, { label: 'Inventory on hand', value: fmtMoney(inv) });
      break;
    case 'hardware':
      base.push({ label: 'Avg selling price', value: `₹${t.unit.toLocaleString('en-IN')}` }, { label: 'Units / yr', value: customers.toLocaleString('en-IN') }, { label: 'Inventory on hand', value: fmtMoney(inv) }, { label: 'Repeat / reorder', value: `${Math.round(t.retention * 100)}%` });
      break;
    case 'marketplace':
      base.push({ label: 'GMV (est.)', value: fmtMoney(rev / Math.max(0.04, t.gm * 0.7)) }, { label: 'Take rate', value: `${(t.gm * 70).toFixed(1)}%` }, { label: 'Avg order', value: `₹${t.unit.toLocaleString('en-IN')}` }, { label: 'Repeat users', value: `${Math.round(t.retention * 100)}%` });
      break;
    case 'fintech':
      base.push({ label: 'Customers', value: customers.toLocaleString('en-IN') }, { label: 'Avg ticket', value: `₹${t.unit.toLocaleString('en-IN')}` }, { label: 'Active users', value: `${Math.round(t.retention * 100)}%` }, { label: 'Debt-funded book', value: fmtMoney(c.fin.debt) });
      break;
    case 'asset':
      base.push({ label: 'Avg deal / booking', value: `₹${t.unit.toLocaleString('en-IN')}` }, { label: 'Bookings / yr', value: customers.toLocaleString('en-IN') }, { label: 'Repeat rate', value: `${Math.round(t.retention * 100)}%` });
      break;
    default:
      base.push({ label: 'Avg contract / sale', value: `₹${t.unit.toLocaleString('en-IN')}` }, { label: 'Customers / orders', value: customers.toLocaleString('en-IN') }, { label: 'Renewal / repeat', value: `${Math.round(t.retention * 100)}%` });
  }
  base.push({ label: 'Sector multiple', value: `${meta.mult.toFixed(1)}× revenue` });
  return base;
}
