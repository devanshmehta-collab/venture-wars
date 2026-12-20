import type { BizKind, Company, FactKey, PersonalityId, StartupTemplate, Trust } from './types';
import { derive, hashStr } from './rng';
import { breakevenRevenue, monthlyBurn, runwayMonths } from './company';
import { fmtMoney, clamp } from './finance';
import { INDUSTRIES } from './data/industries';

export type QCat = 'Financials' | 'Customers' | 'Market' | 'Founder' | 'Operations';
export interface Question { id: string; cat: QCat; text: string; short: string; facts: FactKey[]; kinds?: BizKind[] }

export const QUESTIONS: Question[] = [
  { id: 'profit', cat: 'Financials', text: 'What is your actual profitability?', short: 'Are you actually making money?', facts: ['profit', 'gm'] },
  { id: 'cash', cat: 'Financials', text: 'How much cash do you have left?', short: 'How long can you survive on your cash?', facts: ['cash', 'burn'] },
  { id: 'debt', cat: 'Financials', text: 'Do you have outstanding debt?', short: 'Do you owe anyone money?', facts: ['debt'], kinds: ['fintech', 'asset', 'hardware', 'retail'] },
  { id: 'opex', cat: 'Financials', text: 'What are your monthly operating expenses?', short: 'Where is all your money going?', facts: ['opex'] },
  { id: 'breakeven', cat: 'Financials', text: 'What is your break-even point?', short: 'When do you break even?', facts: ['breakeven'] },
  { id: 'acquire', cat: 'Customers', text: 'How do you acquire customers?', short: 'How do you find customers?', facts: ['cac'] },
  { id: 'cac', cat: 'Customers', text: 'What is your customer acquisition cost?', short: 'What does a customer cost you?', facts: ['cac'], kinds: ['retail', 'marketplace', 'fintech', 'content'] },
  { id: 'return', cat: 'Customers', text: 'How many customers return?', short: 'Why do customers come back?', facts: ['retention'] },
  { id: 'topcust', cat: 'Customers', text: 'What share of revenue comes from your largest customer?', short: 'Who is your biggest customer?', facts: ['topCust'], kinds: ['saas', 'services', 'hardware', 'asset'] },
  { id: 'competitors', cat: 'Market', text: 'Who are your competitors?', short: 'Who is coming after you?', facts: ['competitors'] },
  { id: 'size', cat: 'Market', text: 'How large is the opportunity?', short: 'How big can this really get?', facts: ['market', 's2'] },
  { id: 'copy', cat: 'Market', text: 'What prevents competitors from copying you?', short: 'What is stopping someone copying you?', facts: ['moat', 's1'] },
  { id: 'now', cat: 'Market', text: 'Why is now the right time?', short: 'Why now?', facts: ['timing', 's2'] },
  { id: 'valuation', cat: 'Market', text: 'Why should I trust this valuation?', short: 'Why should I trust this valuation?', facts: ['market'] },
  { id: 'why', cat: 'Founder', text: 'Why did you start this business?', short: 'Why did you start this?', facts: ['why'] },
  { id: 'exp', cat: 'Founder', text: 'What is your previous experience?', short: 'Have you done this before?', facts: ['experience'] },
  { id: 'ft', cat: 'Founder', text: 'Are you working on this full-time?', short: 'Is this your only job?', facts: ['fullTime'] },
  { id: 'own', cat: 'Founder', text: 'How much of your own money have you invested?', short: 'How much of your own money is in?', facts: ['personal'] },
  { id: 'mfg', cat: 'Operations', text: 'Where are your products made or delivered from?', short: 'How do you actually make this?', facts: ['mfg'], kinds: ['retail', 'hardware', 'asset', 'services'] },
  { id: 'challenge', cat: 'Operations', text: 'What are your biggest operational challenges?', short: 'What is the biggest thing that could go wrong?', facts: ['challenge', 'w1'] },
  { id: 'scale', cat: 'Operations', text: 'How scalable is your supply chain?', short: 'Can this actually scale?', facts: ['scale'], kinds: ['retail', 'hardware', 'services', 'asset', 'marketplace'] },
  { id: 'use', cat: 'Operations', text: 'What will you use our investment for?', short: 'Where will our money go?', facts: ['use'] },
];
export const QBY = Object.fromEntries(QUESTIONS.map((q) => [q.id, q]));

