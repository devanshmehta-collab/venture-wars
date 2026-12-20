export type Industry =
  | 'luxury' | 'd2c' | 'electronics' | 'food' | 'ai' | 'saas' | 'health' | 'fintech' | 'realestate' | 'ev'
  | 'logistics' | 'edu' | 'gaming' | 'pet' | 'mfg' | 'sustain' | 'travel' | 'qcom' | 'beauty' | 'robotics';
export type Difficulty = 'beginner' | 'professional' | 'ruthless';
export type ArchetypeId = 'growth' | 'value' | 'strategic' | 'visionary';
export type PersonalityId =
  | 'visionary' | 'desperate' | 'serial' | 'naive' | 'aggressive' | 'technical' | 'honest' | 'charismatic' | 'bootstrapper' | 'unrealistic';
export type Pricing = 'cheap' | 'fair' | 'rich' | 'absurd';
export type Destiny = 'rocket' | 'solid' | 'meh' | 'fragile' | 'fraud';
export type BizKind = 'saas' | 'retail' | 'hardware' | 'marketplace' | 'services' | 'fintech' | 'asset' | 'content';

export interface Traits {
  honesty: number; communication: number; intelligence: number; execution: number; discipline: number;
  riskTolerance: number; adaptability: number; negotiation: number; emotional: number; ambition: number;
}

export interface StartupTemplate {
  id: string; name: string; industry: Industry; kind: BizKind;
  founder: { name: string; gender: 'f' | 'm'; background: string; origin: string };
  desc: string; model: string; personality: PersonalityId; tweak?: Partial<Traits>;
  revenue: number; growth: number; gm: number; pm: number; cash: number; debt: number; // lakh (annual revenue), fractions
  cac: number; retention: number; unit: number; // cac & unit (AOV/ACV) in rupees
  marketCr: number; moat: number; askAmount: number; pricing: Pricing; destiny: Destiny;
  funding: string; own: { founder: number; esop: number; legacy: number };
  use: string[]; strengths: string[]; weaknesses: string[]; competitors: string[]; timing: string;
  topCust?: number; mfg?: string; scale?: number; fullTime?: boolean; personal?: number; challenge?: string;
}

export type FactKey =
  | 'gm' | 'opex' | 'profit' | 'cash' | 'burn' | 'debt' | 'cac' | 'retention' | 'topCust' | 'breakeven' | 'market'
  | 'competitors' | 'moat' | 'timing' | 'why' | 'experience' | 'fullTime' | 'personal' | 'mfg' | 'challenge' | 'scale'
  | 'use' | 's1' | 's2' | 'w1' | 'w2' | 'w3';
export type Trust = 'claimed' | 'verified';

export interface Fin { revenue: number; growth: number; gm: number; opex: number; cash: number; debt: number; profit: number }
export interface YearRec { year: number; revenue: number; profit: number; cash: number; valuation: number; gm: number; growth: number }
export interface Mods { growth: number; margin: number; surv: number; valMult: number; support: number; opexPct: number }
export type CoStatus = 'active' | 'bankrupt' | 'acquired' | 'listed';

export interface Company {
  id: string; traits: Traits; year0: number; status: CoStatus; fin: Fin;
  cap: Record<string, number>; valuation: number; entryPost: number; hist: YearRec[];
  mod: Mods; flags: { founderGone: boolean; fraud: boolean; distress: boolean; revealedFraud: boolean };
  ask: { amount: number; equity: number }; funded: boolean; exit?: { year: number; kind: 'acquired' | 'listed' | 'bankrupt'; equityValue: number };
  updates: { year: number; text: string }[]; rounds: number; positionNote?: string;
}

export interface Position {
  companyId: string; investedTotal: number; cost: number; proceedsTotal: number; realized: number;
  year0: number; entryPost: number; entryPct: number; closed: boolean; support: number; perks: string[];
}

export interface Investor {
  id: string; name: string; cash: number; reputation: number; positions: Record<string, Position>;
  deployedTotal: number; deals: number; wins: number;
}

export type Perk = 'distribution' | 'mentorship' | 'followon' | 'board' | 'network';
export interface Offer { by: string; amount: number; equity: number; perks: Perk[]; partners?: { id: string; share: number }[]; note?: string }
export type Expr = 'neutral' | 'happy' | 'excited' | 'skeptical' | 'angry' | 'nervous' | 'smug' | 'sad' | 'out';
export interface ChatMsg {
  id: number; who: string; text: string; tone?: 'good' | 'bad' | 'neutral' | 'hint' | 'sys';
  /** facial expression of the speaker while saying this */
  expr?: Expr;
  /** the UI holds this line back for a beat (evasive / spun answers) */
  suspense?: boolean;
  kind?: 'insight' | 'offer' | 'banter' | 'result' | 'out';
}
export interface RivalPlan { in: boolean; fair: number; ceiling: number; conviction: number; opened: boolean; withdrawn: boolean; thr?: number; pref?: number; base?: number }

export interface DealRecord {
  startupId: string; year: number; investors: { id: string; amount: number; equity: number }[];
  post: number; pre: number; perks: Perk[]; rounds: number; kind: 'initial' | 'followon' | 'sale';
}

/** Presentation step of a pitch: A intro, B investigation, C competition, D decision. */
export type Step = 'intro' | 'probe' | 'compete' | 'decide' | 'done';

