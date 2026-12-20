import type { ArchetypeId, ChatMsg, Company, Difficulty, Expr, GameState, Investor, Mode, Offer, PendingEvent, Perk, Room, Segment, StartupTemplate, YearEventLog } from './types';
import { Rng, derive } from './rng';
import { STARTUPS, STARTUP_BY_ID } from './data/startups';
import { ARCHETYPES, RIVALS, RIVAL_BY_ID } from './data/investors';
import { CO_EVENTS, WORLD_EVENTS, CRISIS_TITLE, crisisBody, type CoEvent, type Fx, type Opt } from './data/events';
import { VOICES, firstName } from './data/voices';
import { INDUSTRIES } from './data/industries';
import { initMarket, marketNews, nextMarket } from './market';
import { makeCompany, monthlyBurn, runwayMonths, tpl } from './company';
import { QBY, answerQuestion, dueDiligenceReport, factValue, pickQuestions } from './diligence';
import { MAX_ROUNDS, askPost, evaluateOffer, founderChoice, founderCounter, founderTheta, founderVerdict, lineFor, offerPost, roundEquity } from './negotiation';
import { appraise, closingLine, jointAnswer, loseLine, pitchChatter, reactToAnswer, rivalJoint, rivalReact, sharksDecide, tableTalk } from './rivals';
import { applyFx, quality, remark, stepCompany } from './simulation';
import { PLAYER, executeRound, investorStats, netWorth, payoutExit, pctOf, sellStake, writeOff, checkInvariants } from './ledger';
import { clamp, fmtMoney, issueShares, r2 } from './finance';
import { checkAchievements } from './scoring';
import { buildReveal, snapshotBefore } from './reveal';

export const START_CASH = 1000;
export const GAME_YEARS = 10;
export const SEASON_PITCHES = 12;
export const SAVE_VERSION = 2;
/** Investigation questions per pitch. */
const BUDGET: Record<Difficulty, number> = { beginner: 4, professional: 3, ruthless: 3 };
const STAKE_DECISION = 0.03;
const CRISIS_CAP = 2;

export interface NewGameOptions { name: string; avatar: number; archetype: ArchetypeId; difficulty: Difficulty; seed?: number; mode?: Mode }
export type Res = { ok: true } | { ok: false; reason: string };
const OK: Res = { ok: true };
const fail = (reason: string): Res => ({ ok: false, reason });

function withRng<T>(s: GameState, fn: (r: Rng) => T): T {
  const r = new Rng(s.rngState);
  const out = fn(r);
  s.rngState = r.s;
  return out;
}
function say(room: Room, who: string, text: string, tone: ChatMsg['tone'] = 'neutral', expr?: Expr, extra: Partial<ChatMsg> = {}) {
  room.chat.push({ id: room.nextMsg++, who, text, tone, expr, ...extra });
}
const pctStr = (e: number) => `${(e * 100).toFixed(2).replace(/\.?0+$/, '')}%`;

/* ------------------------------------------------------------------ season design */
/** The guided demo: four hand-picked founders, each chosen to show one nuance of the game. */
export const DEMO_LINEUP = ['glowvedic', 'vaultmint', 'kinetiq', 'fuelup'];
export const DEMO_SEED = 386;

export function buildPlan(mode: Mode): Segment[] {
  if (mode === 'demo') {
    return [
      { kind: 'pitches', n: 2, round: 'opening', title: 'Demo · Act One', blurb: 'Two founders. One honest, one not.' },
      { kind: 'advance', years: 2, reveal: 'first', crisis: false, title: 'The First Reveal' },
      { kind: 'pitches', n: 1, round: 'competition', title: 'Demo · Act Two', blurb: 'Looks small. Is it?' },
      { kind: 'advance', years: 3, reveal: 'mid', crisis: true, title: 'The Crisis Round' },
      { kind: 'pitches', n: 1, round: 'final', title: 'Demo · Act Three', blurb: 'A founder who needs you more than you need them.' },
      { kind: 'advance', years: 5, reveal: 'grand', crisis: false, title: 'The Grand Reveal' },
    ];
  }
  if (mode === 'season') {
    return [
      { kind: 'pitches', n: 4, round: 'opening', title: 'Round One · The Opening Round', blurb: 'Four founders. Four sharks. Ten crore.' },
      { kind: 'advance', years: 1, reveal: 'first', crisis: false, title: 'The First Reveal' },
      { kind: 'pitches', n: 4, round: 'competition', title: 'Round Two · The Competition Round', blurb: 'The sharks have scars now. They bid harder.' },
      { kind: 'advance', years: 3, reveal: 'mid', crisis: true, title: 'The Crisis Round' },
      { kind: 'pitches', n: 4, round: 'final', title: 'Round Three · The Final Round', blurb: 'Last four founders. Spend what is left wisely.' },
      { kind: 'advance', years: 6, reveal: 'grand', crisis: false, title: 'The Grand Reveal' },
    ];
  }
  const plan: Segment[] = [];
  for (let y = 1; y <= GAME_YEARS; y++) {
    plan.push({ kind: 'pitches', n: 3, round: 'year', title: `Year ${y}`, blurb: 'Three founders this year.' });
    plan.push({ kind: 'advance', years: 1, reveal: y === GAME_YEARS ? 'grand' : 'annual', crisis: false, title: y === GAME_YEARS ? 'The Grand Reveal' : `Year ${y} in review` });
  }
  return plan;
}

/** 12 startups with a deliberate spread: distinct industries, a mix of hidden outcomes, a gentle first pitch. */
export function pickSeason(seed: number): string[] {
  const rng = derive(seed, 'schedule');
  const pool = rng.shuffle(STARTUPS);
  const want: Record<StartupTemplate['destiny'], number> = { rocket: 2, solid: 4, meh: 3, fragile: 2, fraud: 1 };
  const chosen: StartupTemplate[] = [];
  const inds = new Set<string>();
  for (const d of ['rocket', 'fraud', 'fragile', 'solid', 'meh'] as const) {
    let n = want[d];
    for (const t of pool) {
      if (n === 0) break;
      if (t.destiny !== d || inds.has(t.industry) || chosen.includes(t)) continue;
      chosen.push(t); inds.add(t.industry); n--;
    }
    for (const t of pool) { if (n === 0) break; if (t.destiny === d && !chosen.includes(t)) { chosen.push(t); n--; } }
  }
  for (const t of pool) { if (chosen.length >= SEASON_PITCHES) break; if (!chosen.includes(t)) chosen.push(t); }
  // deal into three rounds so no round is all one type; the fraud never opens the season
  const by = (d: string) => rng.shuffle(chosen.filter((t) => t.destiny === d));
  const rounds: StartupTemplate[][] = [[], [], []];
  const rocket = by('rocket'), solid = by('solid'), meh = by('meh'), fragile = by('fragile'), fraud = by('fraud');
  rocket.forEach((t, i) => rounds[i % 3].push(t));
  solid.forEach((t, i) => rounds[(i + 1) % 3].push(t));
  fraud.forEach((t) => rounds[1 + rng.int(0, 1)].push(t));
  fragile.forEach((t, i) => rounds[(i + 2) % 3].push(t));
  meh.forEach((t) => { const r = rounds.slice().sort((a, b) => a.length - b.length)[0]; r.push(t); });
  rounds.forEach((r, i) => { const sh = rng.shuffle(r); rounds[i] = sh; });
  // a friendly opener: a sound business at a sane price
  const r0 = rounds[0];
  const k = r0.findIndex((t) => (t.destiny === 'rocket' || t.destiny === 'solid') && t.pricing !== 'absurd');
  if (k > 0) [r0[0], r0[k]] = [r0[k], r0[0]];
  return rounds.flat().slice(0, SEASON_PITCHES).map((t) => t.id);
}