export const FACT_LABELS: Record<FactKey, string> = {
  gm: 'Gross margin', opex: 'Operating expenses', profit: 'Profit / loss', cash: 'Cash balance', burn: 'Burn & runway', debt: 'Debt', cac: 'Customer acquisition cost',
  retention: 'Customer retention', topCust: 'Largest customer share', breakeven: 'Break-even revenue', market: 'Market opportunity', competitors: 'Competitors', moat: 'Defensibility',
  timing: 'Why now', why: 'Founding story', experience: 'Experience', fullTime: 'Full-time?', personal: 'Own capital in', mfg: 'Operations base', challenge: 'Key challenge',
  scale: 'Scalability', use: 'Use of funds', s1: 'Hidden strength', s2: 'Hidden strength', w1: 'Risk flag', w2: 'Risk flag', w3: 'Risk flag',
};

const hasPersonalDefault = (t: StartupTemplate) => t.personal ?? Math.round(t.cash * 0.2 + 10);
export const topCustomer = (t: StartupTemplate): number => t.topCust ?? ({ saas: 24, services: 26, hardware: 22, fintech: 4, marketplace: 6, retail: 4, asset: 12, content: 5 }[t.kind] + (hashStr(t.id) % 7));
export const isFullTime = (t: StartupTemplate) => t.fullTime ?? hashStr(t.id) % 9 !== 0;
const defaultMfg = (t: StartupTemplate) => t.mfg ?? ({ saas: 'Cloud-hosted; no physical operations', fintech: 'Cloud-hosted with partner bank integrations', content: 'Remote team; digital delivery', marketplace: 'Asset-light; partner network', services: 'Own staff and field teams', asset: 'Owned and leased properties', retail: 'Contract manufacturers', hardware: 'Contract manufacturers' }[t.kind]);

export function factValue(k: FactKey, t: StartupTemplate, c: Company): string {
  const f = c.fin;
  switch (k) {
    case 'gm': return `${(f.gm * 100).toFixed(0)}%`;
    case 'opex': return `${fmtMoney(f.opex)} / yr (${fmtMoney(f.opex / 12)} per month)`;
    case 'profit': return `${f.profit >= 0 ? '+' : ''}${fmtMoney(f.profit)} (${((f.profit / f.revenue) * 100).toFixed(0)}% margin)`;
    case 'cash': return fmtMoney(f.cash);
    case 'burn': { const b = monthlyBurn(c); return b <= 0 ? 'Cash-generative' : `${fmtMoney(b)}/mo · ${runwayMonths(c).toFixed(1)} mo runway`; }
    case 'debt': return f.debt > 0 ? fmtMoney(f.debt) : 'None';
    case 'cac': return `₹${t.cac.toLocaleString('en-IN')} per customer`;
    case 'retention': return `${Math.round(t.retention * 100)}%`;
    case 'topCust': return `${topCustomer(t)}% of revenue`;
    case 'breakeven': { const b = breakevenRevenue(c); return f.profit >= 0 ? 'Already profitable' : `${fmtMoney(b)} revenue (+${((b / f.revenue - 1) * 100).toFixed(0)}%)`; }
    case 'market': return `₹${t.marketCr.toLocaleString('en-IN')} crore addressable`;
    case 'competitors': return t.competitors.join(', ');
    case 'moat': return `Moat score ${t.moat >= 65 ? 'strong' : t.moat >= 40 ? 'moderate' : 'thin'}`;
    case 'timing': return t.timing;
    case 'why': return t.founder.origin;
    case 'experience': return t.founder.background;
    case 'fullTime': return isFullTime(t) ? 'Full-time' : 'Part-time (still holds another role)';
    case 'personal': return `${fmtMoney(hasPersonalDefault(t))} of own money`;
    case 'mfg': return defaultMfg(t);
    case 'challenge': return t.challenge ?? t.weaknesses[0];
    case 'scale': return `${t.scale ?? 50}/100 scalability`;
    case 'use': return t.use.join('; ');
    case 's1': return t.strengths[0] ?? '—';
    case 's2': return t.strengths[1] ?? '—';
    case 'w1': return t.weaknesses[0] ?? '—';
    case 'w2': return t.weaknesses[1] ?? '—';
    case 'w3': return t.weaknesses[2] ?? '—';
  }
}