export interface Room {
  startupId: string; stage: 'pitch' | 'negotiate' | 'done'; step: Step; budget: number; budgetMax: number; asked: Record<string, number>;
  ddDone: boolean; revealed: Partial<Record<FactKey, Trust>>; chat: ChatMsg[]; nextMsg: number;
  offers: Record<string, Offer | null>; counter: Offer | null; round: number; maxRounds: number;
  plans: Record<string, RivalPlan>; strategicPitched: boolean; suspicion: number; mood: number; exclusive: boolean;
  visionInsight: boolean; joint: Offer | null; result?: { winner: 'player' | 'rival' | 'none'; deal?: DealRecord; reason: string };
  /** the founder's pitch, 30-60 words */
  pitch: string;
  /** the founder's tell: a line of body language */
  tell: string;
  /** ids of the questions offered for this pitch */
  qs: string[];
  /** each shark's visible interest, 0..1 */
  interest: Record<string, number>;
  /** a rival held the best standing offer at some point */
  rivalLed: boolean;
  /** pitch number in the season (1-based) */
  no: number;
}

export type Phase = 'room' | 'deal' | 'reveal' | 'crisis' | 'ended';

export interface Market {
  year: number; phase: 'bull' | 'bear' | 'recession' | 'recovery' | 'boom'; rate: number; demand: number; funding: number;
  inflation: number; trend: Record<Industry, number>; shocks: string[];
}
export interface NewsItem { year: number; headline: string; kind: 'macro' | 'sector' | 'company' | 'deal'; tone: 'up' | 'down' | 'flat'; industry?: Industry }

export interface PendingEvent {
  id: string; evId: string; companyId: string; title: string; body: string; year: number;
  options: { label: string; hint: string; cost: number; adv: number; odds?: 'good' | 'even' | 'long'; up?: string; down?: string }[]; kind: 'decision'; data?: { need?: number; pre?: number; amount?: number; pct?: number };
}
export interface YearEventLog { year: number; companyId?: string; title: string; text: string; tone: 'good' | 'bad' | 'neutral' }

export interface Snapshot {
  year: number;
  rows: Record<string, { netWorth: number; cash: number; portfolio: number; realized: number; unrealized: number; invested: number; atWork: number; active: number; exits: number; failures: number; reputation: number }>;
}

export interface Stats {
  fairDeals: number; harshDeals: number; supports: number; committed: number; broken: number; walkAways: number; wonByPlayer: number; lostToRival: number;
  negotiationLog: { startupId: string; ratio: number; rounds: number; won: boolean }[];
  /** personality tracking */
  questions: number; reports: number; lowballs: number; stolen: number; contrarian: number; emerging: number; joint: number; passes: number; stretch: number; passStreak: number;
}
export interface Commitment { companyId: string; amount: number; dueYear: number }
export interface Settings { sound: boolean; volume: number; reduceMotion: boolean; hints: boolean; timer: boolean; fastDialogue: boolean }

/* ------------------------------------------------------------------ season structure */
export type RoundKind = 'opening' | 'competition' | 'final' | 'year';
export type Segment =
  | { kind: 'pitches'; n: number; round: RoundKind; title: string; blurb: string }
  | { kind: 'advance'; years: number; reveal: 'first' | 'mid' | 'grand' | 'annual'; crisis: boolean; title: string };
export type Mode = 'season' | 'career' | 'demo';

export interface RevealStat { label: string; from: number; to: number; fmt: 'money' | 'x' | 'pct' | 'num' }
export interface RevealCard {
  id: string; kind: 'held' | 'missed' | 'dodged' | 'rival' | 'exit' | 'collapse';
  companyId?: string; rival?: string; title: string; line: string; quote?: string; outcome: 'boom' | 'steady' | 'flat' | 'struggle' | 'exit' | 'failed';
  stats: RevealStat[]; invested?: number; before?: number; after?: number; moic?: number; series: { year: number; revenue: number; value: number }[];
  tone: 'good' | 'bad' | 'neutral' | 'gold';
}
export interface Standing { id: string; netWorth: number; delta: number; rank: number; prevRank: number }
export interface RevealSeq {
  kind: 'first' | 'mid' | 'grand' | 'annual'; title: string; sub: string; yearFrom: number; yearTo: number;
  cards: RevealCard[]; headlines: string[]; standings: Standing[]; sharkLines: { who: string; text: string }[];
}
export interface AdvanceState {
  seg: number; from: number; left: number;
  before: { rev: Record<string, number>; val: Record<string, number>; nw: Record<string, number>; rank: Record<string, number>; held: string[] };
}

export interface Season {
  mode: Mode; plan: Segment[]; seg: number; inSeg: number;
  banner: string | null; adv: AdvanceState | null; last: { title: string; text: string; tone: 'good' | 'bad' | 'neutral' } | null;
  used: string[];
  /** reveal cards about rejected / lost companies already shown */
  shown: string[];
  /** sharks that made no offer on a company when its pitch closed */
  pass: Record<string, string[]>;
  /** industry preference drift of each rival, learned from outcomes */
  rivalAdj: Record<string, Partial<Record<Industry, number>>>;
  /** accumulated surprise log shown in the finale */
  moments: string[];
}

export interface GameState {
  version: number; seed: number; rngState: number; difficulty: Difficulty; archetype: ArchetypeId; mode: Mode;
  player: { name: string; avatar: number }; year: number; pitchNo: number; phase: Phase;
  investors: Record<string, Investor>; schedule: string[]; companies: Record<string, Company>;
  room: Room | null; market: Market; marketHist: Market[]; news: NewsItem[]; snapshots: Snapshot[];
  yStage: 'events' | 'funding' | 'done'; pending: PendingEvent[]; yearLog: YearEventLog[]; reportLog: YearEventLog[]; deals: DealRecord[]; achievements: string[];
  advisoryUsed: number; commitments: Commitment[]; stats: Stats; exclusive: string[]; passed: string[]; supportLog: string[];
  decisionCap: number; forceCrisis: boolean;
  season: Season; reveal: RevealSeq | null; revealLog: RevealSeq[];
}
