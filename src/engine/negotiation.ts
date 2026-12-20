import type { Company, Difficulty, GameState, Offer, Perk, Room, StartupTemplate } from './types';
import { PERSONALITIES } from './personalities';
import { ARCHETYPES, RIVAL_BY_ID } from './data/investors';
import { runwayMonths } from './company';
import { clamp, r2 } from './finance';
import { INDUSTRIES } from './data/industries';
import { VOICES } from './data/voices';

export const MAX_ROUNDS: Record<Difficulty, number> = { beginner: 5, professional: 4, ruthless: 3 };
const DIFF_RES: Record<Difficulty, number> = { beginner: -0.06, professional: 0, ruthless: 0.06 };
const DIFF_THETA: Record<Difficulty, number> = { beginner: -0.06, professional: 0, ruthless: 0.07 };

export const askPost = (c: Company) => c.ask.amount / c.ask.equity;
export const offerPost = (o: Pick<Offer, 'amount' | 'equity'>) => o.amount / o.equity;

/** Perk weights: what each perk is worth to a founder, scaled by their personality. */
function perkValue(p: Perk, t: StartupTemplate, c: Company): number {
  const phys = ['retail', 'hardware'].includes(t.kind);
  const base: Record<Perk, number> = { distribution: phys ? 0.1 : 0.04, mentorship: 0.05, network: 0.05, board: 0.0, followon: 0.06 };
  let v = base[p];
  if (p === 'mentorship' && ['naive', 'technical'].includes(t.personality)) v += 0.06;
  if (p === 'board') v += ['serial', 'honest'].includes(t.personality) ? 0.03 : ['aggressive', 'bootstrapper', 'unrealistic'].includes(t.personality) ? -0.06 : 0;
  if (p === 'followon') v += runwayMonths(c) < 12 ? 0.06 : 0;
  return v;
}

/** How attractive an investor is to this founder (excluding price). Roughly -0.3 .. +0.6 */
export function investorScore(s: GameState, id: string, t: StartupTemplate, c: Company, perks: Perk[], room: Room | null): number {
  const inv = s.investors[id];
  const rep = (inv.reputation - 50) / 100;
  let exp = 0;
  if (id === 'player') {
    exp = (ARCHETYPES[s.archetype].expertise[t.industry] ?? 0) * 0.5;
    if (room?.strategicPitched) exp += 0.06 + (ARCHETYPES[s.archetype].expertise[t.industry] ?? 0) * 0.1;
    const a = ARCHETYPES[s.archetype];
    const growthy = c.fin.growth >= 0.6;
    if (s.archetype === 'growth' && growthy) exp += 0.06;
    if (a.hypePenalty && growthy) exp -= a.hypePenalty;
    if (s.archetype === 'visionary' && !INDUSTRIES[t.industry].emerging) exp -= 0.04;
  } else exp = ((RIVAL_BY_ID[id]?.pref[t.industry] ?? 0.4) - 0.7) * 0.25;
  const mult = id === 'player' && s.archetype === 'strategic' ? 1.35 : 1;
  const pv = perks.reduce((a, p) => a + perkValue(p, t, c), 0) * (0.6 + PERSONALITIES[t.personality].strategicLove) * mult;
  return rep * 0.5 + exp + pv + (rep > 0.2 ? 0.03 : 0);
}

export interface Eval { u: number; v: number; post: number; inv: number }

export function founderTheta(s: GameState, room: Room, t: StartupTemplate): number {
  const p = PERSONALITIES[t.personality];
  return DIFF_THETA[s.difficulty] - Math.min(0.12, 0.025 * (room.round - 1)) + p.stubborn * 0.05 + (room.mood < 35 ? 0.06 : 0);
}

/** Founder utility of an offer. >= theta means acceptable. */
export function evaluateOffer(s: GameState, room: Room, c: Company, t: StartupTemplate, o: Offer): Eval {
  const p = PERSONALITIES[t.personality];
  const tr = c.traits;
  const res0 = p.reservation + DIFF_RES[s.difficulty] + (tr.negotiation - 50) / 500;
  const rw = runwayMonths(c);
  const desperation = clamp((9 - rw) / 9, 0, 1) * 0.8 + (t.personality === 'desperate' ? 0.25 : 0);
  const res = clamp(res0 * (1 - 0.25 * clamp(desperation, 0, 1)), 0.3, 1.05);
  const aPost = askPost(c);
  const post = offerPost(o);
  const v = post / aPost;
  const partners = o.partners?.length ? o.partners : [{ id: o.by, share: 1 }];
  const inv = partners.reduce((a, pt) => a + pt.share * investorScore(s, pt.id, t, c, o.perks, room), 0);
  const ratio = o.amount / c.ask.amount;
  const amountTerm = ratio < 1 ? 0.8 * Math.log(Math.max(ratio, 0.05)) : 0.25 * Math.log(Math.min(ratio, 1.6));
  const control = -2 * Math.max(0, o.equity - 0.25) - 0.6 * Math.max(0, o.equity / c.ask.equity / 1.8 - 1);
  const u = Math.log(v / res) + inv * 0.9 + amountTerm + control + (room.mood - 50) / 600;
  return { u, v, post, inv };
}

const round025 = (x: number) => Math.round(x * 400) / 400;

