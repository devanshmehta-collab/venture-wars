import type { Industry, Market, NewsItem } from './types';
import { Rng } from './rng';
import { INDUSTRIES, INDUSTRY_LIST } from './data/industries';
import { PHASE_PARAMS } from './valuation';
import { clamp } from './finance';

const TRANS: Record<Market['phase'], Partial<Record<Market['phase'], number>>> = {
  bull: { bull: 0.5, boom: 0.15, bear: 0.3, recession: 0.05 },
  boom: { bull: 0.4, boom: 0.25, bear: 0.3, recession: 0.05 },
  bear: { bear: 0.35, recession: 0.2, recovery: 0.3, bull: 0.15 },
  recession: { recession: 0.3, recovery: 0.6, bear: 0.1 },
  recovery: { recovery: 0.3, bull: 0.45, boom: 0.1, bear: 0.15 },
};

function trendFor(prev: Record<Industry, number> | null, phase: Market['phase'], rate: number, rng: Rng): Record<Industry, number> {
  const p = PHASE_PARAMS[phase];
  const out = {} as Record<Industry, number>;
  for (const m of INDUSTRY_LIST) {
    const pt = prev ? prev[m.id] : 0;
    const phaseEffect = (p.demand - 1) * 3 * m.beta + (phase === 'boom' || phase === 'bull' ? (m.emerging ? 0.15 : 0) : m.emerging ? -0.1 : 0.05);
    const rateEffect = -(rate - 6) * 0.08 * m.rateBeta;
    out[m.id] = clamp(0.5 * pt + phaseEffect + rateEffect + rng.gauss(0, 0.28), -1, 1);
  }
  return out;
}

export function initMarket(rng: Rng, year = 1): Market {
  const phase = rng.weighted(['bull', 'recovery', 'bear', 'boom'] as Market['phase'][], (p) => (({ bull: 3, recovery: 3, bear: 2, boom: 1, recession: 0 } as Record<string, number>)[p]))!;
  const rate = clamp(5.5 + rng.gauss(0, 0.8), 4, 9);
  const p = PHASE_PARAMS[phase];
  return { year, phase, rate, demand: p.demand + rng.gauss(0, 0.03), funding: clamp(p.funding + rng.gauss(0, 0.05), 0.15, 1), inflation: clamp(5 + rng.gauss(0, 1), 2, 9), trend: trendFor(null, phase, rate, rng), shocks: [] };
}

export function nextMarket(prev: Market, rng: Rng, volatility: number): Market {
  const row = TRANS[prev.phase];
  const keys = Object.keys(row) as Market['phase'][];
  // higher volatility pushes the regime to change more often
  const phase = rng.chance(0.15 * volatility) ? rng.pick(keys) : rng.weighted(keys, (k) => row[k] ?? 0)!;
  const p = PHASE_PARAMS[phase];
  const rateDrift = phase === 'recession' ? -0.7 : phase === 'boom' ? 0.5 : phase === 'bear' ? 0.2 : 0;
  const rate = clamp(prev.rate + rateDrift + rng.gauss(0, 0.45 * volatility), 3.5, 10);
  const inflation = clamp(prev.inflation + (phase === 'boom' ? 0.6 : phase === 'recession' ? -0.8 : 0) + rng.gauss(0, 0.6 * volatility), 1.5, 10);
  return {
    year: prev.year + 1, phase, rate, inflation,
    demand: clamp(p.demand + rng.gauss(0, 0.035 * volatility) - (inflation - 5) * 0.008, 0.6, 1.35),
    funding: clamp(p.funding + rng.gauss(0, 0.06 * volatility), 0.1, 1),
    trend: trendFor(prev.trend, phase, rate, rng), shocks: [],
  };
}

/** Headlines are generated from real simulation deltas. */
export function marketNews(prev: Market | null, m: Market, year: number): NewsItem[] {
  const n: NewsItem[] = [];
  const add = (headline: string, tone: NewsItem['tone'], industry?: Industry, kind: NewsItem['kind'] = 'macro') => n.push({ year, headline, tone, industry, kind });
  const L = PHASE_PARAMS[m.phase].label;
  if (!prev || prev.phase !== m.phase) {
    const t: Record<Market['phase'], string> = {
      boom: 'Economy roars: growth forecasts revised sharply upward across sectors.',
      bull: 'Markets rally as risk appetite returns to private markets.',
      recovery: 'Green shoots: economy exits downturn, but investors stay cautious.',
      bear: 'Sentiment sours: valuations reset as growth cools.',
      recession: 'Recession deepens: consumers retrench, funding rounds postponed.',
    };
    add(`${L}: ${t[m.phase]}`, m.phase === 'bear' || m.phase === 'recession' ? 'down' : 'up');
  } else add(`${L} continues; analysts see conditions steady.`, 'flat');
  if (prev && m.rate - prev.rate >= 0.5) add(`Central bank tightens: policy rate rises to ${m.rate.toFixed(1)}%, pressuring leveraged and rate-sensitive firms.`, 'down');
  if (prev && prev.rate - m.rate >= 0.5) add(`Rate cut brings policy rate to ${m.rate.toFixed(1)}%; real estate and lenders cheer.`, 'up');
  if (m.demand < 0.9 || m.inflation > 7) add(`Consumer spending slows as inflation reaches ${m.inflation.toFixed(1)}%.`, 'down');
  else if (m.demand > 1.1) add('Consumer demand surges; retail and travel report record bookings.', 'up');
  if (m.funding < 0.35) add('Venture funding dries up: term sheets shrink and down rounds spread.', 'down');
  else if (m.funding > 0.8) add('Capital is abundant: investors compete aggressively for the best founders.', 'up');
  const sorted = INDUSTRY_LIST.slice().sort((a, b) => m.trend[b.id] - m.trend[a.id]);
  for (const s of sorted.slice(0, 2)) if (m.trend[s.id] > 0.35) add(s.id === 'ai' ? 'Investor appetite for AI startups reaches new highs.' : `${s.label} is the market's hot sector: sentiment and multiples climb.`, 'up', s.id, 'sector');
  for (const s of sorted.slice(-2)) if (m.trend[s.id] < -0.35) add(`${s.label} faces headwinds as sentiment sours.`, 'down', s.id, 'sector');
  if ((m.phase === 'bear' || m.phase === 'recession') && m.trend.luxury > -0.1) add('Luxury goods demand remains resilient despite economic uncertainty.', 'up', 'luxury', 'sector');
  return n;
}

export const growthEffect = (m: Market, ind: Industry) => (m.demand - 1) * INDUSTRIES[ind].beta * 0.9 + m.trend[ind] * 0.09;
