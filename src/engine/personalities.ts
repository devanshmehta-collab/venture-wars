import type { PersonalityId, Traits } from './types';
import { derive } from './rng';
import { clamp } from './finance';

type T = [number, number, number, number, number, number, number, number, number, number];
const k: (keyof Traits)[] = ['honesty', 'communication', 'intelligence', 'execution', 'discipline', 'riskTolerance', 'adaptability', 'negotiation', 'emotional', 'ambition'];
const P = (a: T): Traits => Object.fromEntries(k.map((x, i) => [x, a[i]])) as unknown as Traits;

export interface PersonalityMeta {
  id: PersonalityId; label: string; blurb: string; base: Traits;
  /** fraction of ask valuation the founder needs (reservation), patience (round tolerance), cash-hunger */
  reservation: number; stubborn: number; strategicLove: number;
}
export const PERSONALITIES: Record<PersonalityId, PersonalityMeta> = {
  visionary: { id: 'visionary', label: 'Overconfident Visionary', blurb: 'Sees a trillion-rupee future. Rarely sees the spreadsheet.', base: P([55, 80, 70, 45, 35, 90, 45, 60, 40, 95]), reservation: 0.85, stubborn: 0.6, strategicLove: 0.3 },
  desperate: { id: 'desperate', label: 'Desperate Founder', blurb: 'Running out of road. Will say yes to almost anything.', base: P([60, 55, 55, 50, 40, 60, 55, 30, 50, 60]), reservation: 0.5, stubborn: 0.1, strategicLove: 0.3 },
  serial: { id: 'serial', label: 'Serial Entrepreneur', blurb: 'Third company. Has seen every trick in the book.', base: P([75, 75, 80, 85, 75, 60, 80, 80, 70, 75]), reservation: 0.8, stubborn: 0.5, strategicLove: 0.6 },
  naive: { id: 'naive', label: 'First-Time Founder', blurb: 'Brilliant instincts, little financial training.', base: P([75, 60, 55, 55, 25, 55, 60, 35, 55, 65]), reservation: 0.62, stubborn: 0.25, strategicLove: 0.5 },
  aggressive: { id: 'aggressive', label: 'Aggressive Negotiator', blurb: 'Treats every conversation as a hostile takeover.', base: P([50, 70, 65, 65, 55, 70, 55, 90, 35, 85]), reservation: 0.92, stubborn: 0.8, strategicLove: 0.2 },
  technical: { id: 'technical', label: 'Technical Genius', blurb: 'Builds extraordinary products. Cannot sell them.', base: P([80, 40, 90, 60, 50, 50, 60, 25, 40, 55]), reservation: 0.7, stubborn: 0.3, strategicLove: 0.7 },
  honest: { id: 'honest', label: 'Honest & Transparent', blurb: 'Tells you the bad news before you ask.', base: P([95, 70, 65, 65, 70, 45, 65, 50, 75, 55]), reservation: 0.78, stubborn: 0.4, strategicLove: 0.5 },
  charismatic: { id: 'charismatic', label: 'Charismatic Storyteller', blurb: 'Could sell sand in a desert. Check the numbers twice.', base: P([45, 95, 60, 50, 40, 65, 60, 70, 70, 75]), reservation: 0.85, stubborn: 0.45, strategicLove: 0.3 },
  bootstrapper: { id: 'bootstrapper', label: 'Bootstrapped Operator', blurb: 'Every rupee counts. Suspicious of dilution.', base: P([85, 50, 65, 75, 90, 25, 55, 45, 55, 45]), reservation: 0.72, stubborn: 0.5, strategicLove: 0.4 },
  unrealistic: { id: 'unrealistic', label: 'Unrealistic Valuation Hawk', blurb: 'Read one headline about a unicorn and never recovered.', base: P([55, 60, 55, 50, 40, 65, 40, 60, 35, 80]), reservation: 0.95, stubborn: 0.9, strategicLove: 0.2 },
};

export function makeTraits(id: string, seed: number, p: PersonalityId, tweak?: Partial<Traits>): Traits {
  const r = derive(seed, 'traits', id);
  const base = PERSONALITIES[p].base;
  const t = { ...base } as Traits;
  for (const key of k) t[key] = clamp(Math.round(base[key] + r.gauss(0, 7)), 5, 98);
  return { ...t, ...tweak };
}
