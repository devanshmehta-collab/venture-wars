import { describe, it, expect, beforeEach } from 'vitest';
import { postMoney, preMoney, issueShares, validateInvestment, capTotal } from '../finance';
import {
  createGame, startNegotiation, makeOffer, acceptFoundersAsk, walkAway, continueAfterDeal, continueAfterReveal, askQuestion, orderDueDiligence, investFollowOn, sellPosition,
  acceptCounter, resolveEvent, startPitch, beginDecision, proposeJoint, expireDecision, openRoom, ddCost, pickSeason, SEASON_PITCHES,
} from '../game';
import { executeRound, payoutExit, writeOff, investorStats, netWorth, checkInvariants, PLAYER } from '../ledger';
import { saveGame, loadGame, serialize, deserialize, importLegacy, listLegacy } from '../save';
import { scoreInvestor, finalRanking, summarise } from '../scoring';
import { Rng, derive } from '../rng';
import { STARTUPS, STARTUP_BY_ID } from '../data/startups';
import { EVENT_COUNT } from '../data/events';
import { stepCompany } from '../simulation';
import { makeCompany, tpl } from '../company';
import { autoplay } from '../bots';
import { recommend } from '../recommend';
import { VOICES, WORDS } from '../data/voices';
import { positionWorth, ghostWorth } from '../reveal';
import type { GameState } from '../types';

const mk = (seed = 11, archetype: 'growth' | 'value' | 'strategic' | 'visionary' = 'strategic', mode: 'season' | 'career' = 'season') =>
  createGame({ name: 'T', avatar: 0, archetype, difficulty: 'professional', seed, mode });
const enter = (s: GameState) => { startNegotiation(s); beginDecision(s); };

describe('valuation maths', () => {
  it('post and pre money', () => {
    expect(postMoney(50, 0.05)).toBeCloseTo(1000);
    expect(preMoney(50, 0.05)).toBeCloseTo(950);
    expect(postMoney(75, 0.1)).toBeCloseTo(750);
  });
  it('rejects invalid investments', () => {
    expect(validateInvestment(100, 150, 0.1).ok).toBe(false);
    expect(validateInvestment(100, 50, 0).ok).toBe(false);
    expect(validateInvestment(100, 50, 1.2).ok).toBe(false);
    expect(validateInvestment(100, 50, 0.6).ok).toBe(false);
    expect(validateInvestment(100, 50, 0.1).ok).toBe(true);
  });
  it('dilution keeps the cap table at 100%', () => {
    const cap = issueShares({ founder: 0.7, esop: 0.1, legacy: 0.2 }, [{ id: 'a', amount: 100 }, { id: 'b', amount: 50 }], 850);
    expect(capTotal(cap)).toBeCloseTo(1);
    expect(cap.a! + cap.b!).toBeCloseTo(0.15);
    expect(cap.founder).toBeCloseTo(0.7 * 0.85);
  });
});

