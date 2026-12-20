import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { autoplay, type Policy } from '../bots';
import { checkInvariants, investorStats, PLAYER } from '../ledger';
import { finalRanking } from '../scoring';
import { STARTUP_BY_ID } from '../data/startups';
import type { Difficulty, ArchetypeId } from '../types';

it('balance report', () => {
  const out: any[] = [];
  const pols: Policy[] = ['smart', 'random', 'greedy', 'passive', 'oracle'];
  for (const pol of pols) {
    const nws: number[] = []; const bad: string[] = []; let deals = 0; let rivalNW = [0, 0, 0, 0]; let wins = 0; let fail = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const arch = (['growth', 'value', 'strategic', 'visionary'] as ArchetypeId[])[seed % 4];
      const diff = (['beginner', 'professional', 'ruthless'] as Difficulty[])[seed % 3];
      try {
        const s = autoplay({ name: 'T', avatar: 0, archetype: arch, difficulty: diff, seed }, pol);
        if (s.phase !== 'ended') { fail++; continue; }
        const inv = checkInvariants(s); if (inv.length) bad.push(`seed${seed}: ${inv[0]}`);
        const st = investorStats(s, PLAYER); nws.push(st.netWorth); deals += s.stats.wonByPlayer;
        ['arjun', 'meera', 'vikram', 'rhea'].forEach((id, i) => (rivalNW[i] += investorStats(s, id).netWorth / 40));
        if (finalRanking(s)[0].id === PLAYER) wins++;
      } catch (e: any) { bad.push(`seed${seed}: THROW ${e.message}`); }
    }
    nws.sort((a, b) => a - b);
    out.push({ pol, median: nws[Math.floor(nws.length / 2)], mean: nws.reduce((a, b) => a + b, 0) / nws.length, p25: nws[Math.floor(nws.length / 4)], min: nws[0], max: nws[nws.length - 1], deals, rivalNW: rivalNW.map(Math.round), wins, fail, bad: bad.slice(0, 5) });
  }
  const dst: Record<string, number[]> = {};
  for (let sd = 1; sd <= 8; sd++) {
    const w = autoplay({ name: 'T', avatar: 0, archetype: 'growth', difficulty: 'professional', seed: sd }, 'passive');
    for (const c of Object.values(w.companies)) { (dst[STARTUP_BY_ID[c.id].destiny] ??= []).push((c.status === 'bankrupt' ? 0 : (c.exit?.equityValue ?? c.valuation)) / (c.ask.amount / c.ask.equity)); }
  }
  const sum: any = {};
  for (const [k, v] of Object.entries(dst)) { v.sort((a, b) => a - b); sum[k] = { n: v.length, mean: +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(2), median: +v[Math.floor(v.length / 2)].toFixed(2), p90: +v[Math.floor(v.length * 0.9)].toFixed(2), bust: +(v.filter((x) => x === 0).length / v.length).toFixed(2) }; }
  out.push({ destiny: sum });
  writeFileSync('balance.json', JSON.stringify(out, null, 1));
});
