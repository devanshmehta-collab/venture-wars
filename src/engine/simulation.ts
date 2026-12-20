import type { ArchetypeId, Company, Difficulty, Market, StartupTemplate } from './types';
import type { Rng } from './rng';
import type { Fx } from './data/events';
import { INDUSTRIES } from './data/industries';
import { growthEffect } from './market';
import { clamp, r2 } from './finance';
import { equityValue } from './valuation';
import { ARCHETYPES } from './data/investors';

export const VOLATILITY: Record<Difficulty, number> = { beginner: 0.8, professional: 1, ruthless: 1.3 };
export const DESTINY_DRIFT = { rocket: 0.05, solid: 0.012, meh: -0.04, fragile: -0.03, fraud: -0.01 } as const;

export interface StepOpts { year: number; market: Market; difficulty: Difficulty; archetype: ArchetypeId; playerStake: boolean }

/** One financial year for one company. Deterministic given (company, rng). Does not resolve distress or events. */
export function stepCompany(c: Company, t: StartupTemplate, o: StepOpts, rng: Rng): void {
  if (c.status !== 'active') return;
  const f = c.fin;
  const tr = c.traits;
  const meta = INDUSTRIES[t.industry];
  const vol = VOLATILITY[o.difficulty];
  const yrs = Math.max(0, o.year - c.year0);
  const dest = DESTINY_DRIFT[t.destiny] * (yrs < 6 ? 1 : 0.4);
  const decay = 0.55 + 0.12 * (tr.adaptability / 100);
  const arch = ARCHETYPES[o.archetype];
  const boost = o.playerStake && f.growth > 0.4 ? arch.growthBoost : 0;
  const drift =
    dest + 0.1 * ((tr.execution - 55) / 50) + 0.06 * ((t.moat - 50) / 50) + growthEffect(o.market, t.industry) + c.mod.growth + c.mod.support * 0.04 + boost;
  const noise = rng.gauss(0, (0.09 + 0.06 * (1 - tr.adaptability / 100)) * vol);
  const drag = Math.max(0, Math.log10(Math.max(f.revenue, 1) / 800)) * 0.2;
  let g = decay * f.growth + drift + noise - drag;
  const mktCap = clamp(1 - f.revenue / (0.35 * t.marketCr * 100), 0.1, 1);
  if (g > 0) g *= mktCap;
  g = clamp(g, -0.6, 3);
  const revenue = r2(Math.max(1, f.revenue * (1 + g)));

  let gm = f.gm + 0.06 * (meta.par - f.gm) + 0.01 * ((tr.execution - 50) / 50) - (o.market.inflation - 5) * 0.002 + (g > 0.3 ? 0.004 : 0);
  gm = clamp(gm, 0.05, 0.9);

  const elasticity = 0.55 + 0.45 * (1 - tr.discipline / 100);
  const opexGrowth = g >= 0 ? elasticity * 0.85 * Math.pow(g, 0.9) : elasticity * g * 0.5;
  let opex = f.opex * (1 + opexGrowth) * (1 + (o.market.inflation - 5) * 0.004);
  opex = Math.max(opex, revenue * 0.05);

  const interest = f.debt * (o.market.rate + 3) / 100;
  const pbt = revenue * gm - opex - interest;
  const profit = r2(pbt);
  const afterTax = pbt > 0 ? pbt * 0.75 : pbt;
  const capex = revenue * meta.capex * 0.5;
  let cash = f.cash + afterTax - capex;
  let debt = f.debt;
  if (pbt > 0 && cash > debt * 0.5 && debt > 0) {
    const repay = Math.min(debt * 0.25, cash * 0.2);
    debt -= repay; cash -= repay;
  }
  c.fin = { revenue, growth: g, gm, opex: r2(opex), cash: r2(cash), debt: r2(debt), profit };
  c.mod.growth *= 0.5;
  c.mod.support *= 0.6;
  c.mod.valMult = 1 + (c.mod.valMult - 1) * 0.7;
  if (c.flags.fraud) c.mod.surv = Math.min(c.mod.surv, -0.1);
}

export interface Deferred { raise?: number; acquire?: number; list?: boolean; sell?: { frac: number; priceMult: number }; rep?: number; closeAs?: 'bankrupt' }

export function applyFx(c: Company, fx: Fx): Deferred {
  const f = c.fin;
  if (fx.g) { c.mod.growth += fx.g; f.growth += fx.g * 0.5; }
  if (fx.m) f.gm = clamp(f.gm + fx.m, 0.05, 0.9);
  if (fx.opex) f.opex = r2(Math.max(f.revenue * 0.05, f.opex * (1 + fx.opex)));
  if (fx.cash) f.cash = r2(f.cash + fx.cash);
  if (fx.debt) f.debt = r2(Math.max(0, f.debt * (1 + fx.debt)));
  if (fx.vm) c.mod.valMult *= fx.vm;
  if (fx.surv) c.mod.surv += fx.surv;
  if (fx.exec) c.traits.execution = clamp(c.traits.execution + fx.exec, 5, 98);
  if (fx.disc) c.traits.discipline = clamp(c.traits.discipline + fx.disc, 5, 98);
  if (fx.revMult) {
    const nr = r2(f.revenue * fx.revMult);
    f.profit = r2(f.profit + (nr - f.revenue) * f.gm);
    f.revenue = nr;
  }
  if (fx.founderGone) { c.flags.founderGone = true; c.traits.execution = clamp(Math.round((c.traits.execution + 55) / 2), 5, 98); }
  if (fx.fraud) { c.flags.fraud = true; c.flags.revealedFraud = true; c.traits.honesty = Math.min(c.traits.honesty, 30); }
  return { raise: fx.raise, acquire: fx.acquire, list: fx.list, sell: fx.sell, rep: fx.rep, closeAs: fx.closeAs };
}

export function remark(c: Company, t: StartupTemplate, m: Market): number {
  if (c.status !== 'active') return c.valuation;
  const v = equityValue(c, t, m) * c.mod.valMult * (c.flags.fraud ? 0.8 : 1);
  c.valuation = r2(Math.max(v, 0.1 * c.fin.revenue + 4));
  return c.valuation;
}

export const quality = (c: Company, t: StartupTemplate) =>
  clamp(0.3 * (c.traits.execution / 100) + 0.2 * (c.traits.communication / 100) + 0.2 * (t.moat / 100) + 0.3 * clamp(c.fin.growth, 0, 1), 0, 1);