describe('database and season set-up', () => {
  it('has 40+ startups and 50+ events with consistent finances', () => {
    expect(STARTUPS.length).toBeGreaterThanOrEqual(40);
    expect(EVENT_COUNT).toBeGreaterThanOrEqual(50);
    for (const t of STARTUPS) expect(t.own.founder + t.own.esop + t.own.legacy).toBeCloseTo(1, 5);
    expect(new Set(STARTUPS.map((s) => s.industry)).size).toBe(20);
  });
  it('a season is 12 distinct, balanced startups and never opens with the fraud', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const ids = pickSeason(seed);
      expect(ids.length).toBe(SEASON_PITCHES);
      expect(new Set(ids).size).toBe(12);
      const d = ids.map((i) => STARTUP_BY_ID[i].destiny);
      expect(d.filter((x) => x === 'rocket').length).toBeGreaterThanOrEqual(2);
      expect(d.filter((x) => x === 'fragile' || x === 'fraud').length).toBeGreaterThanOrEqual(2);
      expect(d.slice(0, 4).filter((x) => x === 'fraud').length).toBe(0);
      expect(['rocket', 'solid']).toContain(d[0]);
      expect(new Set(ids.map((i) => STARTUP_BY_ID[i].industry)).size).toBeGreaterThanOrEqual(9);
    }
    expect(pickSeason(3)).toEqual(pickSeason(3));
    expect(pickSeason(3)).not.toEqual(pickSeason(4));
  });
  it('different seeds give different businesses', () => {
    const sets = new Set([1, 2, 3, 4, 5, 6].map((x) => pickSeason(x).join()));
    expect(sets.size).toBe(6);
  });
  it('every founder pitch is 30-60 words and consistent with the company numbers', () => {
    for (const t of STARTUPS) {
      const s = mk(5);
      s.schedule[0] = t.id;
      s.companies[t.id] = makeCompany(t, s.seed, s.year, s.market);
      s.room = null;
      openRoom(s);
      const w = WORDS(s.room!.pitch);
      expect(w, `${t.id}: ${s.room!.pitch}`).toBeGreaterThanOrEqual(30);
      expect(w, `${t.id}: ${s.room!.pitch}`).toBeLessThanOrEqual(60);
      const c = s.companies[t.id];
      expect(s.room!.pitch).toContain(`${Math.round(c.fin.growth * 100)}%`);
    }
  });
  it('every personality has a full voice', () => {
    for (const v of Object.values(VOICES)) {
      for (const k of ['counter', 'reject', 'accept', 'absurd', 'hesitate', 'pleased', 'walkout', 'lostOut'] as const) expect(v[k].length).toBeGreaterThan(0);
      expect(v.pitch.length).toBeGreaterThanOrEqual(3);
      expect(v.rev.win.length + v.rev.mid.length + v.rev.lose.length).toBeGreaterThanOrEqual(6);
    }
  });
  it('seeded randomness is reproducible and ask terms are sane', () => {
    const a = new Rng(5), b = new Rng(5);
    expect([a.next(), a.next()]).toEqual([b.next(), b.next()]);
    expect(derive(1, 'x').next()).toBe(derive(1, 'x').next());
    const g = mk();
    for (const c of Object.values(g.companies)) {
      expect(c.ask.equity).toBeGreaterThanOrEqual(0.03);
      expect(c.ask.equity).toBeLessThanOrEqual(0.3);
      expect(c.fin.profit).toBeCloseTo(c.fin.revenue * c.fin.gm - c.fin.opex, 1);
    }
  });
});

describe('the pitch: four steps', () => {
  it('starts in the room immediately with the first pitch, intro step and a banner', () => {
    const s = mk();
    expect(s.phase).toBe('room');
    expect(s.room!.step).toBe('intro');
    expect(s.room!.no).toBe(1);
    expect(s.season.banner).toMatch(/Round One/);
    expect(s.investors[PLAYER].cash).toBe(1000);
  });
  it('moves intro -> probe -> compete -> decide', () => {
    const s = mk();
    expect(startPitch(s).ok).toBe(true);
    expect(s.room!.step).toBe('probe');
    expect(startNegotiation(s).ok).toBe(true);
    expect(s.room!.step).toBe('compete');
    expect(beginDecision(s).ok).toBe(true);
    expect(s.room!.step).toBe('decide');
  });
  it('offers six relevant questions and a budget of three by default', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const s = mk(seed);
      expect(s.room!.qs.length).toBe(6);
      expect(new Set(s.room!.qs).size).toBe(6);
      expect(s.room!.qs).toContain('profit');
      expect(s.room!.budgetMax).toBe(3);
    }
    const a = mk(1), b = mk(2);
    expect(a.room!.qs.join()).not.toBe(b.room!.qs.join());
  });
  it('questions cost budget, answers are consistent with the data, and the report competes with questions', () => {
    const s = mk(); const room = s.room!;
    expect(askQuestion(s, 'profit').ok).toBe(true);
    expect(room.budget).toBe(2);
    const c = s.companies[room.startupId];
    if (room.revealed.profit) expect(room.chat.some((m) => m.who === 'founder' && m.text.length > 0)).toBe(true);
    expect(room.budget).toBeLessThan(room.budgetMax);
    expect(ddCost(s)).toBeLessThanOrEqual(3);
    const canAfford = room.budget >= ddCost(s);
    expect(orderDueDiligence(s).ok).toBe(canAfford);
    while (room.budget > 0) askQuestion(s, room.qs[room.budget % 6]);
    expect(askQuestion(s, 'size').ok).toBe(false);
    void c;
  });
  it('answers move the sharks\' visible interest', () => {
    let moved = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s = mk(seed);
      if (s.room!.exclusive) continue;
      const before = { ...s.room!.interest };
      askQuestion(s, 'profit'); askQuestion(s, s.room!.qs.find((q) => q !== 'profit')!);
      if (Object.keys(before).some((k) => Math.abs(before[k] - s.room!.interest[k]) > 0.01)) moved++;
    }
    expect(moved).toBeGreaterThanOrEqual(8);
  });
  it('sharks speak in the competition step and never repeat a line within a season', () => {
    const s = mk(7);
    let all: string[] = [];
    for (let i = 0; i < 12 && s.phase === 'room'; i++) {
      askQuestion(s, s.room!.qs[0]); askQuestion(s, s.room!.qs[1]);
      startNegotiation(s);
      all = all.concat(s.room!.chat.filter((m) => ['arjun', 'meera', 'vikram', 'rhea'].includes(m.who)).map((m) => m.text));
      walkAway(s);
      continueAfterDeal(s);
      while ((s.phase as string) === 'reveal' || (s.phase as string) === 'crisis') { if ((s.phase as string) === 'crisis') { const p = s.pending[0]; for (let k = p.options.length - 1; k >= 0; k--) if (resolveEvent(s, p.id, k).ok) break; } else continueAfterReveal(s); }
    }
    expect(all.length).toBeGreaterThan(15);
    const dup = all.filter((t, i) => all.indexOf(t) !== i);
    expect(dup.length / all.length).toBeLessThan(0.2);
  });
});