/* ------------------------------------------------------------------ setup */
export function createGame(o: NewGameOptions): GameState {
  const seed = (o.seed ?? (o.mode === 'demo' ? DEMO_SEED : Math.floor(Math.random() * 2 ** 31))) >>> 0;
  const mode: Mode = o.mode ?? 'season';
  const arch = ARCHETYPES[o.archetype];
  const mk = (id: string, name: string, rep: number): Investor => ({ id, name, cash: START_CASH, reputation: rep, positions: {}, deployedTotal: 0, deals: 0, wins: 0 });
  const investors: Record<string, Investor> = { [PLAYER]: mk(PLAYER, o.name || 'You', arch.repStart) };
  for (const r of RIVALS) investors[r.id] = mk(r.id, r.name, r.reputation);
  const schedule = mode === 'demo' ? [...DEMO_LINEUP] : mode === 'season' ? pickSeason(seed) : derive(seed, 'schedule').shuffle(STARTUPS.map((x) => x.id)).slice(0, GAME_YEARS * 3);
  const market = initMarket(derive(seed, 'market', 1), 1);
  const plan = buildPlan(mode);
  const s: GameState = {
    version: SAVE_VERSION, seed, rngState: derive(seed, 'main').s, difficulty: o.difficulty, archetype: o.archetype, mode, player: { name: o.name || 'You', avatar: o.avatar }, year: 1, pitchNo: 0, phase: 'room',
    investors, schedule, companies: {}, room: null, market, marketHist: [market], news: [], snapshots: [],
    yStage: 'done', pending: [], yearLog: [], reportLog: [], deals: [], achievements: [], advisoryUsed: 0, commitments: [],
    stats: { fairDeals: 0, harshDeals: 0, supports: 0, committed: 0, broken: 0, walkAways: 0, wonByPlayer: 0, lostToRival: 0, negotiationLog: [], questions: 0, reports: 0, lowballs: 0, stolen: 0, contrarian: 0, emerging: 0, joint: 0, passes: 0, stretch: 0, passStreak: 0 },
    exclusive: [], passed: [], supportLog: [], decisionCap: 0, forceCrisis: false,
    season: { mode, plan, seg: 0, inSeg: 0, banner: plan[0].kind === 'pitches' ? plan[0].title : null, adv: null, last: null, used: [], shown: [], pass: {}, rivalAdj: {}, moments: [] },
    reveal: null, revealLog: [],
  };
  s.news.push(...marketNews(null, market, 1));
  enterSegment(s);
  return s;
}

export const currentStartupId = (s: GameState) => s.schedule[s.pitchNo];
export const advisoryCap = (s: GameState) => ARCHETYPES[s.archetype].advisoryCap;
/** Questions the due-diligence report costs: it competes with your questions for the same budget. */
export const ddCost = (s: GameState) => ARCHETYPES[s.archetype].ddCost - 1;
export const totalPitches = (s: GameState) => s.schedule.length;
export const currentSegment = (s: GameState): Segment | undefined => s.season.plan[s.season.seg];
export const roundOf = (s: GameState) => { const seg = s.season.plan.slice(0, s.season.seg + 1).reverse().find((x) => x.kind === 'pitches'); return seg && seg.kind === 'pitches' ? seg : null; };

/** Create the companies for the pitches of the segment we are entering, at today's year and market. */
function seedRound(s: GameState, n: number): void {
  for (let i = 0; i < n; i++) {
    const id = s.schedule[s.pitchNo + i];
    if (id && !s.companies[id]) s.companies[id] = makeCompany(STARTUP_BY_ID[id], s.seed, s.year, s.market);
  }
}

/** Move into the segment `season.seg` points at. */
function enterSegment(s: GameState): Res {
  const seg = s.season.plan[s.season.seg];
  if (!seg) { s.phase = 'ended'; return OK; }
  s.season.inSeg = 0;
  if (seg.kind === 'pitches') {
    seedRound(s, seg.n);
    s.advisoryUsed = 0; s.supportLog = [];
    s.season.banner = seg.title;
    s.phase = 'room';
    return openRoom(s);
  }
  return startAdvance(s);
}

/* ------------------------------------------------------------------ the room */
export function openRoom(s: GameState): Res {
  if (s.phase !== 'room') return fail('No pitch is waiting.');
  if (s.room && s.room.stage !== 'done') return OK;
  const id = currentStartupId(s);
  if (!id) return fail('The season is over.');
  const c = s.companies[id] ?? (s.companies[id] = makeCompany(STARTUP_BY_ID[id], s.seed, s.year, s.market));
  const t = tpl(id);
  const arch = ARCHETYPES[s.archetype];
  const rep = s.investors[PLAYER].reputation;
  const no = s.pitchNo + 1;
  const exclusive = derive(s.seed, 'excl', no).chance(Math.max(0, (rep - 55) / 110));
  const voice = VOICES[t.personality];
  const budget = Math.max(2, BUDGET[s.difficulty] + arch.budgetDelta);
  const room: Room = {
    startupId: id, stage: 'pitch', step: 'intro', budget, budgetMax: budget, asked: {}, ddDone: false, revealed: {}, chat: [], nextMsg: 1, offers: {}, counter: null, round: 0,
    maxRounds: MAX_ROUNDS[s.difficulty], plans: {}, strategicPitched: false, suspicion: 0, mood: s.difficulty === 'beginner' ? 75 : s.difficulty === 'ruthless' ? 50 : 62, exclusive,
    visionInsight: arch.visionInsight, joint: null, pitch: '', tell: '', qs: pickQuestions(t, s.seed), interest: {}, rivalLed: false, no,
  };
  const rng = derive(s.seed, 'pitch', no);
  const first = firstName(t.founder.name);
  room.pitch = rng.pick(voice.pitch)({
    n: t.name, f: first, d: t.desc, rev: fmtMoney(c.fin.revenue), g: String(Math.round(c.fin.growth * 100)), ask: fmtMoney(c.ask.amount), eq: pctStr(c.ask.equity),
  });
  room.tell = rng.pick(voice.tells);
  say(room, 'founder', room.pitch, 'neutral', voice.entry);
  if (exclusive) say(room, 'sys', 'Exclusive access: this founder approached you privately. No rivals are in the room.', 'good');
  else {
    for (const r of RIVALS) {
      const plan = appraise(s, r, c, t, derive(s.seed, 'rv', no, r.id));
      room.plans[r.id] = plan;
      room.interest[r.id] = plan.conviction;
    }
    for (const line of pitchChatter(s, c, t, derive(s.seed, 'chat', no))) say(room, line.who, line.text, 'hint', line.expr);
    const talk = tableTalk(s, derive(s.seed, 'talk', no));
    if (talk) say(room, talk.who, talk.text, 'neutral', talk.expr, { kind: 'banter' });
  }
  if (room.visionInsight && t.strengths[0]) { room.revealed.s1 = 'claimed'; say(room, 'sys', `Visionary instinct: "${t.strengths[0]}"`, 'good', undefined, { kind: 'insight' }); }
  s.room = room;
  s.phase = 'room';
  return OK;
}

/** Step A to B: the founder has pitched; the questions open. */
export function startPitch(s: GameState): Res {
  const room = s.room;
  if (!room || room.stage !== 'pitch') return fail('No pitch to begin.');
  if (room.step === 'intro') room.step = 'probe';
  return OK;
}

export function askQuestion(s: GameState, qid: string): Res {
  const room = s.room;
  if (!room || room.stage !== 'pitch') return fail('Questions are closed.');
  const q = QBY[qid];
  if (!q) return fail('Unknown question.');
  if (room.budget < 1) return fail('You have no questions left for this pitch.');
  const c = s.companies[room.startupId];
  const t = tpl(room.startupId);
  const attempt = room.asked[qid] ?? 0;
  if (attempt >= 2) return fail('The founder has nothing more to add on that.');
  if (room.step === 'intro') room.step = 'probe';
  const a = answerQuestion(t, c, q, attempt, s.seed);
  room.budget -= 1;
  room.asked[qid] = attempt + 1;
  s.stats.questions++;
  say(room, 'player', q.short);
  const voice = VOICES[t.personality];
  say(room, 'founder', a.text, a.mode === 'evasive' ? 'bad' : 'neutral', a.mode === 'evasive' ? 'nervous' : a.mode === 'spun' ? 'smug' : voice.entry === 'excited' ? 'excited' : 'neutral', { suspense: a.mode !== 'clear' });
  room.suspicion += a.suspicion;
  for (const f of a.facts) {
    if (room.revealed[f] !== 'verified') room.revealed[f] = 'claimed';
    if (f === 's1' || f === 's2') say(room, 'sys', `${f === 's2' ? 'Opportunity' : 'Hidden strength'} uncovered: ${factValue(f, t, c)}`, 'good', undefined, { kind: 'insight' });
    if (f === 'w1') say(room, 'sys', `Red flag uncovered: ${factValue(f, t, c)}`, 'bad', undefined, { kind: 'insight' });
  }
  if (a.mode === 'evasive') room.mood = clamp(room.mood - (attempt > 0 ? 6 : 1), 0, 100);
  if (attempt > 0) room.mood = clamp(room.mood - 3, 0, 100);
  if (!room.exclusive) reactToAnswer(s, room, c, t, q, a, derive(s.seed, 'react', room.no, qid, attempt), (who, text, tone, expr, kind) => say(room, who, text, tone, expr, { kind }));
  return OK;
}

export function orderDueDiligence(s: GameState): Res {
  const room = s.room;
  if (!room || room.stage !== 'pitch') return fail('The report can only be ordered while you are investigating.');
  if (room.ddDone) return fail('Due diligence report already ordered.');
  const cost = ddCost(s);
  if (room.budget < cost) return fail(`The report needs ${cost} investigation points.`);
  const c = s.companies[room.startupId];
  const t = tpl(room.startupId);
  const rep = dueDiligenceReport(t, c);
  room.budget -= cost;
  room.ddDone = true;
  s.stats.reports++;
  for (const f of rep.facts) room.revealed[f] = 'verified';
  say(room, 'sys', `DUE DILIGENCE REPORT: ${rep.verdict}`, 'hint', undefined, { kind: 'insight' });
  for (const fl of rep.flags) say(room, 'sys', `Red flag: ${fl}`, 'bad', undefined, { kind: 'insight' });
  for (const p of rep.positives) say(room, 'sys', `Positive: ${p}`, 'good', undefined, { kind: 'insight' });
  return OK;
}

