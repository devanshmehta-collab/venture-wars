import type { GameState } from './types';
import { Rng } from './rng';
import { acceptCounter, acceptFoundersAsk, askQuestion, continueAfterDeal, continueAfterReveal, createGame, makeOffer, resolveEvent, startNegotiation, walkAway, supportCompany, SUPPORT_ACTIONS, type NewGameOptions } from './game';
import { equityValue } from './valuation';
import { tpl, runwayMonths } from './company';
import { PLAYER } from './ledger';
import { askPost } from './negotiation';
import { clamp } from './finance';

export type Policy = 'smart' | 'random' | 'passive' | 'greedy' | 'oracle';

/** Plays a full game headlessly. Used by tests and the balance simulator. */
export function autoplay(opts: NewGameOptions, policy: Policy, maxSteps = 4000, onStep?: (s: GameState) => void): GameState {
  const s = createGame(opts);
  const rng = new Rng((opts.seed ?? 1) + 99);
  let steps = 0;
  while (s.phase !== 'ended' && steps++ < maxSteps) {
    onStep?.(s);
    if (s.phase === 'room') playRoom(s, policy, rng);
    else if (s.phase === 'deal') continueAfterDeal(s);
    else if (s.phase === 'crisis') {
      const p = s.pending[0];
      let idx = 0;
      if (policy === 'random') idx = rng.int(0, p.options.length - 1);
      else if (policy === 'passive') idx = p.options.length - 1;
      else if (policy === 'smart') idx = chooseSmart(s, p);
      let r = resolveEvent(s, p.id, idx);
      if (!r.ok) { // fall back to the free last option
        for (let i = p.options.length - 1; i >= 0 && !r.ok; i--) r = resolveEvent(s, p.id, i);
        if (!r.ok) throw new Error('stuck on ' + p.id + ': ' + r.reason);
      }
    } else if (s.phase === 'reveal') {
      if (policy === 'smart') for (const id of Object.keys(s.companies)) if ((s.companies[id].cap[PLAYER] ?? 0) > 0.03 && s.companies[id].status === 'active') supportCompany(s, id, rng.pick(SUPPORT_ACTIONS).id);
      continueAfterReveal(s);
    }
  }
  return s;
}

function chooseSmart(s: GameState, p: GameState['pending'][number]): number {
  const cash = s.investors[PLAYER].cash;
  if (p.evId === 'cash_crisis') return p.options[0].cost <= cash * 0.5 && p.options[0].cost < 200 ? 0 : 2;
  if (p.evId === 'followon_round') return p.options[0].cost <= cash * 0.3 ? 0 : 2;
  if (p.evId === 'pledge') return 0;
  const idx = p.options.findIndex((o) => o.cost === 0 && o.adv === 0);
  return idx >= 0 ? idx : 0;
}

function playRoom(s: GameState, policy: Policy, rng: Rng): void {
  const room = s.room!;
  const c = s.companies[room.startupId];
  const t = tpl(room.startupId);
  if (policy === 'passive') { walkAway(s); return; }
  if (policy === 'oracle') { startNegotiation(s); if (['rocket', 'solid'].includes(t.destiny) && t.pricing !== 'absurd') acceptFoundersAsk(s); if (s.room?.stage !== 'done') walkAway(s); return; }
  if (policy === 'greedy') { startNegotiation(s); acceptFoundersAsk(s); if (s.room?.stage !== 'done') walkAway(s); return; }
  if (policy === 'random') {
    startNegotiation(s);
    for (let i = 0; i < 6 && s.room?.stage === 'negotiate'; i++) {
      const amt = Math.min(c.ask.amount * rng.range(0.6, 1.4), s.investors[PLAYER].cash);
      if (amt < 5 || rng.chance(0.25)) { walkAway(s); break; }
      const r = makeOffer(s, { by: PLAYER, amount: amt, equity: rng.range(0.03, 0.35), perks: [] });
      if (!r.ok && i > 3) walkAway(s);
    }
    if (s.room?.stage === 'negotiate') walkAway(s);
    return;
  }
  // smart
  const pri = ['copy', 'return', 'cash', 'challenge', 'profit', 'topcust', 'debt', 'valuation'];
  for (const q of pri) if (room.budget > 0 && room.qs.includes(q)) askQuestion(s, q);
  for (const q of room.qs) if (room.budget > 0) askQuestion(s, q);
  const flags = Object.keys(room.revealed).filter((k) => k.startsWith('w')).length;
  const know = (k: keyof typeof room.revealed) => !!room.revealed[k];
  if ((know('moat') && t.moat < 35) || (know('retention') && t.retention < 0.3) || (know('cash') && runwayMonths(c) < 5) || (know('profit') && c.fin.profit < -0.45 * c.fin.revenue)) { walkAway(s); return; }
  const value = equityValue(c, t, s.market);
  const cash = s.investors[PLAYER].cash;
  const runway = runwayMonths(c);
  const priceOK = askPost(c) <= value * 1.45;
  if (cash < c.ask.amount * 0.9 || flags >= 2 || (runway < 5 && !priceOK) || value * 1.0 < askPost(c) * 0.55 || room.suspicion >= 2) { walkAway(s); return; }
  startNegotiation(s);
  const fairPost = value * 0.92;
  let done = false;
  for (let i = 0; i < 5 && !done && s.room?.stage === 'negotiate'; i++) {
    const post = clamp(fairPost * (0.78 + 0.07 * i), 1, 1e9);
    const eq = clamp(c.ask.amount / post, 0.02, 0.4);
    const r = makeOffer(s, { by: PLAYER, amount: c.ask.amount, equity: eq, perks: ['mentorship'] });
    if (!r.ok) break;
    if (s.room?.stage !== 'negotiate') { done = true; break; }
    const ctr = s.room.counter;
    if (ctr && ctr.amount / ctr.equity >= fairPost * 0.85) { acceptCounter(s); done = true; }
  }
  if (s.room?.stage === 'negotiate') walkAway(s);
}