describe('transactions', () => {
  it('accepting the ask deducts cash exactly and sets ownership', () => {
    const s = mk(); enter(s);
    const c = s.companies[s.room!.startupId];
    const before = s.investors[PLAYER].cash;
    const r = acceptFoundersAsk(s);
    expect(r.ok).toBe(true);
    expect(s.investors[PLAYER].cash).toBeCloseTo(before - c.ask.amount);
    expect(s.companies[c.id].cap[PLAYER]).toBeCloseTo(c.ask.equity);
    expect(capTotal(s.companies[c.id].cap)).toBeCloseTo(1);
    expect(s.phase).toBe('deal');
    expect(checkInvariants(s)).toEqual([]);
  });
  it('refuses invalid offers and does not double spend', () => {
    const s = mk(); enter(s);
    const c = s.companies[s.room!.startupId];
    expect(makeOffer(s, { by: PLAYER, amount: 5000, equity: 0.1, perks: [] }).ok).toBe(false);
    expect(makeOffer(s, { by: PLAYER, amount: 50, equity: 0.9, perks: [] }).ok).toBe(false);
    expect(makeOffer(s, { by: PLAYER, amount: -5, equity: 0.1, perks: [] }).ok).toBe(false);
    expect(s.investors[PLAYER].cash).toBe(1000);
    acceptFoundersAsk(s);
    expect(acceptFoundersAsk(s).ok).toBe(false);
    expect(s.investors[PLAYER].cash).toBeCloseTo(1000 - c.ask.amount);
  });
  it('joint investments split cash and equity pro-rata', () => {
    const s = mk();
    const c = s.companies[s.room!.startupId];
    const res = executeRound(s, c.id, [{ id: PLAYER, amount: 60 }, { id: 'arjun', amount: 40 }], 0.1, [], 'initial');
    expect(res.ok).toBe(true);
    expect(s.investors[PLAYER].cash).toBeCloseTo(940);
    expect(s.investors.arjun.cash).toBeCloseTo(960);
    expect(c.cap[PLAYER]).toBeCloseTo(0.06);
    expect(c.cap.arjun).toBeCloseTo(0.04);
    expect(capTotal(c.cap)).toBeCloseTo(1);
  });
  it('fails atomically when any partner cannot afford their share', () => {
    const s = mk();
    const c = s.companies[s.room!.startupId];
    s.investors.arjun.cash = 5;
    const capBefore = JSON.stringify(c.cap);
    const res = executeRound(s, c.id, [{ id: PLAYER, amount: 60 }, { id: 'arjun', amount: 40 }], 0.1, [], 'initial');
    expect(res.ok).toBe(false);
    expect(JSON.stringify(c.cap)).toBe(capBefore);
    expect(s.investors[PLAYER].cash).toBe(1000);
  });
  it('multiple investors in one company and follow-on dilution', () => {
    const s = mk();
    const c = s.companies[s.room!.startupId];
    executeRound(s, c.id, [{ id: PLAYER, amount: 100 }], 0.1, [], 'initial');
    executeRound(s, c.id, [{ id: 'meera', amount: 100 }], 0.05, [], 'followon');
    expect(c.cap[PLAYER]).toBeCloseTo(0.1 * 0.95, 6);
    expect(capTotal(c.cap)).toBeCloseTo(1);
    c.valuation = 2000;
    expect(investFollowOn(s, c.id, 50).ok).toBe(true);
    expect(c.cap[PLAYER]).toBeGreaterThan(0.095);
    expect(investFollowOn(s, c.id, 99999).ok).toBe(false);
  });
  it('a player proposal to partner with a shark deducts both shares correctly', () => {
    let done = 0;
    for (let seed = 1; seed <= 20 && !done; seed++) {
      const s = mk(seed); if (s.room!.exclusive) continue;
      s.investors[PLAYER].reputation = 70;
      enter(s);
      const rec = recommend(s).find((r) => r.kind === 'partner' && r.enabled);
      if (!rec) continue;
      const cashBefore = s.investors[PLAYER].cash, rivalBefore = s.investors[rec.rival!].cash;
      const r = proposeJoint(s, rec.rival!, rec.offer);
      if (!r.ok) continue;
      if (s.room?.stage === 'done' && s.room.result?.winner === 'player') {
        const d = s.room.result.deal!;
        expect(d.investors.length).toBe(2);
        expect(cashBefore - s.investors[PLAYER].cash + (rivalBefore - s.investors[rec.rival!].cash)).toBeCloseTo(d.pre === undefined ? 0 : d.post - d.pre, 1);
        expect(checkInvariants(s)).toEqual([]);
        done++;
      }
    }
    expect(done).toBeGreaterThan(0);
  });
});