/** Step B to C: the sharks decide, one by one. */
export function startNegotiation(s: GameState): Res {
  const room = s.room;
  if (!room || room.stage !== 'pitch') return fail('Not in the pitch stage.');
  const c = s.companies[room.startupId];
  const t = tpl(room.startupId);
  room.stage = 'negotiate';
  room.step = 'compete';
  say(room, 'founder', `Let's talk terms. ${fmtMoney(c.ask.amount)} for ${pctStr(c.ask.equity)}: a ${fmtMoney(askPost(c))} valuation.`, 'neutral', VOICES[t.personality].entry);
  if (!room.exclusive) {
    sharksDecide(s, room, c, t, derive(s.seed, 'decide', room.no), (who, text, tone, expr, kind) => say(room, who, text, tone, expr, { kind }));
    withRng(s, (rng) => {
      const j = rivalJoint(s, room, c, t, rng);
      if (j) { room.joint = j; say(room, j.by, j.note ?? 'Let us invest together.', 'good', 'happy', { kind: 'offer' }); }
    });
  }
  return OK;
}

/** Step C to D: the player's move. */
export function beginDecision(s: GameState): Res {
  const room = s.room;
  if (!room || room.stage !== 'negotiate') return fail('Not negotiating.');
  if (room.step === 'compete') room.step = 'decide';
  return OK;
}

function validateOffer(s: GameState, o: Offer, c: Company): Res {
  if (!Number.isFinite(o.amount) || !Number.isFinite(o.equity)) return fail('Enter valid numbers.');
  if (o.amount <= 0) return fail('Investment must be greater than zero.');
  if (o.equity <= 0 || o.equity > 1) return fail('Equity must be between 0% and 100%.');
  if (o.equity > 0.49) return fail('Founders will not sell more than 49% in one round.');
  const share = o.partners?.find((p) => p.id === PLAYER)?.share ?? 1;
  if (o.amount * share > s.investors[PLAYER].cash + 1e-9) return fail('You cannot invest more than your available capital.');
  for (const p of o.partners ?? []) if (p.id !== PLAYER && s.investors[p.id].cash < o.amount * p.share) return fail(`${s.investors[p.id].name} cannot afford their share.`);
  if (o.amount > c.ask.amount * 3) return fail('The company cannot absorb more than 3× its ask.');
  return OK;
}

const buyersOf = (o: Offer, by: string) => (o.partners?.length ? o.partners.map((p) => ({ id: p.id, amount: r2(o.amount * p.share) })) : [{ id: by, amount: r2(o.amount) }]);

function noteWin(s: GameState, c: Company, o: Offer, room: Room, ratio: number): void {
  const t = tpl(c.id);
  const theta = founderTheta(s, room, t);
  const rivalOK = Object.entries(room.offers).some(([id, off]) => id !== PLAYER && off && evaluateOffer(s, room, c, t, off).u >= theta);
  if (room.rivalLed || rivalOK) s.stats.stolen++;
  if (!Object.values(room.plans).some((p) => p.in || p.opened) && !room.exclusive) s.stats.contrarian++;
  if (INDUSTRIES[t.industry].emerging) s.stats.emerging++;
  if (o.partners && o.partners.length > 1) s.stats.joint++;
  if (ratio > 1.04) s.stats.stretch++;
  s.stats.passStreak = 0;
}

function closeDeal(s: GameState, o: Offer, by: string): Res {
  const room = s.room!;
  const c = s.companies[room.startupId];
  const t = tpl(room.startupId);
  const buyers = buyersOf(o, by);
  // fix rounding so shares sum to the total
  const sum = buyers.reduce((a, b) => a + b.amount, 0);
  buyers[0].amount = r2(buyers[0].amount + (r2(o.amount) - sum));
  const res = executeRound(s, c.id, buyers, o.equity, o.perks, 'initial', room.round);
  if (!res.ok) return fail(res.reason);
  const playerIn = buyers.some((b) => b.id === PLAYER);
  const ratio = offerPost(o) / askPost(c);
  room.stage = 'done';
  room.step = 'done';
  room.result = { winner: playerIn ? 'player' : 'rival', deal: res.deal, reason: '' };
  room.counter = null;
  s.season.pass[c.id] = RIVALS.filter((r) => !buyers.some((b) => b.id === r.id) && !room.offers[r.id] && !room.plans[r.id]?.opened).map((r) => r.id);
  c.updates.push({ year: s.year, text: `Closed a ${fmtMoney(o.amount)} round at ${fmtMoney(res.deal.post)} post-money.` });
  const names = buyers.map((b) => s.investors[b.id].name).join(' & ');
  s.news.push({ year: s.year, headline: `${names} back${buyers.length > 1 ? '' : 's'} ${t.name} with ${fmtMoney(o.amount)} at a ${fmtMoney(res.deal.post)} valuation.`, tone: 'flat', kind: 'deal', industry: t.industry });
  if (playerIn) {
    const p = s.investors[PLAYER];
    s.stats.wonByPlayer++;
    s.stats.negotiationLog.push({ startupId: c.id, ratio, rounds: room.round, won: true });
    if (ratio >= 0.85) { s.stats.fairDeals++; p.reputation = clamp(p.reputation + 1, 0, 100); }
    if (ratio < 0.6) { s.stats.harshDeals++; p.reputation = clamp(p.reputation - 2, 0, 100); room.result.reason = 'Word spreads that you drive brutally hard bargains.'; }
    noteWin(s, c, o, room, ratio);
    s.passed = s.passed.filter((x) => x !== c.id);
    const pos = p.positions[c.id];
    if (pos && o.perks.length) pos.support += o.perks.length * 0.5;
    const loser = Object.entries(room.offers).filter(([id, off]) => id !== PLAYER && off).map(([id]) => id)[0];
    if (loser) say(room, loser, loseLine(s, derive(s.seed, 'lose', room.no), loser, s.player.name), 'neutral', 'angry', { kind: 'result' });
  } else {
    s.stats.lostToRival++;
    s.stats.negotiationLog.push({ startupId: c.id, ratio, rounds: room.round, won: false });
    s.passed.push(c.id);
    for (const b of buyers) s.investors[b.id].wins++;
    const winner = buyers.find((b) => b.id !== 'outside')?.id;
    if (winner && RIVAL_BY_ID[winner]) {
      const cl = closingLine(s, derive(s.seed, 'win', room.no), winner, s.player.name);
      say(room, winner, `${cl.win} ${cl.jab}`, 'neutral', 'smug', { kind: 'result' });
    }
  }
  s.phase = 'deal';
  checkAchievements(s);
  return OK;
}

function closeWithoutPlayer(s: GameState, reason: string): void {
  const room = s.room!;
  const c = s.companies[room.startupId];
  const t = tpl(room.startupId);
  const choice = founderChoice(s, room, c, t);
  // rival-only deal: strip any offer that involves the player
  if (choice && choice.by !== PLAYER && !choice.offer.partners) {
    const r = closeDeal(s, choice.offer, choice.by);
    if (r.ok) {
      say(room, 'founder', `I'm going with ${RIVAL_BY_ID[choice.by].name}. ${lineFor(t, 'accept', room.round)}`, 'bad', 'happy');
      room.result!.reason = reason;
      return;
    }
  }
  room.stage = 'done';
  room.step = 'done';
  room.result = { winner: 'none', reason };
  s.passed.push(c.id);
  s.season.pass[c.id] = RIVALS.filter((r) => !room.offers[r.id]).map((r) => r.id);
  s.stats.negotiationLog.push({ startupId: c.id, ratio: 0, rounds: room.round, won: false });
  s.phase = 'deal';
  checkAchievements(s);
}

export function walkAway(s: GameState): Res {
  const room = s.room;
  if (!room || room.stage === 'done') return fail('No active pitch.');
  s.stats.walkAways++;
  s.stats.passes++;
  s.stats.passStreak++;
  say(room, 'player', "I'm out.");
  const t = tpl(room.startupId);
  if (room.stage === 'pitch') {
    // the sharks still decide; the founder picks among them
    startNegotiation(s);
    room.offers.player = null;
    closeWithoutPlayer(s, 'You passed on this opportunity.');
    return OK;
  }
  room.offers.player = null;
  say(room, 'founder', lineFor(t, 'lostOut', room.round), 'neutral', 'sad');
  closeWithoutPlayer(s, 'You walked away from the table.');
  return OK;
}

export function withdrawOffer(s: GameState): Res {
  const room = s.room;
  if (!room || room.stage !== 'negotiate') return fail('Not negotiating.');
  if (!room.offers.player) return fail('You have no offer on the table.');
  room.offers.player = null;
  room.counter = null;
  say(room, 'player', 'I am withdrawing my offer.');
  say(room, 'founder', 'Understood. Those who remain still have my attention.', 'neutral', 'skeptical');
  return OK;
}