// how unflattering is the truth for this question (0..1)
export function badness(q: string, t: StartupTemplate, c: Company): number {
  const f = c.fin; const rw = runwayMonths(c);
  switch (q) {
    case 'profit': return clamp(-f.profit / f.revenue / 0.5, 0, 1);
    case 'cash': return rw < 6 ? 1 : rw < 12 ? 0.6 : rw < 18 ? 0.3 : 0.05;
    case 'debt': return clamp(f.debt / f.revenue / 0.4, 0, 1);
    case 'opex': return 0.2;
    case 'breakeven': return f.profit < 0 ? clamp(-f.profit / f.revenue, 0.2, 0.9) : 0;
    case 'cac': case 'acquire': return clamp(t.cac / Math.max(t.unit, 1) / 0.5, 0.1, 0.8);
    case 'return': return clamp((0.7 - t.retention) / 0.5, 0, 1);
    case 'topcust': return clamp((topCustomer(t) - 15) / 40, 0, 1);
    case 'ft': return isFullTime(t) ? 0 : 0.7;
    case 'own': return hasPersonalDefault(t) < 40 ? 0.4 : 0.1;
    case 'challenge': return 0.5;
    case 'copy': return t.moat < 35 ? 0.7 : 0.1;
    case 'valuation': return ({ cheap: 0, fair: 0.1, rich: 0.5, absurd: 0.85 } as const)[t.pricing];
    case 'scale': return (t.scale ?? 50) < 45 ? 0.6 : 0.1;
    default: return 0.15;
  }
}

const FLAV: Record<PersonalityId, { pre: string[]; evade: string[] }> = {
  visionary: { pre: ['Let me paint the big picture, but sure — ', 'In the grand scheme: ', ''], evade: ['That is a rounding error against the size of what we are building.', 'Details like that distract from the vision.', 'Ask me again once the revolution has started.'] },
  desperate: { pre: ['Honestly? ', 'I will be straight with you — ', ''], evade: ['Can we maybe come back to that? I really need this to go well.', 'I would rather focus on what the funding unlocks.', "It's… complicated. Let's say we are managing."] },
  serial: { pre: ['Fair question. ', 'Having done this before: ', ''], evade: ["I'll share that under NDA once we are further along.", 'It is in the data room; the headline is not the full story.', "I don't answer that in a pitch, I answer it in a term sheet."] },
  naive: { pre: ['Oh, um — ', "I think it's ", ''], evade: ["I'd have to check with my accountant on that.", 'I am not sure I am the right person to answer that precisely.', 'We have not really measured that formally.'] },
  aggressive: { pre: ['Look, ', "Here's the reality: ", ''], evade: ['That is not relevant to your decision.', 'If you need to ask that, you are not the investor I want.', 'My numbers are my business until you put money on the table.'] },
  technical: { pre: ['Technically speaking — ', 'To be precise: ', ''], evade: ['I focus on the product; my co-founder tracks that, honestly.', 'I would have to look at the spreadsheet — I live in the code.', "That's not something I have optimised for yet."] },
  honest: { pre: ['Straight answer: ', "I'd rather you hear it from me: ", ''], evade: ['I want to give you an exact figure, give me a minute to be accurate.', 'It is not pretty, but I will tell you.', 'It depends on how you measure it.'] },
  charismatic: { pre: ['Great question! ', 'I love that you asked. ', ''], evade: ["Let me tell you a story instead — you'll understand the business better.", 'Numbers are a snapshot. What matters is the momentum.', 'We are in a very exciting phase, and I would not want to reduce it to one figure.'] },
  bootstrapper: { pre: ['Plainly: ', "Not glamorous, but: ", ''], evade: ["We've never needed to report that to anyone.", 'I keep my numbers close; I earned every rupee of them.', 'Why is that relevant to whether the business is good?'] },
  unrealistic: { pre: ["Naturally — ", 'As you can see, ', ''], evade: ['Comparable companies are valued on potential, not on that.', 'You are focusing on the wrong things.', 'The valuation I have asked for already reflects all of that.'] },
};

const SPIN_PRE = ['It looks worse than it is. ', 'One number is not the story. ', "It's improving every quarter. ", 'Context matters. '];
const SPIN_POST = [' That is temporary.', ' A deliberate growth choice.', ' The trajectory is what counts.', ' The fix is already planned.'];