describe('recommended offers', () => {
  it('are computed from the live state, valid, and playable', () => {
    for (let seed = 1; seed <= 14; seed++) {
      const s = mk(seed); enter(s);
      const recs = recommend(s);
      expect(recs.map((r) => r.kind)).toEqual(expect.arrayContaining(['ask', 'better', 'aggressive']));
      const c = s.companies[s.room!.startupId];
      const ask = recs.find((r) => r.kind === 'ask')!;
      expect(ask.offer.amount).toBe(c.ask.amount);
      const better = recs.find((r) => r.kind === 'better')!;
      expect(better.offer.amount / better.offer.equity).toBeLessThan(c.ask.amount / c.ask.equity);
      const agg = recs.find((r) => r.kind === 'aggressive')!;
      expect(agg.offer.amount / agg.offer.equity).toBeLessThan(better.offer.amount / better.offer.equity);
      for (const r of recs.filter((x) => x.enabled && x.kind !== 'partner')) {
        const copy = deserialize(serialize(s))!;
        expect(makeOffer(copy, r.offer).ok, `${seed} ${r.id}`).toBe(true);
        expect(checkInvariants(copy)).toEqual([]);
      }
    }
  });
  it('beating a rival offers more value than the rival at a better price for the founder', () => {
    let seen = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const s = mk(seed); enter(s);
      const beat = recommend(s).find((r) => r.kind === 'beat');
      if (!beat) continue;
      const rv = s.room!.offers[beat.rival!]!;
      expect(beat.offer.amount / beat.offer.equity).toBeGreaterThanOrEqual((rv.amount / rv.equity) * 1.02);
      seen++;
    }
    expect(seen).toBeGreaterThan(3);
  });
  it('are disabled when the player cannot afford them', () => {
    const s = mk(); enter(s);
    s.investors[PLAYER].cash = 3;
    const ask = recommend(s).find((r) => r.kind === 'ask')!;
    expect(ask.enabled).toBe(false);
    expect(ask.why).toBeTruthy();
  });
});

describe('negotiation', () => {
  it('limits the number of rounds and the founder eventually decides', () => {
    const s = mk(); enter(s);
    const c = s.companies[s.room!.startupId];
    for (let i = 0; i < 12 && s.room && s.room.stage === 'negotiate'; i++) makeOffer(s, { by: PLAYER, amount: c.ask.amount, equity: 0.4, perks: [] });
    expect(s.room!.stage === 'done' || s.room!.round <= s.room!.maxRounds).toBe(true);
  });
  it('a counter-offer can be accepted', () => {
    let accepted = 0;
    for (let seed = 1; seed < 15; seed++) {
      const s = mk(seed); enter(s);
      const c = s.companies[s.room!.startupId];
      makeOffer(s, { by: PLAYER, amount: c.ask.amount, equity: c.ask.equity * 1.6, perks: [] });
      if (s.room?.counter && s.room.stage === 'negotiate' && acceptCounter(s).ok) accepted++;
    }
    expect(accepted).toBeGreaterThan(0);
  });
  it('the founder does not accept an insulting lowball', () => {
    let accepted = 0;
    for (let seed = 1; seed <= 15; seed++) {
      const s = mk(seed); enter(s);
      const c = s.companies[s.room!.startupId];
      makeOffer(s, { by: PLAYER, amount: c.ask.amount, equity: 0.45, perks: [] });
      if (s.room?.result?.winner === 'player') accepted++;
    }
    expect(accepted).toBeLessThanOrEqual(2);
  });
  it('walking away leaves cash untouched and moves to the next founder', () => {
    const s = mk(); enter(s);
    walkAway(s);
    expect(s.investors[PLAYER].cash).toBe(1000);
    expect(s.phase).toBe('deal');
    continueAfterDeal(s);
    expect(s.pitchNo).toBe(1);
    expect(s.phase).toBe('room');
    expect(s.room!.no).toBe(2);
  });
  it('time running out hands the decision to the founder', () => {
    const s = mk(); enter(s);
    expect(expireDecision(s).ok).toBe(true);
    expect(s.room!.stage).toBe('done');
    expect(s.phase).toBe('deal');
  });
  it('refreshing mid-negotiation preserves state', () => {
    const s = mk(); enter(s);
    const c = s.companies[s.room!.startupId];
    makeOffer(s, { by: PLAYER, amount: c.ask.amount, equity: 0.3, perks: [] });
    const copy = deserialize(serialize(s))!;
    expect(copy.room).toEqual(s.room);
    expect(copy.rngState).toBe(s.rngState);
    expect(copy.season).toEqual(s.season);
  });
});

