import { fmtMoney } from './finance';
import { STARTUP_BY_ID } from './data/startups';
import type { GameState } from './types';

/** The eight ideas the guided demo walks through. A chip lights up when its scene has been shown. */
export const CONCEPTS = [
  { id: 'pitch', label: 'The pitch & valuation' },
  { id: 'dd', label: 'Due diligence' },
  { id: 'sharks', label: 'Rival sharks' },
  { id: 'deal', label: 'Negotiation' },
  { id: 'walk', label: 'Walking away' },
  { id: 'time', label: 'Time jumps' },
  { id: 'crisis', label: 'Crisis calls' },
  { id: 'score', label: 'Scoring' },
] as const;
export type Concept = (typeof CONCEPTS)[number]['id'];

export interface Scene { key: string; concept: Concept; head: string; text: string }

const pct = (e: number) => `${(e * 100).toFixed(2).replace(/\.?0+$/, '')}%`;

/** What the player should notice right now. Pure function of the game state, so a refresh keeps the guide in step. */
export function demoScene(g: GameState): Scene | null {
  if (g.mode !== 'demo') return null;
  if (g.phase === 'crisis') return { key: 'crisis', concept: 'crisis', head: 'A crisis call', text: 'Big moments become decisions. Each option shows its cost and its odds, and none is free. Selling realises a gain in cash; backing a company risks more of yours.' };
  if (g.phase === 'reveal' && g.reveal) {
    const y = g.reveal.yearTo;
    if (y <= 3) return { key: 'reveal1', concept: 'time', head: 'Time jumps forward', text: 'The simulation runs a year. Every number on these cards is real engine output: revenue, what your stake is worth, and the multiple on your money. Companies you passed on show up too, as dodged bullets or missed chances.' };
    return { key: 'reveal2', concept: 'time', head: 'The table moves', text: 'Rivals invest alongside you with the same limited cash. Check the standings: your rank depends on what your stakes are worth, not on how many deals you did.' };
  }
  const room = g.room;
  if (!room) return null;
  const t = STARTUP_BY_ID[room.startupId];
  const c = g.companies[room.startupId];
  const post = c.ask.amount / c.ask.equity;
  const id = room.startupId;
  if (g.phase === 'deal' || room.stage === 'done') {
    const w = room.result?.winner;
    if (w === 'player') return { key: 'deal-won', concept: 'deal', head: 'Deal done', text: 'Your cash left your account and the stake went into the ledger. Valuation = money in ÷ equity taken. Paying less per percent than the ask is how you build returns. Your stake is marked to the market, so its paper value can start below what you paid.' };
    if (w === 'rival') return { key: 'deal-lost', concept: 'deal', head: 'A shark took it', text: 'Founders do not always pick the highest bid. Reputation, perks and fit count. You will see later what this company became.' };
    return { key: 'deal-pass', concept: 'walk', head: 'You walked away', text: 'Passing costs nothing now, and the simulation still runs this company. If you were right, you will get a Dodged a Bullet card. If wrong, a Missed Opportunity.' };
  }
  const step = room.step;
  const ask = `${fmtMoney(c.ask.amount)} for ${pct(c.ask.equity)} values the company at ${fmtMoney(post)}`;
  if (step === 'intro') {
    if (id === 'glowvedic') return { key: 'glow-intro', concept: 'pitch', head: 'Act one: the pitch', text: `${ask}. Money for equity: ask ÷ equity gives the valuation. You only see revenue, growth and one headline metric. The rest is hidden until you ask.` };
    if (id === 'vaultmint') return { key: 'vault-intro', concept: 'pitch', head: 'A smooth talker', text: `Growth of +${Math.round(c.fin.growth * 100)}% and a polished pitch. But ${ask}: about ${(post / c.fin.revenue).toFixed(0)}× its revenue. Is that price sane for what you can see? Charm is not a balance sheet.` };
    if (id === 'kinetiq') return { key: 'kin-intro', concept: 'pitch', head: 'Act two: the unlikely one', text: `Revenue is only ${fmtMoney(c.fin.revenue)}, so it looks small. But growth is +${Math.round(c.fin.growth * 100)}% and the price is modest. Some of the best deals look unimpressive on paper.` };
    if (id === 'fuelup') return { key: 'fuel-intro', concept: 'pitch', head: 'Act three: a founder in need', text: `${ask}. This founder is short of cash and knows it. A desperate seller gives you leverage, but squeezing too hard costs reputation.` };
  }
  if (step === 'probe') {
    if (id === 'vaultmint') return { key: 'vault-probe', concept: 'dd', head: 'Look for red flags', text: 'Ask about profit, debt or trust in the valuation. Red chips are hidden weaknesses. Vague or evasive answers raise suspicion and the sharks notice too.' };
    return { key: 'probe', concept: 'dd', head: 'Due diligence', text: `You have ${room.budgetMax} questions, so choose what matters. Answers are tagged claimed or verified, can be spun, and expose hidden strengths or risks. “Full financials” shows what you have uncovered.` };
  }
  if (step === 'compete') return { key: 'compete', concept: 'sharks', head: 'The sharks react', text: 'Each shark has a taste: Arjun pays up for tech, Meera loves consumer brands, Vikram wants margins, Rhea backs long shots. Interest meters move with every answer, and they bid with real, limited cash.' };
  if (step === 'decide') {
    if (id === 'vaultmint') return { key: 'vault-decide', concept: 'walk', head: 'You can say no', text: 'If the answers did not add up, “I’m out” is a real move that keeps your cash. A bad deal costs more than a missed one.' };
    return { key: 'decide', concept: 'deal', head: 'Negotiate', text: 'Take a ready-made offer or set your own. The gut read shows your odds. The founder weighs money, equity, your reputation, perks and rival bids. Rounds are limited, so every counter matters. Try “Make a better offer”.' };
  }
  void t;
  return null;
}