export function acceptFoundersAsk(s: GameState): Res {
  const room = s.room;
  if (!room || room.stage !== 'negotiate') return fail('Not negotiating.');
  const c = s.companies[room.startupId];
  const o: Offer = { by: PLAYER, amount: c.ask.amount, equity: c.ask.equity, perks: [] };
  const v = validateOffer(s, o, c);
  if (!v.ok) return v;
  say(room, 'player', `I accept your ask: ${fmtMoney(o.amount)} for ${pctStr(o.equity)}.`);
  say(room, 'founder', lineFor(tpl(c.id), 'accept', 0), 'good', 'happy');
  return closeDeal(s, o, PLAYER);
}

export function acceptCounter(s: GameState): Res {
  const room = s.room;
  if (!room || room.stage !== 'negotiate' || !room.counter) return fail('There is no counter-offer to accept.');
  const c = s.companies[room.startupId];
  const o = { ...room.counter, by: PLAYER };
  const v = validateOffer(s, o, c);
  if (!v.ok) return v;
  say(room, 'player', `Agreed: ${fmtMoney(o.amount)} for ${pctStr(o.equity)}.`);
  say(room, 'founder', lineFor(tpl(c.id), 'accept', room.round), 'good', 'happy');
  return closeDeal(s, o, PLAYER);
}

export function acceptJoint(s: GameState): Res {
  const room = s.room;
  if (!room || room.stage !== 'negotiate' || !room.joint) return fail('No joint proposal.');
  const j = room.joint;
  room.joint = null;
  say(room, 'player', `Let's do it together, ${RIVAL_BY_ID[j.by].name.split(' ')[0]}.`, 'neutral', undefined, { kind: 'banter' });
  return makeOffer(s, { ...j, by: PLAYER });
}

/** The player proposes a partnership to a shark. The shark may refuse. */
export function proposeJoint(s: GameState, rivalId: string, o: Offer): Res {
  const room = s.room;
  if (!room || room.stage !== 'negotiate') return fail('Not negotiating.');
  const c = s.companies[room.startupId];
  const ans = jointAnswer(s, room, c, rivalId);
  const name = RIVAL_BY_ID[rivalId]?.name.split(' ')[0] ?? 'They';
  if (!ans.ok) { say(room, rivalId, ans.reason, 'bad', 'skeptical'); return fail(ans.reason); }
  say(room, 'player', `${name}, partner with me on this one.`);
  say(room, rivalId, `${name === 'Vikram' ? 'At a sensible price, yes.' : 'Interesting. Let us do it.'}`, 'good', 'happy', { kind: 'banter' });
  room.plans[rivalId].withdrawn = true; room.offers[rivalId] = null;
  const partners = o.partners?.some((p) => p.id === rivalId) ? o.partners : [{ id: PLAYER, share: 0.6 }, { id: rivalId, share: 0.4 }];
  return makeOffer(s, { ...o, partners });
}

export function strategicPitch(s: GameState): Res {
  const room = s.room;
  if (!room || room.stage !== 'negotiate') return fail('Not negotiating.');
  if (room.strategicPitched) return fail('You have already made your strategic case.');
  if (room.round >= room.maxRounds) return fail('No negotiation rounds left.');
  const t = tpl(room.startupId);
  room.round++;
  room.strategicPitched = true;
  room.mood = clamp(room.mood + 8, 0, 100);
  const exp = ARCHETYPES[s.archetype].expertise[t.industry] ?? 0;
  say(room, 'player', `Here's what I bring beyond capital: ${exp > 0.3 ? `deep experience in ${t.industry === 'ai' ? 'AI' : 'this sector'}` : 'a broad network and a track record of backing founders'}.`);
  say(room, 'founder', exp > 0.3 ? 'That is exactly the experience we lack. It changes how I see your offer.' : 'Noted. A good partner matters as much as the cheque.', 'good', 'happy');
  return afterAction(s);
}