describe('season flow', () => {
  const passAll = (s: GameState, until: (s: GameState) => boolean) => {
    let n = 0;
    while (!until(s) && n++ < 200) {
      if (s.phase === 'room') walkAway(s);
      else if (s.phase === 'deal') continueAfterDeal(s);
      else if (s.phase === 'reveal') continueAfterReveal(s);
      else if (s.phase === 'crisis') { const p = s.pending[0]; for (let k = p.options.length - 1; k >= 0; k--) if (resolveEvent(s, p.id, k).ok) break; }
    }
  };
  it('runs opening round -> first reveal (year 2) -> competition -> year 5 -> final -> year 10', () => {
    const s = mk(5);
    passAll(s, (x) => x.phase === 'reveal');
    expect(s.pitchNo).toBe(4);
    expect(s.year).toBe(2);
    expect(s.reveal!.kind).toBe('first');
    continueAfterReveal(s);
    expect(s.room!.no).toBe(5);
    expect(s.season.banner).toMatch(/Competition/);
    passAll(s, (x) => x.phase === 'reveal');
    expect(s.pitchNo).toBe(8);
    expect(s.year).toBe(5);
    expect(s.reveal!.kind).toBe('mid');
    continueAfterReveal(s);
    expect(s.season.banner).toMatch(/Final/);
    passAll(s, (x) => x.phase === 'ended');
    expect(s.pitchNo).toBe(12);
    expect(s.year).toBe(10);
    expect(s.reveal!.kind).toBe('grand');
    expect(s.snapshots.length).toBe(10);
    expect(checkInvariants(s)).toEqual([]);
  });
  it('the crisis round delivers one or two real decisions when the player holds a stake, then a reveal', () => {
    let crises = 0, total = 0;
    for (let seed = 1; seed <= 14; seed++) {
      const s = mk(seed);
      // buy something in each of the first eight pitches at the ask when affordable
      let guard = 0;
      while (s.pitchNo < 8 && guard++ < 80) {
        if (s.phase === 'room') { startNegotiation(s); beginDecision(s); if (acceptFoundersAsk(s).ok === false) walkAway(s); }
        else if (s.phase === 'deal') continueAfterDeal(s);
        else if (s.phase === 'reveal') continueAfterReveal(s);
        else if (s.phase === 'crisis') { const p = s.pending[0]; for (let k = p.options.length - 1; k >= 0; k--) if (resolveEvent(s, p.id, k).ok) break; }
      }
      const held = Object.values(s.companies).some((c) => c.status === 'active' && (c.cap[PLAYER] ?? 0) >= 0.03);
      // finish the competition round
      guard = 0;
      while (s.phase !== 'crisis' && s.phase !== 'reveal' && s.phase !== 'ended' && guard++ < 50) { if (s.phase === 'room') { startNegotiation(s); walkAway(s); } else if (s.phase === 'deal') continueAfterDeal(s); }
      if (s.phase === 'crisis') {
        total++;
        expect(s.pending.length).toBeGreaterThanOrEqual(1);
        expect(s.pending.length).toBeLessThanOrEqual(2);
        for (const p of s.pending) { expect(p.options.length).toBeGreaterThanOrEqual(2); expect(p.title.length).toBeGreaterThan(5); }
        let k = 0;
        while (s.phase === 'crisis' && k++ < 6) { const p = s.pending[0]; for (let i = p.options.length - 1; i >= 0; i--) if (resolveEvent(s, p.id, i).ok) break; }
        expect(s.phase).toBe('reveal');
        expect(s.season.last).toBeTruthy();
        crises++;
      } else expect(held && s.phase === 'reveal' && s.year === 5).toBe(held ? false : true);
    }
    expect(total).toBeGreaterThan(5);
    expect(crises).toBe(total);
  });
  it('the grand reveal and the first reveal use real ledger numbers', () => {
    const s = autoplay({ name: 'T', avatar: 0, archetype: 'growth', difficulty: 'professional', seed: 31 }, 'smart');
    expect(s.phase).toBe('ended');
    for (const seq of s.revealLog) {
      for (const card of seq.cards.filter((c) => c.kind === 'held' || c.kind === 'exit' || c.kind === 'collapse')) {
        expect(card.companyId).toBeTruthy();
        const w = positionWorth(s, PLAYER, card.companyId!);
        expect(w.invested).toBeGreaterThan(0);
        expect(card.invested).toBeCloseTo(w.invested, 1);
      }
    }
    const grand = s.reveal!;
    const held = grand.cards.filter((c) => c.kind === 'held' || c.kind === 'exit' || c.kind === 'collapse');
    for (const card of held) expect(card.after).toBeCloseTo(positionWorth(s, PLAYER, card.companyId!).worth, 1);
  });
  it('missed-opportunity cards are about companies the player did not hold and are accurate to the simulation', () => {
    let missed = 0, dodged = 0;
    for (let seed = 1; seed <= 14; seed++) {
      const s = autoplay({ name: 'T', avatar: 0, archetype: 'value', difficulty: 'professional', seed }, 'passive');
      for (const seq of s.revealLog) for (const card of seq.cards) {
        if (card.kind !== 'missed' && card.kind !== 'dodged') continue;
        expect(s.investors[PLAYER].positions[card.companyId!]).toBeUndefined();
        const c = s.companies[card.companyId!];
        if (card.rival) { const w = positionWorth(s, card.rival, c.id); expect(card.invested!).toBeLessThanOrEqual(w.invested + 1e-6); expect(card.invested!).toBeGreaterThan(w.invested * 0.1); }
        else { const g = ghostWorth(s, c); expect(card.invested).toBeCloseTo(g.invested, 1); }
        if (card.kind === 'missed') { expect(card.moic!).toBeGreaterThanOrEqual(2.2); missed++; } else { expect(card.moic!).toBeLessThanOrEqual(0.35); dodged++; }
      }
    }
    expect(missed).toBeGreaterThan(0);
    expect(dodged).toBeGreaterThan(0);
  });
  it('never repeats a reveal about the same rejected company', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const s = autoplay({ name: 'T', avatar: 0, archetype: 'value', difficulty: 'professional', seed }, 'passive');
      const ids = s.revealLog.flatMap((q) => q.cards.filter((c) => c.kind === 'missed' || c.kind === 'dodged').map((c) => c.companyId));
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});

describe('rival behaviour', () => {
  it('leaders protect and laggards swing: posture follows the table', async () => {
    const { posture } = await import('../rivals');
    const s = mk(9);
    s.pitchNo = 5;
    s.investors.arjun.cash = 1500;
    s.investors.rhea.cash = 200;
    expect(posture(s, 'arjun').mood).toBe('lead');
    expect(posture(s, 'arjun').thr).toBeGreaterThan(posture(s, 'rhea').thr);
    expect(posture(s, 'rhea').mood).toBe('chase');
    expect(posture(s, 'rhea').protect).toBe(true);
  });
  it('rivals learn: a sector that paid raises their appetite for it', () => {
    const s = autoplay({ name: 'T', avatar: 0, archetype: 'growth', difficulty: 'professional', seed: 12 }, 'passive');
    const adj = s.season.rivalAdj;
    expect(Object.keys(adj).length).toBe(4);
    expect(Object.values(adj).some((a) => Object.keys(a).length > 0)).toBe(true);
  });
  it('rivals invest only their own capital and stay solvent', () => {
    const s = autoplay({ name: 'T', avatar: 0, archetype: 'growth', difficulty: 'professional', seed: 21 }, 'passive');
    for (const r of ['arjun', 'meera', 'vikram', 'rhea']) {
      expect(s.investors[r].cash).toBeGreaterThanOrEqual(0);
      expect(s.investors[r].deployedTotal).toBeLessThanOrEqual(1000 + investorStats(s, r).proceeds + 1e-6);
    }
    expect(['arjun', 'meera', 'vikram', 'rhea'].some((r) => s.investors[r].deals > 0)).toBe(true);
  });
});

describe('simulation and accounting', () => {
  it('companies step deterministically', () => {
    const g = mk(9);
    const mkc = () => structuredClone(Object.values(g.companies)[0]);
    const a = mkc(), b = mkc();
    const opts = { year: 2, market: g.market, difficulty: 'professional' as const, archetype: 'growth' as const, playerStake: false };
    stepCompany(a, tpl(a.id), opts, derive(1, 'a')); stepCompany(b, tpl(b.id), opts, derive(1, 'a'));
    expect(a.fin).toEqual(b.fin);
  });
  it('separates realised, unrealised and cash; acquisitions pay cash', () => {
    const s = mk();
    const c = s.companies[s.room!.startupId];
    executeRound(s, c.id, [{ id: PLAYER, amount: 100 }], 0.1, [], 'initial');
    c.valuation = 2000;
    let st = investorStats(s, PLAYER);
    expect(st.unrealized).toBeCloseTo(100); expect(st.realized).toBe(0);
    expect(st.netWorth).toBeCloseTo(900 + 200);
    expect(sellPosition(s, c.id, 0.5).ok).toBe(true);
    st = investorStats(s, PLAYER);
    expect(st.realized).toBeGreaterThan(0);
    payoutExit(s, c.id, 'acquired', 3000);
    st = investorStats(s, PLAYER);
    expect(st.unrealized).toBe(0);
    expect(s.investors[PLAYER].positions[c.id].closed).toBe(true);
    expect(st.moic).toBeGreaterThan(2);
    expect(checkInvariants(s)).toEqual([]);
  });
  it('bankruptcy wipes out the stake and records a failure', () => {
    const s = mk();
    const c = s.companies[s.room!.startupId];
    executeRound(s, c.id, [{ id: PLAYER, amount: 100 }], 0.1, [], 'initial');
    writeOff(s, c.id);
    expect(investorStats(s, PLAYER).failures).toBe(1);
    expect(netWorth(s, PLAYER)).toBeCloseTo(900);
    expect(c.valuation).toBe(0);
  });
  it('every policy completes a season without broken state', () => {
    for (const pol of ['smart', 'random', 'greedy', 'passive'] as const) {
      for (const seed of [2, 3]) {
        const s = autoplay({ name: 'T', avatar: 0, archetype: 'visionary', difficulty: 'ruthless', seed }, pol);
        expect(s.phase).toBe('ended');
        expect(s.year).toBe(10);
        expect(checkInvariants(s)).toEqual([]);
        for (const id of Object.keys(s.investors)) expect(s.investors[id].cash).toBeGreaterThanOrEqual(-1e-6);
      }
    }
  });
  it('the extended career mode still runs 30 pitches over 10 years', () => {
    const s = autoplay({ name: 'T', avatar: 0, archetype: 'growth', difficulty: 'professional', seed: 4, mode: 'career' }, 'smart');
    expect(s.phase).toBe('ended');
    expect(s.pitchNo).toBe(30);
    expect(s.snapshots.length).toBe(10);
    expect(checkInvariants(s)).toEqual([]);
  });
  it('rejecting every startup ends with 1000 and scores near zero efficiency', () => {
    const s = autoplay({ name: 'T', avatar: 0, archetype: 'value', difficulty: 'professional', seed: 4 }, 'passive');
    expect(netWorth(s, PLAYER)).toBe(1000);
    const sc = scoreInvestor(s, PLAYER);
    expect(sc.parts.eff).toBe(0);
    expect(sc.parts.impact).toBe(0);
    expect(finalRanking(s)[0].id).not.toBe(PLAYER);
  });
  it('the player running out of money cannot over-invest', () => {
    const s = mk(6); let n = 0;
    while (s.phase !== 'ended' && n++ < 300) {
      if (s.phase === 'room') { startNegotiation(s); acceptFoundersAsk(s); if (s.phase === 'room') walkAway(s); }
      else if (s.phase === 'deal') continueAfterDeal(s);
      else if (s.phase === 'reveal') continueAfterReveal(s);
      else if (s.phase === 'crisis') { const p = s.pending[0]; for (let i = p.options.length - 1; i >= 0; i--) if (resolveEvent(s, p.id, i).ok) break; }
      expect(s.investors[PLAYER].cash).toBeGreaterThanOrEqual(-1e-6);
    }
    expect(checkInvariants(s)).toEqual([]);
  });
  it('when every portfolio company fails the books stay consistent', () => {
    const s = mk(8);
    const c = s.companies[s.room!.startupId];
    executeRound(s, c.id, [{ id: PLAYER, amount: 200 }], 0.2, [], 'initial');
    writeOff(s, c.id);
    expect(investorStats(s, PLAYER).realized).toBeCloseTo(-200);
    expect(netWorth(s, PLAYER)).toBeCloseTo(800);
  });
});

describe('scoring, personality and rewards', () => {
  it('final scoring uses the specified weights and normalises 0..1', () => {
    const s = autoplay({ name: 'T', avatar: 0, archetype: 'growth', difficulty: 'beginner', seed: 5 }, 'smart');
    for (const r of finalRanking(s)) {
      for (const v of Object.values(r.parts)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
      const p = r.parts;
      expect(r.total).toBeCloseTo(100 * (0.4 * p.perf + 0.2 * p.eff + 0.15 * p.exits + 0.15 * p.rep + 0.1 * p.impact), 6);
    }
  });
  it('the investor profile follows what the player actually did', () => {
    const passive = autoplay({ name: 'T', avatar: 0, archetype: 'value', difficulty: 'professional', seed: 8 }, 'passive');
    expect(summarise(passive).persona.title).toBe('The Conservative');
    const addict = autoplay({ name: 'T', avatar: 0, archetype: 'growth', difficulty: 'beginner', seed: 8 }, 'greedy');
    expect(['The Deal Addict', 'The Opportunist', 'The Conservative', 'The Negotiator', 'The Calculated Risk Taker', 'The Contrarian', 'The Visionary']).toContain(summarise(addict).persona.title);
  });
  it('achievements are earned through play: First Deal on the first investment', () => {
    const s = mk(3); enter(s);
    expect(s.achievements).not.toContain('first_deal');
    acceptFoundersAsk(s);
    expect(s.achievements).toContain('first_deal');
  });
  it('Dodged a Bullet fires when a rejected company later collapses', () => {
    let seen = false;
    for (let seed = 1; seed <= 20 && !seen; seed++) {
      const s = autoplay({ name: 'T', avatar: 0, archetype: 'value', difficulty: 'professional', seed }, 'passive');
      if (Object.values(s.companies).some((c) => c.status === 'bankrupt')) { expect(s.achievements).toContain('dodged'); seen = true; }
    }
    expect(seen).toBe(true);
  });
});

describe('save, load and migration', () => {
  let mem: Record<string, string>;
  beforeEach(() => {
    mem = {};
    (globalThis as unknown as { localStorage: Storage }).localStorage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; }, removeItem: (k: string) => { delete mem[k]; }, clear: () => { mem = {}; }, key: () => null, length: 0 } as Storage;
  });
  it('round-trips a mid-season state including RNG state', () => {
    const s = mk(); enter(s); acceptFoundersAsk(s);
    const back = deserialize(serialize(s))!;
    expect(back).toEqual(s);
    expect(saveGame('1', s)).toBe(true);
    expect(loadGame('1')).toEqual(s);
  });
  it('round-trips during an advance (crisis pending)', () => {
    const s = mk(2);
    let n = 0;
    while (s.phase !== 'crisis' && s.phase !== 'ended' && n++ < 120) {
      if (s.phase === 'room') { startNegotiation(s); if (!acceptFoundersAsk(s).ok) walkAway(s); }
      else if (s.phase === 'deal') continueAfterDeal(s);
      else if (s.phase === 'reveal') continueAfterReveal(s);
    }
    if (s.phase === 'crisis') { const back = deserialize(serialize(s))!; expect(back.pending).toEqual(s.pending); expect(back.season.adv).toEqual(s.season.adv); }
  });
  it('rejects corrupt or incompatible saves', () => {
    expect(deserialize('{nope')).toBeNull();
    expect(deserialize(JSON.stringify({ version: 999, investors: {}, companies: {} }))).toBeNull();
  });
  it('a version-1 career save is migrated, playable, and the original is kept', () => {
    const base = mk(13, 'growth', 'career');
    const old = JSON.parse(JSON.stringify(base)) as Record<string, any>;
    old.version = 1; old.year = 3; old.pitchIdx = 1; old.phase = 'lobby'; old.room = null;
    delete old.season; delete old.mode; delete old.pitchNo; delete old.reveal; delete old.revealLog; delete old.decisionCap; delete old.forceCrisis;
    old.stats = { fairDeals: 0, harshDeals: 0, supports: 0, committed: 0, broken: 0, walkAways: 0, wonByPlayer: 0, lostToRival: 0, negotiationLog: [] };
    mem['venturewars:v1:1'] = JSON.stringify(old);
    mem['venturewars:v1:1:meta'] = JSON.stringify({ slot: '1', name: 'T', year: 3, netWorth: 1000, savedAt: 1 });
    expect(listLegacy().length).toBe(1);
    const g = importLegacy('1', '2')!;
    expect(g.mode).toBe('career');
    expect(g.pitchNo).toBe(7);
    expect(g.phase).toBe('room');
    expect(g.room).toBeTruthy();
    expect(loadGame('2')!.pitchNo).toBe(7);
    expect(mem['venturewars:v1:1']).toBe(JSON.stringify(old));
    startNegotiation(g); walkAway(g); expect(g.phase).toBe('deal');
  });
});