function clearText(q: string, t: StartupTemplate, c: Company): string {
  const f = c.fin; const meta = INDUSTRIES[t.industry];
  switch (q) {
    case 'profit': return f.profit >= 0 ? `We made ${fmtMoney(f.profit)} of operating profit on ${fmtMoney(f.revenue)} revenue, with a ${(f.gm * 100).toFixed(0)}% gross margin.` : `We lost ${fmtMoney(-f.profit)} on ${fmtMoney(f.revenue)} revenue, a ${((-f.profit / f.revenue) * 100).toFixed(0)}% loss, with a ${(f.gm * 100).toFixed(0)}% gross margin.`;
    case 'cash': { const b = monthlyBurn(c); return b <= 0 ? `We have ${fmtMoney(f.cash)} in the bank and we are cash-generative.` : `${fmtMoney(f.cash)} in the bank. We burn about ${fmtMoney(b)} a month, so roughly ${runwayMonths(c).toFixed(1)} months of runway.`; }
    case 'debt': return f.debt > 0 ? `Yes — ${fmtMoney(f.debt)} of debt outstanding.` : 'No debt at all.';
    case 'opex': return `Operating expenses run ${fmtMoney(f.opex)} a year, about ${fmtMoney(f.opex / 12)} a month.`;
    case 'breakeven': return f.profit >= 0 ? 'We are already past break-even.' : `We break even at about ${fmtMoney(breakevenRevenue(c))} of annual revenue, ${((breakevenRevenue(c) / f.revenue - 1) * 100).toFixed(0)}% above today.`;
    case 'acquire': return `${t.model}. Our blended acquisition cost is ₹${t.cac.toLocaleString('en-IN')} per customer.`;
    case 'cac': return `Fully loaded, ₹${t.cac.toLocaleString('en-IN')} per customer against an average sale of ₹${t.unit.toLocaleString('en-IN')}.`;
    case 'return': return `${Math.round(t.retention * 100)}% of customers come back or renew.`;
    case 'topcust': return `Our largest customer is ${topCustomer(t)}% of revenue.`;
    case 'competitors': return `${t.competitors.join(', ')}. Our edge: ${t.strengths[0]?.toLowerCase() ?? 'execution'}.`;
    case 'size': return `We size the addressable market at ₹${t.marketCr.toLocaleString('en-IN')} crore, in ${meta.label.toLowerCase()}.`;
    case 'copy': return t.moat >= 60 ? `Real defensibility: ${t.strengths[0]?.toLowerCase()}.` : t.moat >= 38 ? 'Some moat — brand, relationships and execution speed — but nothing a funded rival could not eventually attack.' : 'Honestly, not much beyond speed and execution. A funded competitor could copy us.';
    case 'now': return t.timing;
    case 'valuation': { const x = (c.ask.amount / c.ask.equity) / Math.max(f.revenue, 1); const g = Math.round(f.growth * 100); return t.pricing === 'cheap' ? `We priced it for the right partner, not the highest bidder: ${x.toFixed(1)}× revenue.` : t.pricing === 'fair' ? `${x.toFixed(1)}× revenue, in line with comparable ${meta.label.toLowerCase()} companies, for a business growing ${g}%.` : t.pricing === 'rich' ? `${x.toFixed(1)}× revenue is rich, I know. It only works if we hold ${g}% growth.` : `${x.toFixed(1)}× revenue. The comparables I looked at went for far more.`; }
    case 'why': return t.founder.origin;
    case 'exp': return `${t.founder.background}.`;
    case 'ft': return isFullTime(t) ? 'Full-time, since day one.' : "Not entirely — I still hold another role while this scales.";
    case 'own': return `I have put in ${fmtMoney(hasPersonalDefault(t))} of my own money.`;
    case 'mfg': return `${defaultMfg(t)}.`;
    case 'challenge': return `${t.challenge ?? t.weaknesses[0]}.`;
    case 'scale': return (t.scale ?? 50) >= 65 ? 'Very — we can roughly triple volume without redesigning anything.' : (t.scale ?? 50) >= 45 ? 'Reasonably, but every doubling will need new capacity and some pain.' : 'Not very; we would need significant new investment to scale beyond today.';
    case 'use': return `Primarily: ${t.use.join('; ')}.`;
  }
  return '';
}

