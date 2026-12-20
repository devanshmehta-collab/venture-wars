import type { Company, Industry, Market, Pricing, StartupTemplate } from './types';
import { INDUSTRIES } from './data/industries';
import { clamp } from './finance';

export const PHASE_PARAMS: Record<Market['phase'], { demand: number; funding: number; mult: number; label: string }> = {
  boom: { demand: 1.18, funding: 0.95, mult: 1.35, label: 'High-growth economy' },
  bull: { demand: 1.06, funding: 0.8, mult: 1.15, label: 'Bull market' },
  recovery: { demand: 1.0, funding: 0.6, mult: 0.95, label: 'Recovery' },
  bear: { demand: 0.94, funding: 0.45, mult: 0.8, label: 'Bear market' },
  recession: { demand: 0.8, funding: 0.28, mult: 0.62, label: 'Recession' },
};

export function neutralMarket(year = 1): Market {
  const trend = Object.fromEntries(Object.keys(INDUSTRIES).map((k) => [k, 0])) as Record<Industry, number>;
  return { year, phase: 'recovery', rate: 6, demand: 1, funding: 0.6, inflation: 5, trend, shocks: [] };
}

export function envMult(m: Market, ind: Industry): number {
  const p = PHASE_PARAMS[m.phase];
  const rateAdj = 1 - (m.rate - 6) * 0.05 * INDUSTRIES[ind].rateBeta;
  return clamp(p.mult * (1 + 0.3 * m.trend[ind]) * rateAdj * (0.85 + 0.3 * m.funding), 0.35, 2);
}

type V = Pick<Company, 'fin'> & { moat?: number };
/** Equity value (₹ lakh) of a private company. Never negative; independent of hidden destiny. */
export function equityValue(c: V, t: StartupTemplate, m: Market, moatOverride?: number): number {
  const meta = INDUSTRIES[t.industry];
  const { revenue, growth, gm, profit, cash, debt } = c.fin;
  const moat = moatOverride ?? t.moat;
  const g = clamp(growth, -0.5, 3);
  const growthAdj = clamp(0.55 + 1.6 * g, 0.3, 3.5);
  const marginAdj = 1 + clamp((profit / Math.max(revenue, 1)) * 1.5, -0.3, 0.6);
  const qual = 0.8 + 0.3 * (moat / 100) + 0.15 * (t.retention - 0.5);
  const revEV = revenue * meta.mult * growthAdj * marginAdj * qual;
  const earnEV = profit > 0 ? profit * (8 + 14 * clamp(g, 0, 1)) : 0;
  const optionFloor = meta.opt * (0.4 + moat / 100) * 0.6;
  const ev = Math.max(revEV, earnEV, optionFloor) * envMult(m, t.industry);
  const eq = ev + cash * 0.6 - debt;
  return Math.max(eq, 0.12 * revenue + 8);
}

export const PRICING_FACTOR: Record<Pricing, number> = { cheap: 0.75, fair: 1.0, rich: 1.48, absurd: 2.4 };
export const roundEq = (e: number) => Math.round(e * 200) / 200; // nearest 0.5%