export function makeOffer(s: GameState, o: Offer): Res {
  const room = s.room;
  if (!room || room.stage !== 'negotiate') return fail('Not negotiating.');
  if (room.round >= room.maxRounds) return fail('No negotiation rounds left.');
  const c = s.companies[room.startupId];
  const t = tpl(room.startupId);
  const offer: Offer = { ...o, by: PLAYER, amount: r2(o.amount), equity: roundEquity(o.equity) };
  const v = validateOffer(s, offer, c);
  if (!v.ok) return v;
  if (room.step !== 'decide') room.step = 'decide';
  room.round++;
  room.offers.player = offer;
  room.counter = null;
  const ratio = offerPost(offer) / askPost(c);
  if (ratio < 0.72) s.stats.lowballs++;
  const partnerNote = offer.partners ? ' (joint)' : '';
  say(room, 'player', `I offer ${fmtMoney(offer.amount)} for ${pctStr(offer.equity)}${partnerNote}${offer.perks.length ? `, with ${offer.perks.join(', ')} support` : ''}. (${fmtMoney(offerPost(offer))} valuation)`, 'neutral', undefined, { kind: 'offer' });
  let accepted = false;
  withRng(s, (rng) => {
    rivalReact(s, room, c, t, rng, (who, text, tone, expr, kind) => say(room, who, text, tone, expr, { kind }));
    const verdict = founderVerdict(s, room, c, t, offer);
    const near = verdict.kind === 'counter' && room.round > 1 && rng.chance(0.5);
    if (verdict.kind === 'accept') {
      accepted = true;
      say(room, 'founder', lineFor(t, 'accept', room.round), 'good', 'happy');
      room.counter = { ...offer };
      room.mood = clamp(room.mood + 5, 0, 100);
    } else if (verdict.kind === 'counter') {
      room.counter = verdict.offer;
      if (near) say(room, 'founder', lineFor(t, 'hesitate', room.round), 'neutral', 'nervous', { suspense: true });
      say(room, 'founder', `${verdict.text} ${fmtMoney(verdict.offer.amount)} for ${pctStr(verdict.offer.equity)}.`, 'neutral', 'neutral', { kind: 'offer' });
    } else if (verdict.kind === 'rivalLeads') {
      const r = RIVAL_BY_ID[verdict.by];
      room.rivalLed = true;
      room.counter = verdict.counter;
      say(room, 'founder', `${r.name.split(' ')[0]} is ahead of you. ${verdict.counter ? `To win me, you'd need to match ${fmtMoney(verdict.counter.amount)} for ${pctStr(verdict.counter.equity)}.` : 'Price alone will not do it. Show me what you bring beyond money, or sharpen your terms.'}`, 'bad', 'skeptical');
      room.mood = clamp(room.mood - 2, 0, 100);
    } else {
      room.mood = clamp(room.mood - (verdict.leave ? 40 : 14), 0, 100);
      say(room, 'founder', verdict.text, 'bad', verdict.leave ? 'angry' : 'sad');
    }
  });
  if (accepted) {
    room.counter = null;
    return closeDeal(s, offer, PLAYER);
  }
  if (room.mood <= 15) {
    say(room, 'founder', lineFor(t, 'walkout', room.round), 'bad', 'angry');
    closeWithoutPlayer(s, 'The founder walked out after repeated lowball offers.');
    return OK;
  }
  return afterAction(s);
}

function finalDecision(s: GameState): Res {
  const room = s.room!;
  const c = s.companies[room.startupId];
  const t = tpl(room.startupId);
  // the founder picks the best acceptable offer on the table (including the player's last)
  const choice = founderChoice(s, room, c, t);
  say(room, 'founder', 'We are out of time. Let me make my decision.', 'neutral', 'neutral', { suspense: true });
  if (choice) {
    if (choice.by === PLAYER) return closeDeal(s, choice.offer, PLAYER);
    closeWithoutPlayer(s, "A rival won the founder's confidence.");
  } else closeWithoutPlayer(s, 'Negotiations ended without agreement.');
  return OK;
}

function afterAction(s: GameState): Res {
  const room = s.room!;
  if (room.round >= room.maxRounds && room.stage === 'negotiate') return finalDecision(s);
  return OK;
}

/** Ruthless time pressure: the clock ran out, the founder decides now. */
export function expireDecision(s: GameState): Res {
  const room = s.room;
  if (!room || room.stage !== 'negotiate') return fail('Nothing to expire.');
  return finalDecision(s);
}

export function continueAfterDeal(s: GameState): Res {
  if (s.phase !== 'deal') return fail('Nothing to continue.');
  s.room = null;
  s.pitchNo++;
  s.season.inSeg++;
  const seg = currentSegment(s);
  if (seg && seg.kind === 'pitches' && s.season.inSeg < seg.n) { s.phase = 'room'; return openRoom(s); }
  s.season.seg++;
  return enterSegment(s);
}

/* ------------------------------------------------------------------ year end */
function logEvent(s: GameState, e: Omit<YearEventLog, 'year'>) {
  s.yearLog.push({ year: s.year, ...e });
}

function outsideRound(s: GameState, c: Company, amount: number, pre: number) {
  c.cap = issueShares(c.cap, [{ id: 'outside', amount }], Math.max(pre, 1));
  c.fin.cash = r2(c.fin.cash + amount);
  c.rounds++;
}

function completeRound(s: GameState, c: Company, total: number, pre: number, playerBuy: number, rivalsPro: boolean, rng: Rng) {
  const buyers: { id: string; amount: number }[] = [];
  if (playerBuy > 0) buyers.push({ id: PLAYER, amount: r2(playerBuy) });
  if (rivalsPro) for (const r of RIVALS) {
    const pct = c.cap[r.id] ?? 0;
    const want = r2(pct * total);
    if (pct > 0.02 && s.investors[r.id].cash > want + 10 && rng.chance(0.5)) buyers.push({ id: r.id, amount: want });
  }
  const bought = buyers.reduce((a, b) => a + b.amount, 0);
  const outside = r2(Math.max(0, total - bought));
  if (outside > 0) buyers.push({ id: 'outside', amount: outside });
  if (buyers.length === 0) return;
  const tot = r2(buyers.reduce((a, b) => a + b.amount, 0));
  executeRound(s, c.id, buyers, tot / (pre + tot), [], 'followon');
}

function resolveOutcome(s: GameState, c: Company, opt: Opt, rng: Rng) {
  const t = tpl(c.id);
  const out = rng.weighted(opt.outcomes, (o) => (typeof o.p === 'function' ? o.p(c, t) : o.p)) ?? opt.outcomes[0];
  return out;
}

function applyOutcomeEffects(s: GameState, c: Company, fx: Fx, byPlayer: boolean, cost: number): void {
  const t = tpl(c.id);
  const oldDebt = c.fin.debt;
  const d = applyFx(c, fx);
  if (cost > 0 && fx.debt && fx.debt < 0) c.fin.cash = r2(Math.max(0, c.fin.cash - (oldDebt - c.fin.debt)));
  if (d.raise) {
    const amt = r2(d.raise * c.valuation);
    completeRound(s, c, amt, c.valuation * 0.95, 0, true, derive(s.seed, 'raise', s.year, c.id));
  }
  if (d.acquire) { payoutExit(s, c.id, 'acquired', c.valuation * d.acquire); s.news.push({ year: s.year, headline: `${t.name} is acquired for ${fmtMoney(c.valuation)}.`, tone: 'up', kind: 'company', industry: t.industry }); }
  else if (d.list) { payoutExit(s, c.id, 'listed', c.valuation * 1.1); s.news.push({ year: s.year, headline: `${t.name} lists on the exchange at ${fmtMoney(c.valuation)}.`, tone: 'up', kind: 'company', industry: t.industry }); }
  if (d.sell && byPlayer) sellStake(s, PLAYER, c.id, d.sell.frac, d.sell.priceMult);
  if (d.rep && byPlayer) s.investors[PLAYER].reputation = clamp(s.investors[PLAYER].reputation + d.rep, 0, 100);
}

function recordSupport(s: GameState, c: Company, adv: number) {
  if (adv <= 0) return;
  s.advisoryUsed += adv;
  s.stats.supports += adv;
  const pos = s.investors[PLAYER].positions[c.id];
  if (pos) pos.support += adv;
  c.mod.support = clamp(c.mod.support + 0.5 * adv * (ARCHETYPES[s.archetype].supportMult), 0, 2.5);
}

function followOn(s: GameState, c: Company, cost: number): Res {
  const pre = Math.max(c.valuation, 1);
  const equity = cost / (pre + cost);
  const res = executeRound(s, c.id, [{ id: PLAYER, amount: cost }], equity, [], 'followon');
  return res.ok ? OK : fail(res.reason);
}

/** What an option could lead to, in words: the best case, the worst case and a rough sense of the odds. Never a guarantee. */
function riskInfo(o: Opt, c: Company, t: StartupTemplate): { odds: 'good' | 'even' | 'long'; up: string; down: string } {
  const score = (fx: Fx) => (fx.g ?? 0) * 3 + ((fx.vm ?? 1) - 1) * 2 + (fx.surv ?? 0) * 3 + (fx.acquire ? 1 : 0) + (fx.list ? 1 : 0) + (fx.raise ? 0.4 : 0) + (fx.m ?? 0) * 2 - (fx.opex ?? 0) * 0.5 + ((fx.revMult ?? 1) - 1) - (fx.founderGone ? 0.3 : 0) - (fx.fraud ? 1 : 0) - (fx.closeAs ? 1 : 0) + (fx.exec ?? 0) * 0.01;
  const outs = o.outcomes.map((x) => ({ p: typeof x.p === 'function' ? x.p(c, t) : x.p, text: x.text, s: score(x.fx) }));
  const tot = outs.reduce((a, b) => a + b.p, 0) || 1;
  const pGood = outs.filter((x) => x.s > 0.01).reduce((a, b) => a + b.p, 0) / tot;
  const best = outs.reduce((a, b) => (b.s > a.s ? b : a));
  const worst = outs.reduce((a, b) => (b.s < a.s ? b : a));
  return { odds: pGood >= 0.62 ? 'good' : pGood >= 0.38 ? 'even' : 'long', up: best.text, down: worst.text };
}

function rollCompanyEvent(s: GameState, c: Company, rng: Rng, decisions: { n: number }, force = false): void {
  const t = tpl(c.id);
  const yrs = s.year - c.year0;
  const x = { year: s.year, playerHeld: pctOf(s, PLAYER, c.id) >= STAKE_DECISION };
  let ev: CoEvent | undefined;
  if (t.destiny === 'fraud' && !c.flags.fraud && yrs >= 2 && yrs <= 4 && rng.chance(0.7)) ev = CO_EVENTS.find((e) => e.id === 'misconduct');
  else if (force || rng.chance(0.5)) {
    ev = rng.weighted(CO_EVENTS, (e) => {
      if (e.id === 'founder_resigns' && c.flags.founderGone) return 0;
      if (force && (e.opts.length < 2 || e.id === 'secondary_offer')) return 0;
      let w = e.w(c, t, s.market, x);
      if (e.id === 'misconduct' && t.destiny !== 'fraud') w *= 0.3;
      if (t.destiny === 'fragile' && !e.good) w *= 1.5;
      if (t.destiny === 'rocket' && e.good) w *= 1.4;
      if (t.destiny === 'meh' && e.good) w *= 0.8;
      return w;
    }) ?? undefined;
  }
  if (!ev) return;
  if (x.playerHeld && ev.opts.length > 1 && decisions.n < s.decisionCap) {
    decisions.n++;
    s.pending.push({
      id: `${ev.id}:${c.id}:${s.year}`, evId: ev.id, companyId: c.id, title: ev.title, body: ev.body(c, t), year: s.year, kind: 'decision',
      options: ev.opts.map((o) => ({ label: o.label, hint: o.hint, cost: o.cost ? r2(o.cost(c, t)) : 0, adv: o.adv ?? 0, ...riskInfo(o, c, t) })),
    });
    return;
  }
  if (ev.id === 'secondary_offer') return;
  const opt = ev.opts[Math.min(ev.auto, ev.opts.length - 1)];
  const out = resolveOutcome(s, c, opt, rng);
  applyOutcomeEffects(s, c, out.fx, false, 0);
  if (c.status === 'active' || c.exit) {
    logEvent(s, { companyId: c.id, title: `${t.name}: ${ev.title}`, text: out.text, tone: ev.good ? 'good' : 'neutral' });
    c.updates.push({ year: s.year, text: `${ev.title}. ${out.text}` });
  }
}

export function endYear(s: GameState): Res {
  s.yearLog = [];
  s.pending = [];
  s.yStage = 'events';
  const decisions = { n: 0 };
  const ids = Object.keys(s.companies).sort();
  const forced = s.forceCrisis ? ids.filter((i) => s.companies[i].status === 'active' && pctOf(s, PLAYER, i) >= STAKE_DECISION).sort((a, b) => pctOf(s, PLAYER, b) * s.companies[b].valuation - pctOf(s, PLAYER, a) * s.companies[a].valuation)[0] : undefined;
  for (const id of ids) {
    const c = s.companies[id];
    if (c.status !== 'active') continue;
    const t = tpl(id);
    const rng = derive(s.seed, 'sim', s.year, id);
    const stake = pctOf(s, PLAYER, id) > 0.01;
    stepCompany(c, t, { year: s.year, market: s.market, difficulty: s.difficulty, archetype: s.archetype, playerStake: stake && !!s.investors[PLAYER].positions[id] }, rng);
    for (const evId of s.market.shocks) {
      const w = WORLD_EVENTS.find((e) => e.id === evId);
      const fx = w?.fx?.(c, t);
      if (fx) applyFx(c, fx);
    }
    // emerging-industry survival edge for the Visionary
    if (stake && ARCHETYPES[s.archetype].emergingSurv) c.mod.surv = Math.max(c.mod.surv, ARCHETYPES[s.archetype].emergingSurv * 0.5);
    rollCompanyEvent(s, c, rng, decisions, id === forced);
  }
  s.phase = 'crisis';
  if (s.pending.length === 0) return fundingPass(s);
  return OK;
}

function fundingPass(s: GameState): Res {
  s.yStage = 'funding';
  const decisions = { n: s.pending.length };
  const cap = s.decisionCap + (s.mode === 'career' ? 2 : 0);
  for (const id of Object.keys(s.companies).sort()) {
    const c = s.companies[id];
    if (c.status !== 'active') continue;
    const t = tpl(id);
    const rng = derive(s.seed, 'fund', s.year, id);
    const f = c.fin;
    const burn = monthlyBurn(c);
    const held = pctOf(s, PLAYER, id);
    const q = quality(c, t);
    if (f.cash < 0) {
      const need = r2(-f.cash + burn * 12);
      f.cash = 0;
      c.flags.distress = true;
      if (held >= STAKE_DECISION && decisions.n < cap) {
        decisions.n++;
        s.pending.push({
          id: `cash_crisis:${id}:${s.year}`, evId: 'cash_crisis', companyId: id, title: CRISIS_TITLE, body: crisisBody(c, t, need), year: s.year, kind: 'decision', data: { need, pre: Math.max(c.valuation * 0.6, 1) },
          options: [
            { label: 'Provide additional funding', hint: 'You invest at a distressed valuation. Survival is not guaranteed.', cost: need, adv: 0 },
            { label: 'Recommend aggressive cost reductions', hint: 'Cuts opex by a quarter; may stretch the runway but slows growth.', cost: 0, adv: 1 },
            { label: 'Introduce an external investor', hint: 'Uses your network. Success depends on market funding conditions; dilutes you.', cost: 0, adv: 1 },
            { label: 'Refuse to provide support', hint: 'The founder must fend for themselves.', cost: 0, adv: 0 },
          ],
        });
        continue;
      }
      autoDistress(s, c, need, rng, 1);
      continue;
    }
    if (f.profit < 0 && runwayMonths(c) < 14 && c.rounds < 6) {
      const pRaise = clamp(0.1 + 0.5 * q + 0.5 * s.market.funding, 0.05, 0.95);
      if (rng.chance(pRaise)) {
        const amount = r2(clamp(burn * 20, 10, 0.35 * c.valuation));
        const pre = r2(c.valuation * (s.market.funding < 0.4 ? 0.8 : 0.97));
        if (held >= STAKE_DECISION && decisions.n < cap) {
          decisions.n++;
          const pro = r2(held * amount);
          s.pending.push({
            id: `followon_round:${id}:${s.year}`, evId: 'followon_round', companyId: id, title: 'Follow-on funding round', year: s.year, kind: 'decision', data: { amount, pre, pct: held },
            body: `${t.name} is raising ${fmtMoney(amount)} at a ${fmtMoney(pre)} pre-money valuation. You hold ${(held * 100).toFixed(1)}% and have pro-rata rights worth ${fmtMoney(pro)}. Declining means you will be diluted.`,
            options: [
              { label: 'Take your full pro-rata', hint: 'Maintains your ownership percentage.', cost: pro, adv: 0 },
              { label: 'Take half your pro-rata', hint: 'Partial participation; some dilution.', cost: r2(pro / 2), adv: 0 },
              { label: 'Decline and be diluted', hint: 'Conserve cash; stake shrinks.', cost: 0, adv: 0 },
            ],
          });
        } else {
          completeRound(s, c, amount, pre, 0, true, rng);
          logEvent(s, { companyId: id, title: `${t.name} raises ${fmtMoney(amount)}`, text: `A new round at ${fmtMoney(pre)} pre-money extends the runway.`, tone: 'good' });
          c.updates.push({ year: s.year, text: `Raised ${fmtMoney(amount)} at ${fmtMoney(pre)} pre-money.` });
        }
      }
    }
  }
  if (s.pending.length === 0) return finalizeYear(s);
  return OK;
}

function autoDistress(s: GameState, c: Company, need: number, rng: Rng, mult: number): void {
  const t = tpl(c.id);
  const q = quality(c, t);
  const p = clamp((0.3 + 0.45 * q + 0.4 * s.market.funding - (c.fin.debt > c.fin.revenue * 0.5 ? 0.1 : 0)) * mult, 0.03, 0.85);
  if (rng.chance(p)) {
    const pre = Math.max(c.valuation * 0.5, 1);
    completeRound(s, c, need, pre, 0, true, rng);
    c.flags.distress = false;
    c.mod.valMult *= 0.85;
    logEvent(s, { companyId: c.id, title: `${t.name} survives a rescue round`, text: `A bridge round of ${fmtMoney(need)} at a heavy discount keeps the lights on.`, tone: 'neutral' });
    c.updates.push({ year: s.year, text: `Emergency round of ${fmtMoney(need)} at a distressed valuation.` });
  } else bankrupt(s, c);
}

function bankrupt(s: GameState, c: Company): void {
  const t = tpl(c.id);
  const held = pctOf(s, PLAYER, c.id) > 0 && !!s.investors[PLAYER].positions[c.id] && !s.investors[PLAYER].positions[c.id].closed;
  writeOff(s, c.id);
  c.updates.push({ year: s.year, text: 'Ran out of cash and entered liquidation.' });
  logEvent(s, { companyId: c.id, title: `${t.name} collapses`, text: 'The company ran out of cash and entered liquidation. Equity holders recover nothing.', tone: 'bad' });
  s.news.push({ year: s.year, headline: `${t.name} shuts down after failing to raise funds.`, tone: 'down', kind: 'company', industry: t.industry });
  if (held) s.investors[PLAYER].reputation = clamp(s.investors[PLAYER].reputation - 2, 0, 100);
}

export function resolveEvent(s: GameState, pendingId: string, optIdx: number): Res {
  const pi = s.pending.findIndex((p) => p.id === pendingId);
  if (pi < 0) return fail('That decision is no longer pending.');
  const p = s.pending[pi];
  const opt = p.options[optIdx];
  if (!opt) return fail('Invalid option.');
  const player = s.investors[PLAYER];
  if (opt.cost > player.cash + 1e-9) return fail('You do not have enough capital for that option.');
  if (opt.adv > 0 && s.advisoryUsed + opt.adv > advisoryCap(s)) return fail('No advisory capacity left this year.');
  const c = s.companies[p.companyId];
  const t = tpl(c.id);
  const rng = derive(s.seed, 'res', s.year, p.id);
  let text = '';
  let tone: YearEventLog['tone'] = 'neutral';
  if (p.evId === 'cash_crisis') {
    const need = p.data!.need!;
    const q = quality(c, t);
    if (optIdx === 0) {
      const eq = opt.cost / (p.data!.pre! + opt.cost);
      const r = executeRound(s, c.id, [{ id: PLAYER, amount: opt.cost }], eq, [], 'followon');
      if (!r.ok) return fail(r.reason);
      c.flags.distress = false;
      c.positionNote = 'rescued';
      const ok = rng.chance(clamp(0.45 + 0.45 * q, 0.3, 0.85));
      if (ok) { applyFx(c, { surv: 0.05, g: 0.02 }); text = `Your emergency funding stabilises ${t.name}. The founder is deeply grateful.`; tone = 'good'; player.reputation = clamp(player.reputation + 3, 0, 100); }
      else { applyFx(c, { surv: -0.12, g: -0.1, vm: 0.9 }); text = `The cash buys time, but ${t.name} remains fragile.`; tone = 'bad'; player.reputation = clamp(player.reputation + 1, 0, 100); }
    } else if (optIdx === 1) {
      recordSupport(s, c, opt.adv);
      const ok = rng.chance(clamp(0.3 + 0.35 * (c.traits.discipline / 100) + 0.2 * (c.traits.execution / 100), 0.2, 0.8));
      if (ok) { applyFx(c, { opex: -0.25, g: -0.1 }); c.fin.cash = r2(need * 0.4); c.flags.distress = false; text = 'Deep cuts plus stretched supplier credit keep the company alive — smaller, but alive.'; tone = 'good'; player.reputation = clamp(player.reputation + 1, 0, 100); }
      else { bankrupt(s, c); text = 'The cuts are not enough. The company collapses.'; tone = 'bad'; }
    } else if (optIdx === 2) {
      recordSupport(s, c, opt.adv);
      const ok = rng.chance(clamp(0.2 + 0.55 * s.market.funding + 0.1 * (player.reputation / 100), 0.1, 0.8));
      if (ok) { completeRound(s, c, need, p.data!.pre!, 0, true, rng); c.flags.distress = false; text = 'Your introduction lands a new investor. The round dilutes you, but the company lives.'; tone = 'good'; player.reputation = clamp(player.reputation + 2, 0, 100); c.positionNote = 'rescued'; }
      else { bankrupt(s, c); text = 'No investor bites. The company collapses.'; tone = 'bad'; }
    } else {
      autoDistress(s, c, need, rng, 0.6);
      text = c.status === 'bankrupt' ? 'Without your support the company could not raise funds and collapsed.' : 'The founder scrapes together a distressed rescue without you.';
      tone = c.status === 'bankrupt' ? 'bad' : 'neutral';
      player.reputation = clamp(player.reputation - 1, 0, 100);
    }
  } else if (p.evId === 'followon_round') {
    const pro = p.options[0].cost;
    const buy = optIdx === 0 ? pro : optIdx === 1 ? opt.cost : 0;
    completeRound(s, c, p.data!.amount!, p.data!.pre!, buy, true, rng);
    text = buy > 0 ? `You invest ${fmtMoney(buy)} in the round.` : `You decline; your stake is diluted.`;
    if (buy === 0) player.reputation = clamp(player.reputation - 0.5, 0, 100);
    c.updates.push({ year: s.year, text: `Raised ${fmtMoney(p.data!.amount!)} at ${fmtMoney(p.data!.pre!)} pre-money.` });
  } else {
    const ev = CO_EVENTS.find((e) => e.id === p.evId)!;
    const o = ev.opts[optIdx];
    if (opt.cost > 0) { const r = followOn(s, c, opt.cost); if (!r.ok) return r; }
    recordSupport(s, c, opt.adv);
    const out = resolveOutcome(s, c, o, rng);
    applyOutcomeEffects(s, c, out.fx, true, opt.cost);
    text = out.text;
    tone = ev.good && !(out.fx.g && out.fx.g < 0) ? 'good' : 'neutral';
  }
  s.pending.splice(pi, 1);
  s.season.last = { title: `${t.name}: ${p.title}`, text: `${opt.label}. ${text}`, tone };
  logEvent(s, { companyId: c.id, title: `${t.name}: ${p.title}`, text: `${opt.label}. ${text}`, tone });
  c.updates.push({ year: s.year, text: `${p.title}. ${text}` });
  if (s.pending.length === 0) return s.yStage === 'events' ? fundingPass(s) : finalizeYear(s);
  return OK;
}

export function finalizeYear(s: GameState): Res {
  s.yStage = 'done';
  for (const id of Object.keys(s.companies).sort()) {
    const c = s.companies[id];
    if (c.status !== 'active') {
      if (c.exit?.year === s.year && (c.hist[c.hist.length - 1].year !== s.year || c.hist[c.hist.length - 1].valuation !== c.exit.equityValue)) c.hist.push({ year: s.year, revenue: c.fin.revenue, profit: c.fin.profit, cash: c.fin.cash, valuation: c.exit.equityValue, gm: c.fin.gm, growth: c.fin.growth });
      continue;
    }
    const t = tpl(id);
    if (c.fin.cash < 0) c.fin.cash = 0;
    remark(c, t, s.market);
    const rng = derive(s.seed, 'ipo', s.year, id);
    if (c.valuation >= 30000 && c.fin.profit > 0 && c.fin.growth > 0.15 && s.market.phase !== 'recession' && s.year >= c.year0 + 2 && rng.chance(0.22)) {
      payoutExit(s, id, 'listed', c.valuation * 0.97);
      s.news.push({ year: s.year, headline: `${t.name} goes public to a strong reception, valued at ${fmtMoney(c.valuation)}.`, tone: 'up', kind: 'company', industry: t.industry });
      logEvent(s, { companyId: id, title: `${t.name} lists on the exchange`, text: `The IPO values the company at ${fmtMoney(c.valuation)}. Investors are paid out.`, tone: 'good' });
      c.updates.push({ year: s.year, text: 'Completed an IPO.' });
    } else {
      c.hist.push({ year: s.year, revenue: c.fin.revenue, profit: c.fin.profit, cash: c.fin.cash, valuation: c.valuation, gm: c.fin.gm, growth: c.fin.growth });
      if (c.valuation >= 100000 && (pctOf(s, PLAYER, id) > 0)) c.updates.push({ year: s.year, text: 'Crossed a ₹1,000 crore valuation.' });
    }
  }
  // reputation updates
  const player = s.investors[PLAYER];
  for (const pos of Object.values(player.positions)) {
    const c = s.companies[pos.companyId];
    if (c.exit?.year === s.year && c.exit.kind !== 'bankrupt') {
      const moic = pos.investedTotal > 0 ? pos.proceedsTotal / pos.investedTotal : 0;
      if (moic >= 1) player.reputation = clamp(player.reputation + Math.min(5, 1 + moic), 0, 100);
    }
  }
  for (const inv of Object.values(s.investors)) {
    const st = investorStats(s, inv.id);
    if (inv.id === PLAYER) {
      if (st.invested > 0 && st.moic >= 1.5) inv.reputation = clamp(inv.reputation + 1, 0, 100);
      if (st.invested > 0 && st.moic < 0.7) inv.reputation = clamp(inv.reputation - 1.5, 0, 100);
    } else if (st.invested > 0) inv.reputation = clamp(inv.reputation + (st.moic >= 1.3 ? 1 : st.moic < 0.8 ? -1 : 0), 20, 95);
  }
  const snap: GameState['snapshots'][number] = { year: s.year, rows: {} };
  for (const inv of Object.values(s.investors)) {
    const st = investorStats(s, inv.id);
    snap.rows[inv.id] = { netWorth: st.netWorth, cash: st.cash, portfolio: st.portfolio, realized: st.realized, unrealized: st.unrealized, invested: st.invested, atWork: st.atWork, active: st.active, exits: st.exits, failures: st.failures, reputation: inv.reputation };
  }
  s.snapshots.push(snap);
  s.reportLog = s.yearLog.slice();
  checkAchievements(s);
  return afterYear(s);
}

/* ------------------------------------------------------------------ years pass (advance segments) */
function rollToNextYear(s: GameState): void {
  s.year++;
  const rng = derive(s.seed, 'market', s.year);
  const m = nextMarket(s.market, rng, s.difficulty === 'beginner' ? 0.8 : s.difficulty === 'ruthless' ? 1.3 : 1);
  const shocks: string[] = [];
  const pick = (scope: 'macro' | 'industry', p: number) => {
    if (!rng.chance(p)) return;
    const e = rng.weighted(WORLD_EVENTS.filter((w) => w.scope === scope && !shocks.includes(w.id)), (w) => w.w(m));
    if (e) { e.env?.(m); shocks.push(e.id); }
  };
  pick('macro', s.difficulty === 'ruthless' ? 0.75 : 0.55);
  pick('industry', 0.7);
  if (s.difficulty === 'ruthless') pick('industry', 0.4);
  m.funding = clamp(m.funding, 0.05, 1); m.demand = clamp(m.demand, 0.55, 1.4);
  m.shocks = shocks;
  const news = marketNews(s.market, m, s.year);
  for (const id of shocks) { const w = WORLD_EVENTS.find((e) => e.id === id)!; news.push({ year: s.year, headline: w.headline, tone: w.tone, kind: w.scope === 'macro' ? 'macro' : 'sector', industry: w.industries?.[0] }); }
  s.market = m;
  s.marketHist.push(m);
  s.news.push(...news);
  s.yearLog = [];
  s.pending = [];
}

function startAdvance(s: GameState): Res {
  const seg = s.season.plan[s.season.seg];
  if (!seg || seg.kind !== 'advance') return fail('There is nothing to advance.');
  s.season.adv = { seg: s.season.seg, from: s.year, left: seg.years, before: snapshotBefore(s) };
  s.room = null;
  return runNextYear(s);
}

function runNextYear(s: GameState): Res {
  const adv = s.season.adv!;
  const seg = s.season.plan[adv.seg];
  const crisis = seg.kind === 'advance' && seg.crisis && adv.left === 1;
  s.decisionCap = s.mode === 'career' ? 4 : crisis ? CRISIS_CAP : 0;
  s.forceCrisis = s.mode !== 'career' && crisis;
  s.advisoryUsed = 0;
  return endYear(s);
}

function afterYear(s: GameState): Res {
  const adv = s.season.adv;
  if (!adv) { s.phase = 'reveal'; return OK; }
  adv.left--;
  if (s.year >= GAME_YEARS) return completeAdvance(s, true);
  rollToNextYear(s);
  if (adv.left > 0) return runNextYear(s);
  return completeAdvance(s, false);
}

/** Sharks learn from results: sectors that paid are pursued, sectors that burned them are shunned. */
function learnRivals(s: GameState): void {
  for (const r of RIVALS) {
    const adj: Partial<Record<StartupTemplate['industry'], number>> = {};
    for (const p of Object.values(s.investors[r.id].positions)) {
      if (p.investedTotal <= 0) continue;
      const c = s.companies[p.companyId];
      const live = c.status === 'active' && !p.closed ? (c.cap[r.id] ?? 0) * c.valuation : 0;
      const moic = (p.proceedsTotal + live) / p.investedTotal;
      const ind = tpl(p.companyId).industry;
      adj[ind] = clamp((adj[ind] ?? 0) + (moic >= 2 ? 0.12 : moic < 0.6 ? -0.15 : 0), -0.4, 0.4);
    }
    s.season.rivalAdj[r.id] = adj;
  }
}

function completeAdvance(s: GameState, ended: boolean): Res {
  const adv = s.season.adv!;
  const seg = s.season.plan[adv.seg];
  const years = ended ? s.year - adv.from + 1 : s.year - adv.from;
  learnRivals(s);
  s.season.adv = null;
  s.decisionCap = 0;
  s.forceCrisis = false;
  s.yStage = 'done';
  s.reveal = buildReveal(s, adv, seg.kind === 'advance' ? seg.reveal : 'annual', years, ended);
  s.revealLog.push(s.reveal);
  s.season.seg++;
  s.phase = ended ? 'ended' : 'reveal';
  checkAchievements(s, ended);
  return OK;
}

/** After a reveal: on to the next round of pitches. */
export function continueAfterReveal(s: GameState): Res {
  if (s.phase !== 'reveal') return fail('Nothing to continue.');
  s.reveal = null;
  s.phase = 'room';
  return enterSegment(s);
}

export function dismissBanner(s: GameState): Res { s.season.banner = null; return OK; }


/* ------------------------------------------------------------------ portfolio actions */
export interface SupportAction { id: string; label: string; desc: string; adv: number }
export const SUPPORT_ACTIONS: SupportAction[] = [
  { id: 'distribution', label: 'Improve distribution', desc: 'Open doors to retailers and channels.', adv: 1 },
  { id: 'partners', label: 'Introduce strategic partners', desc: 'Broker alliances with larger companies.', adv: 1 },
  { id: 'costs', label: 'Recommend cost reductions', desc: 'Trim opex; slight growth drag.', adv: 1 },
  { id: 'marketing', label: 'Support marketing expansion', desc: 'Push into new customer segments.', adv: 1 },
  { id: 'ops', label: 'Provide operational guidance', desc: 'Improve execution and financial discipline.', adv: 1 },
  { id: 'recruit', label: 'Help recruit executives', desc: 'Bring in senior talent.', adv: 1 },
];
export function supportCompany(s: GameState, companyId: string, actionId: string): Res {
  if (s.phase === 'ended' || s.phase === 'crisis') return fail('Not available right now.');
  const c = s.companies[companyId];
  const a = SUPPORT_ACTIONS.find((x) => x.id === actionId);
  if (!c || c.status !== 'active' || !a) return fail('Invalid target.');
  if (pctOf(s, PLAYER, companyId) <= 0) return fail('You do not own a stake in this company.');
  if (s.advisoryUsed + a.adv > advisoryCap(s)) return fail('No advisory capacity left this year.');
  const key = `${companyId}:${actionId}`;
  if (s.supportLog.includes(key)) return fail('You already did that for this company this year.');
  const rng = derive(s.seed, 'sup', s.year, companyId, actionId);
  const t = tpl(companyId);
  recordSupport(s, c, a.adv);
  const good = rng.chance(0.62 + 0.15 * (c.traits.adaptability / 100) - 0.05);
  let msg = '';
  switch (actionId) {
    case 'distribution': if (good) { applyFx(c, { g: 0.06 }); msg = 'New channels open up.'; } else msg = 'The introductions go nowhere this year.'; break;
    case 'partners': if (good) { applyFx(c, { g: 0.04, vm: 1.03 }); msg = 'A partnership gains traction.'; } else msg = 'No partner commits.'; break;
    case 'costs': applyFx(c, { opex: good ? -0.07 : -0.03, g: -0.015 }); msg = 'Opex is trimmed.'; break;
    case 'marketing': if (good) { applyFx(c, { g: 0.05, opex: 0.015 }); msg = 'The campaign lifts demand.'; } else { applyFx(c, { opex: 0.015 }); msg = 'The campaign underdelivers.'; } break;
    case 'ops': applyFx(c, { exec: good ? 3 : 1, disc: good ? 4 : 1 }); msg = 'Processes tighten.'; break;
    case 'recruit': if (good) { applyFx(c, { exec: 4 }); msg = 'A strong executive joins.'; } else msg = 'The search finds no one suitable.'; break;
  }
  c.updates.push({ year: s.year, text: `${a.label}: ${msg}` });
  s.supportLog.push(key);
  s.yearLog.push({ year: s.year, companyId, title: `You: ${a.label} at ${t.name}`, text: msg, tone: 'neutral' });
  s.investors[PLAYER].reputation = clamp(s.investors[PLAYER].reputation + 0.3, 0, 100);
  return OK;
}

export function investFollowOn(s: GameState, companyId: string, amount: number): Res {
  if (s.phase === 'ended' || s.phase === 'crisis') return fail('Not available right now.');
  const c = s.companies[companyId];
  if (!c || c.status !== 'active') return fail('Company is not active.');
  if (pctOf(s, PLAYER, companyId) <= 0) return fail('You do not own a stake in this company.');
  amount = r2(amount);
  if (!(amount > 0)) return fail('Enter an amount.');
  if (amount > s.investors[PLAYER].cash) return fail('You cannot invest more than your available capital.');
  const r = followOn(s, c, amount);
  if (r.ok) c.updates.push({ year: s.year, text: `You invested a further ${fmtMoney(amount)} at ${fmtMoney(c.valuation)}.` });
  return r;
}

export function sellPosition(s: GameState, companyId: string, frac: number): Res & { price?: number } {
  if (s.phase === 'ended' || s.phase === 'crisis') return fail('Not available right now.');
  const c = s.companies[companyId];
  if (!c || c.status !== 'active' || pctOf(s, PLAYER, companyId) <= 0) return fail('Nothing to sell.');
  const mult = clamp(0.7 + 0.2 * s.market.funding, 0.7, 0.9);
  const price = sellStake(s, PLAYER, companyId, frac, mult);
  c.updates.push({ year: s.year, text: `You sold ${(frac * 100).toFixed(0)}% of your stake in a secondary for ${fmtMoney(price)}.` });
  return { ok: true, price };
}
export const secondaryDiscount = (s: GameState) => clamp(0.7 + 0.2 * s.market.funding, 0.7, 0.9);

/** Invariants + sanity for tests / simulators */
export const validate = (s: GameState) => checkInvariants(s);
export { netWorth, evaluateOffer, founderCounter, founderTheta };
export type { PendingEvent, Perk };

/* ------------------------------------------------------------------ migration of version-1 (10-year career) saves */
export function migrateLegacy(old: Record<string, any>): GameState | null {
  try {
    const plan = buildPlan('career');
    const pitchIdx: number = old.pitchIdx ?? 0;
    const year: number = old.year ?? 1;
    const s = {
      ...old,
      version: SAVE_VERSION, mode: 'career', pitchNo: (year - 1) * 3 + pitchIdx, decisionCap: 0, forceCrisis: false, reveal: null, revealLog: [],
      stats: { questions: 0, reports: 0, lowballs: 0, stolen: 0, contrarian: 0, emerging: 0, joint: 0, passes: 0, stretch: 0, passStreak: 0, ...old.stats },
      season: { mode: 'career', plan, seg: (year - 1) * 2, inSeg: pitchIdx, banner: null, adv: null, last: null, used: [], shown: [], pass: {}, rivalAdj: {}, moments: [] },
    } as unknown as GameState & { pitchIdx?: number };
    delete s.pitchIdx;
    const phase: string = old.phase;
    if (phase === 'ended') s.phase = 'ended';
    else if (phase === 'report') {
      // the year was finished; carry on into next year's pitches via a short reveal
      s.phase = 'reveal';
      s.season.seg = year * 2;
      if (year < GAME_YEARS) rollToNextYear(s);
      s.reveal = { kind: 'annual', title: `Year ${year} in review`, sub: 'A year of results.', yearFrom: year, yearTo: year, cards: [], headlines: [], standings: [], sharkLines: [] };
    } else if (phase === 'crisis') s.phase = 'crisis';
    else if (phase === 'deal') s.phase = 'deal';
    else s.phase = 'room';
    const room = s.room;
    if (room) {
      const t = STARTUP_BY_ID[room.startupId];
      const first = room.chat.find((m) => m.who === 'founder');
      Object.assign(room, { step: room.stage === 'done' ? 'done' : room.stage === 'negotiate' ? 'decide' : 'probe', pitch: first?.text ?? '', tell: '', qs: pickQuestions(t, s.seed), interest: Object.fromEntries(Object.entries(room.plans ?? {}).map(([k, v]) => [k, (v as { conviction: number }).conviction])), rivalLed: false, no: s.pitchNo + 1 });
    }
    if (s.phase === 'room' && !s.room) {
      s.season.banner = null;
      seedRound(s, 3);
      openRoom(s);
    }
    return s;
  } catch { return null; }
}
