import type { ArchetypeId, Industry, Perk } from '../types';

export interface RivalDef {
  id: string; name: string; title: string; bio: string; color: string; avatar: number;
  pref: Partial<Record<Industry, number>>; risk: number; discipline: number; acumen: number; growthBias: number; profitBias: number;
  perks: Perk[]; style: string; reputation: number; lines: { in: string[]; out: string[]; pricey: string[]; praise: string[] };
}
export const RIVALS: RivalDef[] = [
  { id: 'arjun', name: 'Arjun Malhotra', title: 'The Tech Billionaire', bio: 'Sold his cloud company for $2.1bn. Believes every industry is a software industry waiting to happen.', color: '#6BC9D9', avatar: 11,
    pref: { ai: 1.6, saas: 1.5, robotics: 1.4, fintech: 1.1, gaming: 0.9, edu: 0.7, ev: 0.8 }, risk: 0.7, discipline: 1.5, acumen: 14, growthBias: 1.3, profitBias: 0.4, perks: ['network', 'mentorship'], style: 'Pays up for growth; moves fast.', reputation: 72,
    lines: { in: ['This is where the world is going. I\'m in.', 'Great growth curve. I\'ll write the cheque today.'], out: ['Not enough technology moat. I\'m out.', 'Great business, wrong game for me. Out.'], pricey: ['Even I won\'t pay that. Come back when the numbers catch up.'], praise: ['Growth like this doesn\'t come around often.'] } },
  { id: 'meera', name: 'Meera Kapoor', title: 'The Consumer Brand Expert', bio: 'Built three household-name brands. Knows exactly how to get a product onto every shelf in India.', color: '#E08CA8', avatar: 12,
    pref: { d2c: 1.6, beauty: 1.6, luxury: 1.6, food: 1.3, pet: 1.2, electronics: 0.9, travel: 0.9, qcom: 0.8 }, risk: 0.45, discipline: 1.15, acumen: 12, growthBias: 0.9, profitBias: 0.8, perks: ['distribution', 'network'], style: 'Brand-first; loves repeat purchase.', reputation: 70,
    lines: { in: ['I can put this on 5,000 shelves by Diwali. I\'m in.', 'The brand has soul. I want it.'], out: ['It\'s a commodity, no brand magic. I\'m out.', 'Retention is too weak. I\'m out.'], pricey: ['You\'re valuing a brand that doesn\'t exist yet.'], praise: ['That repeat rate is what real brands are made of.'] } },
  { id: 'vikram', name: 'Vikram Shah', title: 'The Financial Strategist', bio: 'Former CFO and turnaround specialist. Reads cash-flow statements for fun and has never overpaid.', color: '#C6A66B', avatar: 13,
    pref: { mfg: 1.4, logistics: 1.3, realestate: 1.3, food: 1.1, saas: 1.0, health: 1.0, sustain: 0.9, edu: 1.0 }, risk: 0.2, discipline: 1.05, acumen: 9, growthBias: 0.5, profitBias: 1.6, perks: ['board', 'mentorship'], style: 'Disciplined; demands margins and fair prices.', reputation: 75,
    lines: { in: ['The unit economics are defensible. I\'ll back this at the right price.', 'Margins are sound. I\'m in.'], out: ['No path to profit I can model. I\'m out.', 'Too much leverage. Out.'], pricey: ['At that multiple? Please. The maths doesn\'t work.', 'That valuation is fantasy.'], praise: ['Finally, a founder who knows their numbers.'] } },
  { id: 'rhea', name: 'Rhea Sinha', title: 'The Risk Taker', bio: 'Backs founders everyone else rejects. Has two unicorns and eleven write-offs, and calls it a good decade.', color: '#9B8CE0', avatar: 14,
    pref: { robotics: 1.5, sustain: 1.4, gaming: 1.3, health: 1.3, ev: 1.3, ai: 1.1, edu: 0.9, travel: 0.8 }, risk: 0.95, discipline: 1.3, acumen: 13, growthBias: 1.1, profitBias: 0.2, perks: ['network', 'followon'], style: 'Contrarian; loves unconventional founders.', reputation: 62,
    lines: { in: ['Everyone else will pass. That\'s why I want it.', 'Brilliant and slightly insane. I\'m in.'], out: ['Too safe. Nothing here scares me. Out.', 'I back risk, not mediocrity. Out.'], pricey: ['I love risk, not stupidity. Price it sanely.'], praise: ['This founder will either fail spectacularly or change an industry.'] } },
];
export const RIVAL_BY_ID = Object.fromEntries(RIVALS.map((r) => [r.id, r]));

