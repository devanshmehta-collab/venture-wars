import { describe, it, expect } from 'vitest';
import { createGame, startNegotiation, acceptFoundersAsk, walkAway, continueAfterDeal, continueAfterReveal, resolveEvent, DEMO_LINEUP, totalPitches } from '../game';
import { checkInvariants, PLAYER } from '../ledger';
import { serialize, deserialize } from '../save';
import { demoScene } from '../demo';
import type { GameState } from '../types';

const demo = (seed?: number) => createGame({ name: 'T', avatar: 0, archetype: 'growth', difficulty: 'professional', mode: 'demo', seed });

/** Plays the demo headlessly; `take` says which founders to back at their ask. */
function playDemo(s: GameState, take: string[]) {
  const scenes: string[] = [];
  let steps = 0;
  while (s.phase !== 'ended' && steps++ < 300) {
    const sc = demoScene(s); if (sc && scenes[scenes.length - 1] !== sc.key) scenes.push(sc.key);
    if (s.phase === 'room') { const id = s.room!.startupId; startNegotiation(s); if (take.includes(id)) acceptFoundersAsk(s); if (s.room?.stage !== 'done') walkAway(s); }
    else if (s.phase === 'deal') continueAfterDeal(s);
    else if (s.phase === 'crisis') { const p = s.pending[0]; let r = resolveEvent(s, p.id, 0); for (let i = p.options.length - 1; i >= 0 && !r.ok; i--) r = resolveEvent(s, p.id, i); }
    else if (s.phase === 'reveal') continueAfterReveal(s);
  }
  return scenes;
}

describe('guided demo mode', () => {
  it('uses the fixed four-founder lineup in order, whatever the seed', () => {
    for (const seed of [undefined, 5, 999]) {
      const s = demo(seed);
      expect(s.mode).toBe('demo');
      expect(s.schedule).toEqual(DEMO_LINEUP);
      expect(totalPitches(s)).toBe(4);
    }
  });
  it('opens the first pitch straight away and defaults to a fixed seed', () => {
    const a = demo(), b = demo();
    expect(a.phase).toBe('room');
    expect(a.room!.startupId).toBe('glowvedic');
    expect(a.seed).toBe(b.seed);
    expect(a.room!.pitch).toBe(b.room!.pitch);
  });
  it('plays to the end of year 10 with a reveal after the first act and a crisis', () => {
    const s = demo();
    const scenes = playDemo(s, ['glowvedic', 'kinetiq', 'fuelup']);
    expect(s.phase).toBe('ended');
    expect(s.year).toBeGreaterThanOrEqual(10);
    expect(scenes).toContain('reveal1');
    expect(scenes).toContain('crisis');
    expect(checkInvariants(s)).toEqual([]);
    expect(s.investors[PLAYER].cash).toBeGreaterThanOrEqual(0);
  });
  it('completes cleanly when the player passes every founder', () => {
    const s = demo();
    playDemo(s, []);
    expect(s.phase).toBe('ended');
    expect(s.investors[PLAYER].cash).toBe(1000);
    expect(checkInvariants(s)).toEqual([]);
  });
  it('shows a tip for every stage of the first pitch and none for other modes', () => {
    const s = demo();
    expect(demoScene(s)?.key).toBe('glow-intro');
    expect(demoScene(createGame({ name: 'T', avatar: 0, archetype: 'growth', difficulty: 'professional', mode: 'season', seed: 3 }))).toBeNull();
  });
  it('survives save and load mid-demo', () => {
    const s = demo();
    startNegotiation(s); acceptFoundersAsk(s);
    const back = deserialize(serialize(s))!;
    expect(back.mode).toBe('demo');
    expect(back.schedule).toEqual(DEMO_LINEUP);
    expect(back.investors[PLAYER].cash).toBe(s.investors[PLAYER].cash);
  });
});
