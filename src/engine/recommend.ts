import type { Company, GameState, Offer, Perk, Room, StartupTemplate } from './types';
import { askPost, gutRead, offerPost } from './negotiation';
import { ARCHETYPES, RIVAL_BY_ID } from './data/investors';
import { clamp, fmtMoney, r2 } from './finance';
import { PLAYER } from './ledger';
import { tpl } from './company';
import { jointAnswer } from './rivals';

export interface Rec {
  id: string; kind: 'ask' | 'better' | 'aggressive' | 'beat' | 'partner';
  label: string; sub: string; offer: Offer; gut: 'strong' | 'even' | 'long'; enabled: boolean; why?: string; rival?: string;
}

/** Perks the player naturally brings, from their archetype and the business. */
export function playerPerks(s: GameState, t: StartupTemplate): Perk[] {
  const a = s.archetype;
  const phys = ['retail', 'hardware'].includes(t.kind);
  if (a === 'strategic') return phys ? ['distribution', 'network'] : ['mentorship', 'network'];
  if (a === 'growth') return ['network'];
  if (a === 'value') return ['board'];
  return ['mentorship'];
}

/** Equity for a target post-money, rounded DOWN to 0.25% so the implied valuation never falls below the target. */
const eq = (amount: number, post: number) => clamp(Math.floor((amount / post) * 400 + 1e-9) / 400, 0.0025, 0.49);
const desc = (c: Company, o: Offer) => {
  const post = offerPost(o);
  const d = post / askPost(c) - 1;
  return `${fmtMoney(o.amount)} for ${(o.equity * 100).toFixed(2).replace(/\.?0+$/, '')}% · values it at ${fmtMoney(post)}${Math.abs(d) < 0.005 ? '' : ` (${d > 0 ? '+' : ''}${(d * 100).toFixed(0)}% vs ask)`}`;
};

/** Offer structures for the decision stage, computed from the live room, cash, rivals and archetype. */
export function recommend(s: GameState): Rec[] {
  const room = s.room;
  if (!room || room.stage !== 'negotiate') return [];
  const c = s.companies[room.startupId];
  const t = tpl(room.startupId);
  const cash = s.investors[PLAYER].cash;
  const askP = askPost(c);
  const perks = playerPerks(s, t);
  const recs: Rec[] = [];
  const mk = (id: string, kind: Rec['kind'], label: string, o: Offer, enabled: boolean, why?: string, rival?: string): void => {
    recs.push({ id, kind, label, sub: desc(c, o), offer: o, gut: gutRead(s, room, c, t, o), enabled, why, rival });
  };
  const amount = c.ask.amount;
  const afford = cash + 1e-9 >= amount;
  const base = (post: number, extra: Perk[] = []): Offer => ({ by: PLAYER, amount: r2(Math.min(amount, cash)), equity: eq(Math.min(amount, cash), post), perks: extra });
  mk('ask', 'ask', 'Accept the ask', { by: PLAYER, amount, equity: c.ask.equity, perks: [] }, afford, afford ? undefined : `You need ${fmtMoney(amount)}; you have ${fmtMoney(cash)}.`);
  const better = base(askP * 0.86, perks);
  mk('better', 'better', 'Make a better offer', better, cash > 5, cash > 5 ? undefined : 'Not enough capital.');
  const aggressive = base(askP * 0.64);
  mk('aggressive', 'aggressive', 'Negotiate aggressively', aggressive, cash > 5, cash > 5 ? undefined : 'Not enough capital.');
  // beat the strongest standing rival offer
  const standing = Object.entries(room.offers).filter(([id, o]) => id !== PLAYER && o && !o.partners).map(([id, o]) => ({ id, o: o as Offer })).sort((a, b) => offerPost(b.o) - offerPost(a.o));
  const top = standing[0];
  if (top && top.o.amount <= cash + 1e-9) {
    const o: Offer = { by: PLAYER, amount: top.o.amount, equity: eq(top.o.amount, offerPost(top.o) * 1.03), perks: Array.from(new Set([...top.o.perks, ...perks])).slice(0, 3) as Perk[] };
    mk(`beat:${top.id}`, 'beat', `Beat ${RIVAL_BY_ID[top.id].name.split(' ')[0]}`, o, true, undefined, top.id);
  }
  // partner
  const partners: { id: string; offer: Offer; ok: boolean; why?: string }[] = [];
  if (room.joint) partners.push({ id: room.joint.by, offer: { ...room.joint, by: PLAYER }, ok: true });
  else if (!room.exclusive) {
    const cand = Object.keys(room.plans).filter((id) => !room.plans[id].withdrawn && (room.plans[id].in || room.plans[id].conviction > 0.35)).sort((a, b) => room.plans[b].conviction - room.plans[a].conviction)[0];
    if (cand) {
      const j = jointAnswer(s, room, c, cand);
      const share = 0.6;
      const o: Offer = { by: PLAYER, amount, equity: eq(amount, askP * 0.95), perks, partners: [{ id: PLAYER, share }, { id: cand, share: 1 - share }] };
      partners.push({ id: cand, offer: o, ok: j.ok && cash + 1e-9 >= amount * share, why: j.ok ? (cash + 1e-9 >= amount * share ? undefined : 'You cannot afford your share.') : j.reason });
    }
  }
  for (const p of partners) mk(`partner:${p.id}`, 'partner', `Partner with ${RIVAL_BY_ID[p.id].name.split(' ')[0]}`, p.offer, p.ok, p.why, p.id);
  return recs;
}

export const isExpiring = (room: Room) => room.round >= room.maxRounds;