export interface ArchetypeDef {
  id: ArchetypeId; label: string; tagline: string; pros: string[]; cons: string[];
  ddCost: number; budgetDelta: number; advisoryCap: number; supportMult: number; exitBonus: number;
  growthBoost: number; hypePenalty: number; emergingSurv: number; repStart: number; expertise: Partial<Record<Industry, number>>; visionInsight: boolean;
}
export const ARCHETYPES: Record<ArchetypeId, ArchetypeDef> = {
  growth: { id: 'growth', label: 'The Growth Investor', tagline: 'Scale fast. Win bigger.', pros: ['Companies growing >40% get a +8pt growth boost', 'Founders of high-growth startups are drawn to you'], cons: ['Advisory capacity of 3 per year', 'Slower, profitable businesses gain no benefit from you'], ddCost: 3, budgetDelta: 0, advisoryCap: 3, supportMult: 1, exitBonus: 0, growthBoost: 0.08, hypePenalty: 0, emergingSurv: 0, repStart: 50, expertise: { saas: 0.5, ai: 0.5, fintech: 0.4, qcom: 0.4, d2c: 0.4, gaming: 0.3 }, visionInsight: false },
  value: { id: 'value', label: 'The Value Investor', tagline: 'Price is what you pay. Value is what you get.', pros: ['Due-diligence report costs 2 instead of 3', 'Exits return +6% extra proceeds', 'Stronger on profitable, asset-backed firms'], cons: ['Hyper-growth founders trust you less (−valuation weight)', 'No growth boost for portfolio companies'], ddCost: 2, budgetDelta: 0, advisoryCap: 4, supportMult: 1, exitBonus: 0.06, growthBoost: 0, hypePenalty: 0.08, emergingSurv: 0, repStart: 52, expertise: { mfg: 0.5, logistics: 0.5, food: 0.4, realestate: 0.4, health: 0.3, edu: 0.3 }, visionInsight: false },
  strategic: { id: 'strategic', label: 'The Strategic Investor', tagline: 'Capital is cheap. Connections are not.', pros: ['6 advisory actions per year (vs 4)', 'Support actions are 35% more effective', 'Perks like distribution carry more weight with founders'], cons: ['The due-diligence report eats your whole question budget', 'Slightly lower returns when you only supply cash'], ddCost: 3, budgetDelta: 0, advisoryCap: 6, supportMult: 1.35, exitBonus: 0, growthBoost: 0, hypePenalty: 0, emergingSurv: 0, repStart: 50, expertise: { logistics: 0.35, mfg: 0.35, d2c: 0.35, health: 0.35, saas: 0.3, food: 0.3, edu: 0.3 }, visionInsight: false },
  visionary: { id: 'visionary', label: 'The Visionary', tagline: 'Back the future before it has a name.', pros: ['One hidden strength revealed free at every pitch', 'Emerging-industry companies you back have +10% survival', 'Strong with AI, robotics, EV, sustainability and gaming'], cons: ['Starting reputation of 44', 'Traditional-industry founders are harder to win over'], ddCost: 3, budgetDelta: 0, advisoryCap: 4, supportMult: 1, exitBonus: 0, growthBoost: 0, hypePenalty: 0.03, emergingSurv: 0.1, repStart: 44, expertise: { ai: 0.5, robotics: 0.55, ev: 0.45, sustain: 0.5, gaming: 0.45, health: 0.4 }, visionInsight: true },
};

export const AVATARS = [0, 1, 2, 3, 4, 5, 6, 7];

export interface AchievementDef { id: string; name: string; desc: string; icon: string }
export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_deal', name: 'First Deal', desc: 'Close your first investment.', icon: 'handshake' },
  { id: 'deal_stealer', name: 'Deal Stealer', desc: 'Win a founder while a rival shark had a live offer on the table.', icon: 'swords' },
  { id: 'negotiator', name: 'The Negotiator', desc: 'Close two deals at 85% or less of the founder\'s asking valuation.', icon: 'scale' },
  { id: 'hidden_gem', name: 'Hidden Gem', desc: 'Back a company that every shark passed on, and earn 2× or more.', icon: 'gem' },
  { id: 'dodged', name: 'Dodged a Bullet', desc: 'Pass on a company that later collapses.', icon: 'shield' },
  { id: 'ten_bagger', name: 'Ten-Bagger', desc: 'Turn one investment into 10× your money.', icon: 'rocket' },
  { id: 'founder_fav', name: 'Founder Favourite', desc: 'Reach reputation 70 or higher.', icon: 'heart' },
  { id: 'comeback', name: 'Comeback King', desc: 'Rescue a company in crisis and see it return to profit.', icon: 'life-buoy' },
  { id: 'last_laugh', name: 'The Last Laugh', desc: 'Lose a pitch to a shark whose investment then fails.', icon: 'smile' },
  { id: 'shark_season', name: 'Shark of the Season', desc: 'Finish the season ranked #1.', icon: 'trophy' },
];