/** The founder's counter: the highest equity (for the offered amount) that the founder would still accept, plus a negotiating cushion. */
export function founderCounter(s: GameState, room: Room, c: Company, t: StartupTemplate, o: Offer, target: number): Offer | null {
  const minEq = c.ask.equity * 0.85; // a founder never demands more than ~118% of their own ask valuation
  const amount = o.amount < 0.7 * c.ask.amount ? c.ask.amount : o.amount;
  const test = (e: number) => evaluateOffer(s, room, c, t, { ...o, amount, equity: e }).u;
  let lo = 0.005, hi = Math.min(0.49, Math.max(o.equity, 0.05));
  if (test(lo) < target) return null;
  if (test(hi) >= target) return { ...o, amount, equity: round025(hi), by: 'player' };
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (test(mid) >= target) lo = mid; else hi = mid;
  }
  const cushion = 1 - 0.07 * (0.4 + c.traits.negotiation / 100);
  const eq = round025(lo * cushion);
  if (eq < minEq * (amount / c.ask.amount)) return null;
  if (eq >= o.equity - 1e-9 && amount === o.amount) return null;
  return { ...o, amount, equity: eq, by: 'player' };
}

export type Verdict =
  | { kind: 'accept'; offer: Offer }
  | { kind: 'counter'; offer: Offer; text: string }
  | { kind: 'rivalLeads'; by: string; counter: Offer | null }
  | { kind: 'reject'; text: string; leave: boolean };

export type LineKind = 'counter' | 'reject' | 'accept' | 'absurd' | 'hesitate' | 'pleased' | 'walkout' | 'lostOut';
export const lineFor = (t: StartupTemplate, k: LineKind, pick: number) => {
  const a = VOICES[t.personality][k];
  return a[Math.abs(pick) % a.length];
};

/** Evaluate every standing offer and decide what the founder says to the player. Pure: does not mutate. */
export function founderVerdict(s: GameState, room: Room, c: Company, t: StartupTemplate, playerOffer: Offer): Verdict {
  const theta = founderTheta(s, room, t);
  const pe = evaluateOffer(s, room, c, t, playerOffer);
  let best: { by: string; u: number; offer: Offer } | null = null;
  for (const [id, o] of Object.entries(room.offers)) {
    if (id === 'player' || !o) continue;
    const e = evaluateOffer(s, room, c, t, o);
    if (!best || e.u > best.u) best = { by: id, u: e.u, offer: o };
  }
  const rivalOK = best && best.u >= theta;
  if (pe.u >= theta && (!rivalOK || pe.u >= best!.u - 0.01)) return { kind: 'accept', offer: playerOffer };
  const target = rivalOK ? Math.max(theta, best!.u + 0.015) : theta;
  const counter = founderCounter(s, room, c, t, playerOffer, target);
  if (rivalOK && best!.u > pe.u) return { kind: 'rivalLeads', by: best!.by, counter };
  if (pe.u < theta - 0.55 || !counter) return { kind: 'reject', text: pe.u < theta - 0.55 ? lineFor(t, 'absurd', room.round) : lineFor(t, 'reject', room.round), leave: pe.u < theta - 0.9 };
  return { kind: 'counter', offer: counter, text: lineFor(t, 'counter', room.round) };
}

/** Which offer does the founder take when negotiations end? */
export function founderChoice(s: GameState, room: Room, c: Company, t: StartupTemplate): { by: string; offer: Offer; u: number } | null {
  const theta = founderTheta(s, room, t) + 0.0;
  let best: { by: string; offer: Offer; u: number } | null = null;
  for (const [id, o] of Object.entries(room.offers)) {
    if (!o) continue;
    const e = evaluateOffer(s, room, c, t, o);
    if (e.u >= theta && (!best || e.u > best.u)) best = { by: id, offer: o, u: e.u };
  }
  return best;
}

/** Fair-value ratio shown to the player in Beginner mode (public information only). */
export function analystView(c: Company, t: StartupTemplate): { mult: number; sector: number; label: string; tone: 'good' | 'bad' | 'neutral' } {
  const mult = askPost(c) / Math.max(c.fin.revenue, 1);
  const sector = INDUSTRIES[t.industry].mult * clamp(0.55 + 1.6 * c.fin.growth, 0.3, 3.5);
  const r = mult / sector;
  return { mult, sector, label: r > 1.7 ? 'Looks very expensive for its growth' : r > 1.2 ? 'Priced above sector norms' : r > 0.8 ? 'In line with sector norms' : 'Looks inexpensive for its growth', tone: r > 1.2 ? 'bad' : r > 0.8 ? 'neutral' : 'good' };
}
export const roundEquity = round025;
export { r2 };

/** A coarse intuition about how an offer will land ("gut read"): based on the real evaluation but blurred so it is a hint, not a promise. */
export function gutRead(s: GameState, room: Room, c: Company, t: StartupTemplate, o: Offer): 'strong' | 'even' | 'long' {
  const e = evaluateOffer(s, room, c, t, o);
  const margin = e.u - founderTheta(s, room, t);
  const blur = (((o.amount * 7 + o.equity * 1000 + room.round * 13) % 17) / 17 - 0.5) * 0.16;
  const m = margin + blur;
  return m > 0.08 ? 'strong' : m > -0.12 ? 'even' : 'long';
}