export interface Answer { text: string; mode: 'clear' | 'spun' | 'evasive'; facts: FactKey[]; trust: Trust; suspicion: number }

export function answerQuestion(t: StartupTemplate, c: Company, q: Question, attempt: number, seed: number): Answer {
  const tr = c.traits;
  const bad = badness(q.id, t, c);
  const cand = tr.honesty / 100;
  let pE = clamp((1 - cand) * bad * 1.25 + (tr.communication < 30 ? 0.05 : 0), 0, 0.85);
  let pS = clamp((1 - cand) * (0.35 + bad) * 0.9, 0, 0.9);
  if (attempt > 0) { pE *= 0.35; pS *= 0.7; }
  const r = derive(seed, 'ans', t.id, q.id, attempt).next();
  const mode: Answer['mode'] = r < pE ? 'evasive' : r < pE + pS ? 'spun' : 'clear';
  const rng = derive(seed, 'flav', t.id, q.id, attempt);
  const fl = FLAV[t.personality];
  if (mode === 'evasive') return { text: rng.pick(fl.evade), mode, facts: [], trust: 'claimed', suspicion: 1 };
  let text = clearText(q.id, t, c);
  if (mode === 'spun') text = rng.pick(SPIN_PRE) + text + rng.pick(SPIN_POST);
  else { const pre = rng.pick(fl.pre); text = pre ? pre + text.charAt(0).toLowerCase() + text.slice(1) : text; }
  // clear answers about hidden weaknesses/strengths only expose them when candid
  const facts = q.facts.filter((k) => (k === 'w1' || k === 's1') ? mode === 'clear' : true);
  return { text, mode, facts, trust: 'claimed', suspicion: mode === 'spun' ? 0.5 : 0 };
}

export interface DDReport { facts: FactKey[]; flags: string[]; positives: string[]; verdict: string }
export function dueDiligenceReport(t: StartupTemplate, c: Company): DDReport {
  const facts: FactKey[] = ['gm', 'opex', 'profit', 'cash', 'burn', 'debt', 'cac', 'retention', 'topCust', 'breakeven', 'market', 'competitors', 'moat', 'fullTime', 'personal', 'mfg', 'challenge', 'scale', 's1', 'w1', 'w2'];
  const flags = t.weaknesses.slice(0, 3);
  if (runwayMonths(c) < 6) flags.push(`Only ${runwayMonths(c).toFixed(1)} months of runway at current burn.`);
  if (topCustomer(t) >= 40) flags.push(`${topCustomer(t)}% of revenue depends on one customer.`);
  if (c.traits.honesty < 35) flags.push('Reference checks: inconsistencies between founder statements and third-party records.');
  if (c.traits.discipline < 35) flags.push('Weak financial controls; spending ahead of plan.');
  const positives = t.strengths.slice(0, 2);
  const score = c.traits.execution + c.traits.discipline / 2 + t.moat / 2 - flags.length * 10;
  return { facts, flags, positives, verdict: score > 110 ? 'Diligence team: constructive — risks look manageable.' : score > 80 ? 'Diligence team: mixed — price accordingly.' : 'Diligence team: cautious — material concerns identified.' };
}

/** Six questions for this pitch: always the money question and the valuation challenge, plus four chosen for the business. */
export function pickQuestions(t: StartupTemplate, seed: number): string[] {
  const rng = derive(seed, 'qs', t.id);
  const must = ['profit', 'valuation'];
  const weighted = QUESTIONS.filter((q) => !must.includes(q.id)).map((q) => ({ q, w: (q.kinds ? (q.kinds.includes(t.kind) ? 2.2 : 0.15) : 1) * (0.6 + rng.next()) }));
  weighted.sort((a, b) => b.w - a.w);
  const cats = new Set<string>();
  const out: string[] = [...must];
  for (const { q } of weighted) { if (out.length >= 6) break; if (cats.has(q.id.slice(0, 3))) continue; cats.add(q.id.slice(0, 3)); out.push(q.id); }
  for (const { q } of weighted) { if (out.length >= 6) break; if (!out.includes(q.id)) out.push(q.id); }
  return rng.shuffle(out);
}
