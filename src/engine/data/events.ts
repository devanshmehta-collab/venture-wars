import type { Company, Industry, Market, StartupTemplate } from '../types';
import { fmtMoney, clamp } from '../finance';
import { runwayMonths } from '../company';
import { topCustomer } from '../diligence';

/** Effects an event outcome can have on a company. All numbers are fractions unless noted. */
export interface Fx {
  g?: number; m?: number; opex?: number; cash?: number; debt?: number; vm?: number; surv?: number; exec?: number; disc?: number;
  revMult?: number; acquire?: number; list?: boolean; founderGone?: boolean; fraud?: boolean; raise?: number; rep?: number;
  sell?: { frac: number; priceMult: number }; closeAs?: 'bankrupt';
}
type P = number | ((c: Company, t: StartupTemplate) => number);
export interface Outcome { p: P; text: string; fx: Fx }
export interface Opt { label: string; hint: string; cost?: (c: Company, t: StartupTemplate) => number; adv?: number; outcomes: Outcome[] }
export interface Ctx { year: number; playerHeld: boolean }
export interface CoEvent {
  id: string; title: string; w: (c: Company, t: StartupTemplate, m: Market, x: Ctx) => number; body: (c: Company, t: StartupTemplate) => string;
  opts: Opt[]; auto: number; good?: boolean;
}
export interface WorldEvent {
  id: string; scope: 'macro' | 'industry'; title: string; headline: string; tone: 'up' | 'down' | 'flat'; industries?: Industry[];
  w: (m: Market) => number; env?: (m: Market) => void; fx?: (c: Company, t: StartupTemplate) => Fx | null;
}

const o = (p: P, text: string, fx: Fx): Outcome => ({ p, text, fx });
const O = (label: string, hint: string, outcomes: Outcome[], extra: Partial<Opt> = {}): Opt => ({ label, hint, outcomes, ...extra });
const ex = (c: Company) => c.traits.execution / 100;
const val = (c: Company) => c.valuation;
const growthy = (c: Company) => clamp(c.fin.growth, 0, 2);
const isTech = (t: StartupTemplate) => ['saas', 'fintech'].includes(t.kind) || ['ai', 'saas', 'fintech'].includes(t.industry);
const physical = (t: StartupTemplate) => ['retail', 'hardware'].includes(t.kind);

export const CO_EVENTS: CoEvent[] = [
  { id: 'cheaper_rival', title: 'A competitor launches a cheaper product', w: (c, t) => 1 + (50 - t.moat) / 40, auto: 1,
    body: (c, t) => `${t.competitors[0] ?? 'A rival'} has launched a product at 30% below ${t.name}'s price. Customers are asking questions.`,
    opts: [
      O('Match on price', 'Protects share, hurts margin', [o(0.75, 'Price match holds the line; margins thin.', { g: 0.06, m: -0.04 }), o(0.25, 'The rival keeps cutting. A margin-eroding war begins.', { g: 0, m: -0.07 })]),
      O('Differentiate on quality', 'Costs opex; works if the product is truly better', [o((c, t) => clamp(0.3 + t.moat / 150 + ex(c) * 0.25, 0.2, 0.85), 'Customers stay for quality; the brand strengthens.', { g: 0.04, opex: 0.04, vm: 1.05 }), o(0.5, 'Customers see little difference and churn.', { g: -0.1, opex: 0.04 })], { adv: 1 }),
      O('Ignore it', 'Do nothing', [o(0.35, 'The rival stumbles on delivery; your customers stay.', { g: 0 }), o(0.65, 'You lose share quickly.', { g: -0.12, vm: 0.92 })]),
    ] },
  { id: 'founder_resigns', title: 'Founder resigns unexpectedly', w: (c) => (c.flags.founderGone ? 0 : 0.5 + (60 - c.traits.emotional) / 80 + (c.fin.profit < 0 ? 0.3 : 0)), auto: 2,
    body: (c, t) => `${t.founder.name} has told the board they intend to step down within 60 days, citing burnout and disagreement over direction.`,
    opts: [
      O('Recruit a professional CEO', 'Uses advisory capacity; execution resets to a market average', [o(0.6, 'A seasoned CEO takes over and steadies the team.', { founderGone: true, exec: 8, g: -0.03 }), o(0.4, 'The search drags; the team drifts.', { founderGone: true, exec: -8, g: -0.1 })], { adv: 1 }),
      O('Persuade the founder to stay (ESOP top-up)', 'Costs a little dilution; success depends on the founder', [o((c) => clamp(0.35 + c.traits.emotional / 200 + c.traits.ambition / 400, 0.2, 0.75), 'The founder recommits with fresh equity and energy.', { vm: 1.02, exec: 3 }), o(0.5, 'The founder leaves anyway; trust damaged.', { founderGone: true, exec: -10, g: -0.12 })]),
      O('Accept the resignation', 'Let the board handle it', [o(0.4, 'An internal lieutenant steps up capably.', { founderGone: true, g: -0.05 }), o(0.6, 'Leadership vacuum; growth stalls.', { founderGone: true, exec: -12, g: -0.15, vm: 0.9 })]),
    ] },
  { id: 'viral', title: 'The business goes viral', w: (c, t) => (['d2c', 'beauty', 'food', 'pet', 'gaming', 'luxury', 'travel', 'qcom', 'edu'].includes(t.industry) ? 1.1 : 0.4), good: true, auto: 0,
    body: (c, t) => `A video featuring ${t.name} has crossed 20 million views overnight. Orders and signups are spiking and inventory is stretched.`,
    opts: [
      O('Fund emergency capacity', 'Capture the wave', [o((c) => clamp(0.4 + ex(c) * 0.5, 0.4, 0.85), 'You capture the surge; permanent new customers follow.', { g: 0.26, vm: 1.1 }), o(0.35, 'Stockouts and delays dull the moment.', { g: 0.08 })], { cost: (c) => Math.min(60, c.valuation * 0.06) }),
      O('Ride it organically', 'No spend, partial capture', [o(0.6, 'A healthy lift without strain.', { g: 0.12 }), o(0.4, 'The wave fades before you can convert it.', { g: 0.03 })]),
      O('Raise prices while demand is hot', 'Margin gain, slower growth', [o(0.7, 'Customers pay up; margins improve.', { g: 0.05, m: 0.03 }), o(0.3, 'Backlash on social media.', { g: -0.03, vm: 0.97 })]),
    ] },
  { id: 'retail_partner', title: 'Major retailer offers a distribution partnership', w: (c, t) => (physical(t) ? 1.1 : 0.2), good: true, auto: 1,
    body: (c, t) => `A national chain wants ${t.name} in 1,500 stores from next quarter, with slotting fees and tough payment terms.`,
    opts: [
      O('Exclusive national deal', 'Big upside, dependence on one channel', [o(0.6, 'Distribution unlocks a step-change in revenue.', { g: 0.22, m: -0.03 }), o(0.4, 'Retailer squeezes terms; working capital strains.', { g: 0.1, m: -0.05, cash: -8 })], { adv: 1 }),
      O('Non-exclusive pilot', 'Safer', [o(0.75, 'The pilot converts well.', { g: 0.1 }), o(0.25, 'Muted sell-through.', { g: 0.02 })]),
      O('Decline', 'Stay independent', [o(1, 'You keep margin but miss the shelf.', { g: -0.02 })]),
    ] },
  { id: 'acq_offer', title: 'Acquisition offer received', w: (c, t, m, x) => (c.fin.revenue > 250 ? 0.45 + (c.fin.growth > 0.3 ? 0.35 : 0) + (m.funding < 0.4 ? 0.3 : 0) : 0.1), good: true, auto: 0,
    body: (c, t) => `A strategic buyer has offered to acquire ${t.name} for ${fmtMoney(c.valuation * 1.35)} — about 1.35× the current valuation. The founder is tempted.`,
    opts: [
      O('Accept the offer', 'Lock in the exit now', [o(1, 'The deal closes. Proceeds are paid to shareholders.', { acquire: 1.35 })]),
      O('Push for a higher price', 'Risk the buyer walks', [o(0.5, 'The buyer improves the offer after a tense week.', { acquire: 1.6 }), o(0.5, 'The buyer walks; the founder is annoyed.', { g: -0.02, exec: -2 })], { adv: 1 }),
      O('Decline and keep building', 'Back the company', [o(0.55, 'Confidence signal: valuation firms up.', { vm: 1.08 }), o(0.45, 'No better offer arrives; distraction costs time.', { g: -0.03 })]),
    ] },
  { id: 'lost_customer', title: 'Largest customer walks away', w: (c, t) => clamp(topCustomer(t) / 25, 0.2, 2.5), auto: 1,
    body: (c, t) => `${t.name}'s biggest customer (about ${topCustomer(t)}% of revenue) has moved to a competitor. Revenue will take a hit.`,
    opts: [
      O('Back a sales push', 'Spend to replace the revenue', [o((c) => clamp(0.35 + ex(c) * 0.4, 0.3, 0.75), 'New customers fill most of the gap.', { revMult: 0.92, g: 0.06, opex: 0.03 }), o(0.5, 'The pipeline is thin; revenue falls hard.', { revMult: 0.8, g: -0.05 })], { adv: 1 }),
      O('Cut costs to match', 'Protect cash', [o(0.7, 'Leaner but stable.', { revMult: 0.85, opex: -0.15, g: -0.03 }), o(0.3, 'Cuts hit morale and quality.', { revMult: 0.8, opex: -0.15, g: -0.1, exec: -3 })]),
      O('Do nothing', 'Hope for the best', [o(1, 'The loss compounds.', { revMult: 0.82, g: -0.08, vm: 0.92 })]),
    ] },
  { id: 'inbound_term_sheet', title: 'Another investor offers funding', w: (c, t, m) => (c.fin.growth > 0.3 ? 0.8 : 0.3) * (0.5 + m.funding), good: true, auto: 0,
    body: (c, t) => `A fund has sent ${t.name} a term sheet at a ${fmtMoney(c.valuation * 1.25)} valuation. The founder wants your view.`,
    opts: [
      O('Welcome them in', 'Raises valuation, dilutes you', [o(0.8, 'The round closes; the company is flush with cash.', { raise: 0.14, vm: 1.1, g: 0.05 }), o(0.2, 'Due diligence collapses the round.', { g: -0.02 })]),
      O('Decline outside capital', 'Preserve your ownership', [o(1, 'The founder grumbles but obliges. No dilution.', { g: -0.03 })]),
    ] },
  { id: 'intl_expand', title: 'Opportunity to expand internationally', w: (c, t) => (c.fin.revenue > 600 && c.fin.growth > 0.2 ? 0.8 : 0.2), good: true, auto: 1,
    body: (c, t) => `${t.name} has inbound demand from Southeast Asia and the Gulf. The founder wants to open two markets.`,
    opts: [
      O('Fund the expansion', 'High risk, high reward', [o((c) => clamp(0.3 + ex(c) * 0.4, 0.3, 0.7), 'The new markets take off.', { g: 0.3, vm: 1.1, opex: 0.1 }), o(0.5, 'Expansion burns cash for little traction.', { g: 0.04, opex: 0.15, cash: -10 })], { cost: (c) => Math.min(80, c.valuation * 0.08) }),
      O('Partner with a local distributor', 'Safer', [o(0.7, 'The partnership delivers steady export revenue.', { g: 0.1, m: -0.01 }), o(0.3, 'Partner underperforms.', { g: 0.01 })], { adv: 1 }),
      O('Wait a year', 'Focus on home market', [o(1, 'Focus keeps execution sharp.', { g: 0.01 })]),
    ] },
  { id: 'lenders_call', title: 'Lenders demand repayment', w: (c) => clamp(c.fin.debt / Math.max(c.fin.revenue, 1) / 0.25, 0, 2.2) * (c.fin.cash < c.fin.debt * 0.5 ? 1.5 : 0.6), auto: 1,
    body: (c, t) => `Banks are calling in ${fmtMoney(c.fin.debt * 0.6)} of ${t.name}'s debt after covenant breaches. Without a plan the company faces insolvency proceedings.`,
    opts: [
      O('Inject equity to repay', 'Costly but clean', [o(1, 'Debt is retired and the lenders relax.', { debt: -0.6, vm: 1.03 })], { cost: (c) => Math.min(c.fin.debt * 0.6, 150) }),
      O('Refinance through your banking contacts', 'Uses advisory capacity', [o(0.6, 'A new lender extends the facility.', { debt: 0, vm: 1.0 }), o(0.4, 'Refinancing fails; lenders seize collateral.', { debt: -0.3, g: -0.15, vm: 0.8, surv: -0.1 })], { adv: 1 }),
      O('Let them restructure', 'No further capital', [o(0.4, 'A negotiated haircut saves the firm.', { debt: -0.3, vm: 0.85 }), o(0.6, 'The restructuring is painful and growth collapses.', { debt: -0.3, g: -0.2, vm: 0.7, surv: -0.1 })]),
    ] },
  { id: 'misconduct', title: 'Founder suspected of financial misconduct', w: (c, t) => (c.traits.honesty < 40 ? 1.2 + (40 - c.traits.honesty) / 20 : 0.05) + (t.destiny === 'fraud' && !c.flags.fraud ? 2.5 : 0), auto: 2,
    body: (c, t) => `A whistleblower alleges that ${t.founder.name} inflated revenue and diverted funds at ${t.name}. Auditors have been called in.`,
    opts: [
      O('Force a forensic audit and replace the founder', 'Painful but protects you', [o(0.7, 'The audit confirms irregularities. Founder removed; the company survives, smaller.', { fraud: true, founderGone: true, vm: 0.45, revMult: 0.8, exec: -10, rep: 3 }), o(0.3, 'The audit finds more than expected; lenders panic.', { fraud: true, founderGone: true, vm: 0.3, revMult: 0.7, surv: -0.2, rep: 2 })], { adv: 1 }),
      O('Back the founder while it is investigated', 'Gamble on innocence', [o(0.25, 'The allegations are mostly unfounded.', { vm: 0.95 }), o(0.75, 'The fraud is confirmed and now you look complicit.', { fraud: true, vm: 0.3, revMult: 0.7, surv: -0.25, rep: -6 })]),
      O('Quietly exit your exposure', 'Sell stake at a distressed price', [o(1, 'A distressed buyer takes your stake at a steep discount.', { sell: { frac: 1, priceMult: 0.55 }, rep: -2 })]),
    ] },
  { id: 'cfo_hire', title: 'Chance to recruit a top-tier CFO', w: (c) => (c.traits.discipline < 55 ? 0.9 : 0.3), good: true, auto: 1,
    body: (c, t) => `A sought-after CFO is open to joining ${t.name} — if an investor vouches for the company. Financial controls are a known weakness.`,
    opts: [
      O('Help recruit', 'Uses advisory capacity', [o(0.8, 'The CFO imposes discipline and improves reporting.', { disc: 12, opex: -0.03, vm: 1.03 }), o(0.2, 'Culture clash; the CFO leaves in six months.', { disc: 2 })], { adv: 1 }),
      O('Leave it to the founder', 'Save your time', [o(1, 'Nothing changes.', {})]),
    ] },
  { id: 'recall', title: 'Product quality issue triggers a recall', w: (c, t) => (physical(t) ? 0.7 + (60 - c.traits.discipline) / 100 : 0.05), auto: 0,
    body: (c, t) => `A batch of ${t.name}'s product has failed quality checks. Regulators are watching and social media is angry.`,
    opts: [
      O('Voluntary recall + public apology', 'Costly, but builds trust', [o(0.8, 'The recall is expensive, but trust is largely preserved.', { cash: -12, g: -0.04, vm: 0.97 }), o(0.2, 'Costs overrun and press stays hostile.', { cash: -25, g: -0.1, vm: 0.9 })], { adv: 1 }),
      O('Contest the findings', 'Save money, risk everything', [o(0.35, 'The findings are overturned.', { vm: 1 }), o(0.65, 'A regulator action and viral backlash.', { g: -0.18, vm: 0.8, surv: -0.08 })]),
    ] },
  { id: 'data_breach', title: 'Customer data breach', w: (c, t) => (isTech(t) || t.industry === 'health' || t.industry === 'edu' ? 0.7 + (60 - c.traits.discipline) / 120 : 0.05), auto: 0,
    body: (c, t) => `Hackers have accessed customer data at ${t.name}. The company must decide how to respond.`,
    opts: [
      O('Full disclosure + security overhaul', 'Expensive but credible', [o(0.8, 'Short-term pain; customers respect the openness.', { cash: -10, g: -0.05, opex: 0.03 }), o(0.2, 'A regulator fine follows regardless.', { cash: -25, g: -0.1 })], { adv: 1 }),
      O('Minimise and delay disclosure', 'Hope it blows over', [o(0.3, 'Nothing surfaces.', { vm: 1 }), o(0.7, 'The cover-up becomes the story.', { g: -0.2, vm: 0.75, surv: -0.08, rep: -3 })]),
    ] },
  { id: 'patent', title: 'Patent granted — and challenged', w: (c, t) => (t.moat > 55 ? 0.8 : 0.15), good: true, auto: 0,
    body: (c, t) => `${t.name} has been granted a key patent. A larger rival has already filed a challenge.`,
    opts: [
      O('Fund the legal defence', 'Protect the moat', [o(0.65, 'The patent holds; competitors must license.', { vm: 1.12, g: 0.04, cash: -6 }), o(0.35, 'The challenge narrows the patent.', { vm: 0.97, cash: -10 })], { cost: (c) => Math.min(25, c.valuation * 0.03) }),
      O('License it for royalties', 'Safe cash', [o(1, 'Licence income arrives.', { cash: 15, g: 0.02 })]),
      O('Do nothing', 'Save effort', [o(0.5, 'The challenge fails on its own.', {}), o(0.5, 'The patent is invalidated.', { vm: 0.93 })]),
    ] },
  { id: 'enterprise_contract', title: 'Landmark enterprise contract on the table', w: (c, t) => (['saas', 'services', 'hardware'].includes(t.kind) ? 0.9 : 0.3), good: true, auto: 0,
    body: (c, t) => `A Fortune-500 buyer wants a multi-year deal with ${t.name}, but requires heavy customisation and a delivery bond.`,
    opts: [
      O('Sign and invest in delivery', 'Growth and risk', [o((c) => clamp(0.35 + ex(c) * 0.5, 0.35, 0.85), 'Delivered on time; a marquee reference customer.', { g: 0.22, vm: 1.08, opex: 0.05 }), o(0.5, 'Delivery slips; penalty clauses bite.', { g: 0.06, cash: -10 })], { cost: (c) => Math.min(40, c.valuation * 0.04) }),
      O('Negotiate lighter terms', 'Lower upside', [o(0.6, 'A smaller, safer deal.', { g: 0.1 }), o(0.4, 'The buyer picks a competitor.', { g: -0.01 })]),
      O('Decline', 'Stay focused', [o(1, 'Focus on current customers.', {})]),
    ] },
  { id: 'pivot', title: 'Founder proposes a strategic pivot', w: (c, t) => (c.fin.growth < 0.25 || c.fin.profit < -c.fin.revenue * 0.4 ? 0.8 : 0.2) + (c.traits.ambition > 75 ? 0.3 : 0), auto: 1,
    body: (c, t) => `${t.founder.name} wants to pivot ${t.name} into an adjacent market, abandoning part of the current product line.`,
    opts: [
      O('Back the pivot', 'High variance', [o((c) => clamp(0.3 + c.traits.adaptability / 200, 0.3, 0.7), 'The pivot finds a bigger market.', { g: 0.25, vm: 1.12, opex: 0.05 }), o(0.5, 'Customers get confused and leave.', { g: -0.12, vm: 0.9 })], { adv: 1 }),
      O('Insist on the core business', 'Steady course', [o(0.6, 'Focus pays off slowly.', { g: 0.03 }), o(0.4, 'The founder disengages.', { exec: -5, g: -0.03 })]),
    ] },
  { id: 'cofounder_dispute', title: 'Co-founder dispute erupts', w: (c) => 0.35 + (55 - c.traits.emotional) / 150, auto: 1,
    body: (c, t) => `The co-founders of ${t.name} have stopped speaking. Key staff are choosing sides.`,
    opts: [
      O('Mediate personally', 'Uses advisory capacity', [o((c) => clamp(0.4 + c.traits.emotional / 200, 0.3, 0.8), 'A fragile peace and a clear division of roles.', { exec: 4, g: 0.02 }), o(0.5, 'The mediation fails; one founder exits.', { founderGone: true, exec: -8, g: -0.1 })], { adv: 1 }),
      O('Back the CEO-founder', 'Decisive', [o(0.55, 'The company unifies behind its leader.', { exec: 2 }), o(0.45, 'Half the leadership team departs.', { g: -0.12, exec: -6 })]),
    ] },
  { id: 'supply_disruption', title: 'Supply chain disruption', w: (c, t) => (physical(t) ? 1 : 0.15), auto: 1,
    body: (c, t) => `A key supplier for ${t.name} has gone offline after a factory incident. Lead times double.`,
    opts: [
      O('Dual-source quickly', 'Costs now, resilience later', [o(0.75, 'Backup suppliers qualified; disruption limited.', { m: -0.02, g: -0.02, vm: 1.02 }), o(0.25, 'The backup quality is poor.', { m: -0.04, g: -0.08 })], { adv: 1 }),
      O('Wait it out', 'Absorb the shock', [o(0.5, 'The supplier recovers quickly.', { g: -0.05 }), o(0.5, 'Stockouts cost a quarter of sales.', { g: -0.15, revMult: 0.9 })]),
    ] },
  { id: 'celeb_endorse', title: 'Celebrity endorsement opportunity', w: (c, t) => (['d2c', 'beauty', 'food', 'luxury', 'electronics', 'pet', 'gaming'].includes(t.industry) ? 0.8 : 0.15), good: true, auto: 1,
    body: (c, t) => `A film star is willing to endorse ${t.name} for a fee plus equity options.`,
    opts: [
      O('Fund the campaign', 'Brand spend', [o(0.55, 'The campaign lands; brand awareness doubles.', { g: 0.15, vm: 1.06, opex: 0.04 }), o(0.45, 'A very expensive launch party.', { g: 0.03, opex: 0.06 })], { cost: (c) => Math.min(30, c.valuation * 0.03) }),
      O('Pass', 'Save the money', [o(1, 'No change.', {})]),
    ] },
  { id: 'ipo_window', title: 'IPO window opens', w: (c, t, m) => (c.valuation > 9000 && c.fin.profit > 0 ? 0.7 + m.funding : 0), good: true, auto: 0,
    body: (c, t) => `Bankers say ${t.name} can list at a ${fmtMoney(c.valuation * 1.15)} valuation if the company moves now.`,
    opts: [
      O('Pursue the IPO', 'Liquidity event', [o((c, t) => 0.55 + 0.001 * c.traits.communication, 'The IPO is oversubscribed. Shares list and investors are paid out.', { list: true }), o(0.45, 'Market jitters force the listing to be postponed.', { vm: 0.95, g: -0.02 })]),
      O('Stay private', 'Keep compounding', [o(1, 'The company stays private and focused.', { vm: 1.02 })]),
    ] },
  { id: 'secondary_offer', title: 'Secondary buyer offers to purchase your stake', w: (c, t, m, x) => (x.playerHeld && c.valuation > 150 ? 0.5 : 0), good: true, auto: 2,
    body: (c, t) => `A growth fund wants to buy shares from existing investors in ${t.name} at about ${fmtMoney(c.valuation * 1.05)} for 100% of your stake.`,
    opts: [
      O('Sell 50% of your stake', 'Bank some profit', [o(1, 'Half your stake is sold at a modest premium. Cash lands in your account.', { sell: { frac: 0.5, priceMult: 1.05 } })]),
      O('Sell your entire stake', 'Full exit', [o(1, 'You sell your full position and book the gain or loss.', { sell: { frac: 1, priceMult: 1.05 } })]),
      O('Hold', 'Keep compounding', [o(1, 'You decline and keep your stake.', { vm: 1.01 })]),
    ] },
  { id: 'esop_revolt', title: 'Employees demand an ESOP refresh', w: (c) => (c.cap.esop < 0.08 ? 0.7 : 0.2), auto: 0,
    body: (c, t) => `Key engineers at ${t.name} are being poached. They want a larger stock-option pool.`,
    opts: [
      O('Approve the refresh', 'Small dilution, loyal team', [o(0.8, 'The team stays and executes.', { exec: 4, g: 0.03 }), o(0.2, 'People leave anyway.', { exec: -2 })]),
      O('Refuse', 'Protect your stake', [o(0.45, 'Employees stay for the mission.', {}), o(0.55, 'Several key people leave.', { g: -0.08, exec: -5 })]),
    ] },
  { id: 'subsidy', title: 'Government grant or subsidy available', w: (c, t) => (['ev', 'sustain', 'health', 'robotics', 'edu', 'mfg'].includes(t.industry) ? 0.9 : 0.2), good: true, auto: 0,
    body: (c, t) => `A government scheme could grant ${t.name} non-dilutive funding — if it can complete a heavy application.`,
    opts: [
      O('Help with the application', 'Uses advisory capacity', [o(0.7, 'The grant is approved.', { cash: 20, g: 0.03, vm: 1.03 }), o(0.3, 'The application is rejected.', {})], { adv: 1 }),
      O('Leave it to them', 'Save effort', [o(0.35, 'They win it on their own.', { cash: 20 }), o(0.65, 'Application is incomplete.', {})]),
    ] },
  { id: 'margin_squeeze', title: 'Suppliers raise prices', w: (c, t, m) => (physical(t) ? 0.7 : 0.2) + (m.inflation - 5) * 0.12, auto: 0,
    body: (c, t) => `Key input costs for ${t.name} have risen 12%. The founder is weighing options.`,
    opts: [
      O('Pass on to customers', 'Risk volume', [o(0.6, 'Customers accept the increase.', { g: -0.03 }), o(0.4, 'Volume falls.', { g: -0.1 })]),
      O('Absorb the cost', 'Protect growth', [o(1, 'Margins take a hit.', { m: -0.04 })]),
      O('Renegotiate with suppliers via your network', 'Uses advisory capacity', [o(0.65, 'A better supplier deal restores margin.', { m: 0.01 }), o(0.35, 'Talks stall.', { m: -0.03 })], { adv: 1 }),
    ] },
  { id: 'talent_poach', title: 'A tech giant poaches the CTO', w: (c, t) => (isTech(t) || ['robotics', 'health', 'gaming'].includes(t.industry) ? 0.6 : 0.2), auto: 1,
    body: (c, t) => `${t.name}'s CTO has been offered double their salary by a global tech company.`,
    opts: [
      O('Match with equity', 'Retain at cost', [o(0.65, 'The CTO stays; the team breathes again.', { exec: 3, opex: 0.02 }), o(0.35, 'The CTO leaves anyway.', { exec: -6, g: -0.08 })]),
      O('Let them go', 'Move on', [o(0.4, 'A strong internal promotion.', { g: -0.03 }), o(0.6, 'Product roadmap slips.', { g: -0.12, exec: -5 })]),
    ] },
  { id: 'platform_policy', title: 'Platform policy change hits acquisition channel', w: (c, t) => (['retail', 'content', 'marketplace', 'fintech'].includes(t.kind) ? 0.6 : 0.1), auto: 1,
    body: (c, t) => `A major app store/marketplace has changed fees and ranking rules, hitting ${t.name}'s customer acquisition.`,
    opts: [
      O('Invest in owned channels', 'Slow, durable', [o(0.65, 'Owned channels reduce dependency.', { g: -0.02, vm: 1.03, opex: 0.03 }), o(0.35, 'Slow ramp; margins squeezed.', { g: -0.08, opex: 0.03 })], { adv: 1 }),
      O('Pay the higher fees', 'Keep volume', [o(1, 'Margins take a hit.', { m: -0.03 })]),
    ] },
  { id: 'breakthrough', title: 'Technical breakthrough in the lab', w: (c, t) => (c.traits.intelligence > 70 && t.moat > 55 ? 0.9 : 0.15), good: true, auto: 0,
    body: (c, t) => `${t.name}'s engineers have achieved a breakthrough that could cut costs by a third or open a new product line.`,
    opts: [
      O('Fund commercialisation', 'Scale it', [o((c) => clamp(0.35 + ex(c) * 0.45, 0.35, 0.8), 'The breakthrough creates a new revenue stream and a bigger moat.', { g: 0.2, m: 0.04, vm: 1.18 }), o(0.5, 'Productisation takes longer than hoped.', { g: 0.03, opex: 0.08 })], { cost: (c) => Math.min(50, c.valuation * 0.05) }),
      O('License it out', 'Cash now', [o(1, 'Licensing revenue arrives immediately.', { cash: 18, vm: 1.03 })]),
    ] },
  { id: 'acquihire', title: 'Acquihire proposal from a small buyer', w: (c, t, m) => (c.fin.profit < 0 && c.fin.growth < 0.4 ? 0.6 + (0.5 - m.funding) : 0.05), auto: 2,
    body: (c, t) => `A mid-sized firm will acquire ${t.name}'s team and technology for ${fmtMoney(c.valuation * 0.7)} — 70% of the current valuation.`,
    opts: [
      O('Accept', 'A modest, certain exit', [o(1, 'The sale closes.', { acquire: 0.7 })]),
      O('Decline and continue', 'Keep fighting', [o(0.45, 'The company finds its footing.', { g: 0.05 }), o(0.55, 'The company keeps bleeding.', { g: -0.05, surv: -0.04 })]),
    ] },
  { id: 'social_backlash', title: 'Social media backlash', w: (c, t) => (['d2c', 'beauty', 'food', 'travel', 'luxury', 'qcom', 'pet'].includes(t.industry) ? 0.5 : 0.15), auto: 0,
    body: (c, t) => `A founder's old post resurfaces and customers call for a boycott of ${t.name}.`,
    opts: [
      O('Founder apologises publicly', 'Own it', [o(0.65, 'The storm passes within weeks.', { g: -0.03 }), o(0.35, 'The apology is called insincere.', { g: -0.1 })]),
      O('Retain a PR firm', 'Costly but professional', [o(0.7, 'Narrative recovered.', { cash: -4, g: -0.02 }), o(0.3, 'Little improvement.', { cash: -4, g: -0.08 })], { adv: 1 }),
      O('Say nothing', 'Wait', [o(0.4, 'It blows over.', {}), o(0.6, 'Sales slump.', { g: -0.12, vm: 0.94 })]),
    ] },
  { id: 'churn_spike', title: 'Customer churn spikes', w: (c, t) => 0.5 + (0.6 - t.retention) * 1.2, auto: 1,
    body: (c, t) => `Cohort data shows ${t.name}'s retention dropped sharply this year. The founder blames onboarding.`,
    opts: [
      O('Invest in customer success', 'Costs opex', [o(0.7, 'Churn drops; lifetime value improves.', { g: 0.04, opex: 0.04 }), o(0.3, 'The problem is the product.', { g: -0.04, opex: 0.04 })], { adv: 1 }),
      O('Ignore', 'Hope', [o(1, 'Customers keep leaving.', { g: -0.1, vm: 0.94 })]),
    ] },
  { id: 'lawsuit', title: 'Ex-employee lawsuit', w: () => 0.3, auto: 0,
    body: (c, t) => `A former executive is suing ${t.name} for wrongful termination and unpaid equity.`,
    opts: [
      O('Settle quickly', 'Pay and move on', [o(1, 'A settlement is reached.', { cash: -8 })]),
      O('Fight in court', 'Higher variance', [o(0.5, 'The company wins cleanly.', { cash: -3 }), o(0.5, 'The court sides with the plaintiff.', { cash: -25, vm: 0.95 })]),
    ] },
  { id: 'strategic_partner', title: 'Strategic partnership with a large corporate', w: (c, t) => 0.45 + t.moat / 200, good: true, auto: 0,
    body: (c, t) => `A large corporate group wants a strategic alliance with ${t.name} — co-marketing, shared infrastructure and a pilot.`,
    opts: [
      O('Broker and champion it', 'Uses advisory capacity', [o(0.75, 'The alliance opens new channels.', { g: 0.14, vm: 1.06 }), o(0.25, 'The corporate partner stalls.', { g: 0.01 })], { adv: 1 }),
      O('Let the founder handle it', 'No effort', [o(0.45, 'It goes ahead.', { g: 0.08 }), o(0.55, 'It fizzles.', {})]),
    ] },
  { id: 'price_war', title: 'Industry price war breaks out', w: (c, t) => (['qcom', 'electronics', 'ev', 'logistics', 'd2c'].includes(t.industry) ? 0.7 : 0.15), auto: 0,
    body: (c, t) => `Deep-pocketed rivals are slashing prices across ${t.industry === 'qcom' ? 'quick commerce' : 'the category'}. ${t.name} must decide how to respond.`,
    opts: [
      O('Compete on price', 'Burn cash to keep share', [o(0.5, 'You hold share; rivals blink first.', { m: -0.04, g: 0.08, cash: -10 }), o(0.5, 'Rivals out-spend you.', { m: -0.06, g: 0, cash: -15, vm: 0.92 })]),
      O('Retreat to profitable niches', 'Smaller but healthier', [o(0.7, 'The core is more profitable.', { g: -0.1, m: 0.02, opex: -0.05 }), o(0.3, 'Share loss accelerates.', { g: -0.18 })]),
    ] },
  { id: 'customer_love', title: 'Customer wins a prestigious award', w: (c, t) => 0.2 + t.moat / 300, good: true, auto: 0,
    body: (c, t) => `${t.name} has won a national innovation award. Inbound inquiries are up.`,
    opts: [
      O('Amplify with a marketing push', 'Small spend, nice lift', [o(0.7, 'The momentum converts.', { g: 0.1, vm: 1.04, opex: 0.02 }), o(0.3, 'Little extra traction.', { g: 0.02 })]),
      O('Just carry on', 'Save money', [o(1, 'A quiet bump.', { g: 0.03 })]),
    ] },
  { id: 'regulatory_notice', title: 'Regulatory notice on compliance', w: (c, t) => (['fintech', 'health', 'edu', 'food', 'realestate'].includes(t.industry) ? 0.6 : 0.15), auto: 0,
    body: (c, t) => `A regulator has issued ${t.name} a notice over compliance gaps. Fines and sales restrictions are possible.`,
    opts: [
      O('Hire a compliance lead and cooperate', 'Costs opex', [o(0.8, 'The notice is closed with a small penalty.', { cash: -5, opex: 0.02, vm: 1.0 }), o(0.2, 'A stricter ruling follows.', { cash: -15, g: -0.08 })], { adv: 1 }),
      O('Contest it', 'Risky', [o(0.4, 'The company is cleared.', { vm: 1.02 }), o(0.6, 'A heavy penalty and restrictions.', { cash: -22, g: -0.12, vm: 0.9 })]),
    ] },
  { id: 'distribution_gap', title: 'Distribution gaps are limiting growth', w: (c, t) => (c.fin.growth < 0.5 && physical(t) ? 0.5 : 0.15), auto: 0,
    body: (c, t) => `${t.name} sells well wherever it is stocked — but it is stocked in too few places. The founder lacks distribution contacts.`,
    opts: [
      O('Introduce your distribution contacts', 'Uses advisory capacity', [o(0.7, 'Distribution widens quickly.', { g: 0.16 }), o(0.3, 'The new channel is slow.', { g: 0.04 })], { adv: 1 }),
      O('Leave it', 'No change', [o(1, 'Status quo.', {})]),
    ] },
  { id: 'founder_overreach', title: 'Founder overspends on a vanity project', w: (c) => (c.traits.discipline < 45 ? 0.8 : 0.1), auto: 0,
    body: (c, t) => `${t.founder.name} has committed to a flashy new headquarters and a brand rebrand without board approval.`,
    opts: [
      O('Veto the spend', 'Assert governance', [o(0.7, 'The board reasserts control.', { disc: 6, vm: 1.01 }), o(0.3, 'The founder resents it.', { exec: -3 })]),
      O('Let them go ahead', 'Their company', [o(1, 'Cash burns faster than planned.', { cash: -15, opex: 0.06 })]),
    ] },
];

export const WORLD_EVENTS: WorldEvent[] = [
  { id: 'm_rate_hike', scope: 'macro', title: 'Central bank raises interest rates', headline: 'Central bank raises rates by 75bp; leveraged startups feel the pinch.', tone: 'down', w: (m) => 0.6 + (m.inflation - 5) * 0.2, env: (m) => { m.rate += 0.75; m.funding -= 0.06; }, fx: (c) => (c.fin.debt > 0 ? { m: -0.005, vm: 0.97 } : null) },
  { id: 'm_rate_cut', scope: 'macro', title: 'Central bank cuts rates', headline: 'Surprise rate cut revives risk appetite.', tone: 'up', w: (m) => (m.phase === 'recession' || m.phase === 'bear' ? 1.2 : 0.3), env: (m) => { m.rate -= 0.75; m.funding += 0.08; }, fx: () => ({ vm: 1.03 }) },
  { id: 'm_credit_crunch', scope: 'macro', title: 'Credit crunch', headline: 'Credit crunch: banks pull back lending to small businesses.', tone: 'down', w: (m) => (m.phase === 'bear' || m.phase === 'recession' ? 1 : 0.2), env: (m) => { m.funding -= 0.2; }, fx: (c) => (c.fin.debt > c.fin.revenue * 0.3 ? { vm: 0.9, surv: -0.05 } : null) },
  { id: 'm_funding_boom', scope: 'macro', title: 'Venture funding boom', headline: 'Record venture inflows: sovereign funds chase Indian startups.', tone: 'up', w: (m) => (m.phase === 'bull' || m.phase === 'boom' ? 1 : 0.15), env: (m) => { m.funding += 0.18; }, fx: () => ({ vm: 1.06 }) },
  { id: 'm_inflation', scope: 'macro', title: 'Inflation spike', headline: 'Inflation spikes as food and fuel prices surge; margins under pressure.', tone: 'down', w: () => 0.5, env: (m) => { m.inflation += 2.2; m.demand -= 0.04; }, fx: (c, t) => (['food', 'qcom', 'mfg', 'logistics', 'electronics'].includes(t.industry) ? { m: -0.025 } : null) },
  { id: 'm_festive', scope: 'macro', title: 'Bumper festive season', headline: 'Festive season sales hit record highs as consumers splurge.', tone: 'up', w: (m) => (m.demand > 1 ? 0.8 : 0.3), env: (m) => { m.demand += 0.06; }, fx: (c, t) => (['d2c', 'luxury', 'electronics', 'beauty', 'food', 'travel', 'qcom'].includes(t.industry) ? { g: 0.06 } : null) },
  { id: 'm_gst_cut', scope: 'macro', title: 'GST rate cuts', headline: 'Government cuts GST on consumer goods to stimulate demand.', tone: 'up', w: (m) => (m.demand < 1 ? 0.8 : 0.2), env: (m) => { m.demand += 0.05; }, fx: (c, t) => (['d2c', 'electronics', 'food', 'beauty', 'pet'].includes(t.industry) ? { g: 0.04 } : null) },
  { id: 'm_geopolitics', scope: 'macro', title: 'Geopolitical shock', headline: 'Geopolitical tensions disrupt shipping lanes; import costs rise.', tone: 'down', w: () => 0.5, env: (m) => { m.inflation += 0.8; }, fx: (c, t) => (['electronics', 'ev', 'robotics', 'mfg', 'd2c'].includes(t.industry) ? { m: -0.03, g: -0.03 } : null) },
  { id: 'm_rupee', scope: 'macro', title: 'Rupee falls sharply', headline: 'Rupee slides to record low, raising costs for importers.', tone: 'down', w: () => 0.4, env: (m) => { m.inflation += 0.4; }, fx: (c, t) => (['electronics', 'ev', 'robotics'].includes(t.industry) ? { m: -0.03 } : ['saas', 'ai'].includes(t.industry) ? { g: 0.03 } : null) },
  { id: 'm_digital_infra', scope: 'macro', title: 'Public digital infrastructure expansion', headline: 'Government launches new digital public infrastructure stack; fintech and SaaS gain rails.', tone: 'up', w: () => 0.5, env: (m) => { m.trend.saas = Math.min(1, m.trend.saas + 0.25); m.trend.fintech = Math.min(1, m.trend.fintech + 0.25); }, fx: (c, t) => (['saas', 'fintech', 'ai'].includes(t.industry) ? { g: 0.05 } : null) },
  { id: 'm_monsoon', scope: 'macro', title: 'Monsoon surprise', headline: 'Strong monsoon lifts rural demand across consumer categories.', tone: 'up', w: () => 0.5, env: (m) => { m.demand += 0.03; }, fx: (c, t) => (['food', 'robotics', 'd2c', 'qcom'].includes(t.industry) ? { g: 0.04 } : null) },
  { id: 'm_election', scope: 'macro', title: 'Election uncertainty', headline: 'Election season: investors sit on the sidelines as policy clarity waits.', tone: 'down', w: () => 0.45, env: (m) => { m.funding -= 0.1; }, fx: () => ({ vm: 0.98 }) },
  { id: 'm_startup_tax', scope: 'macro', title: 'Startup tax incentives', headline: 'Budget extends startup tax holidays and angel-tax relief.', tone: 'up', w: () => 0.45, env: (m) => { m.funding += 0.08; }, fx: (c) => (c.fin.profit > 0 ? { vm: 1.04 } : { vm: 1.02 }) },
  { id: 'm_market_crash', scope: 'macro', title: 'Public markets crash', headline: 'Public markets tumble 18%: late-stage valuations reset overnight.', tone: 'down', w: (m) => (m.phase === 'bull' || m.phase === 'boom' ? 0.7 : 0.25), env: (m) => { m.funding -= 0.2; }, fx: () => ({ vm: 0.88 }) },
  { id: 'm_talent_boom', scope: 'macro', title: 'Return of overseas talent', headline: 'Reverse brain-drain: senior engineers return from abroad to join startups.', tone: 'up', w: () => 0.35, env: () => {}, fx: (c, t) => (isTech(t) ? { exec: 2, g: 0.02 } : null) },
  { id: 'i_ai_hype', scope: 'industry', title: 'AI mania', industries: ['ai', 'saas', 'robotics'], headline: 'Investor appetite for AI startups reaches new highs.', tone: 'up', w: () => 0.9, env: (m) => { m.trend.ai = Math.min(1, m.trend.ai + 0.45); }, fx: (c, t) => (t.industry === 'ai' ? { vm: 1.2, g: 0.06 } : t.industry === 'saas' ? { vm: 1.05 } : null) },
  { id: 'i_ai_regulation', scope: 'industry', title: 'AI regulation tightens', industries: ['ai'], headline: 'Draft AI rules demand audits and transparency; compliance costs loom.', tone: 'down', w: () => 0.4, env: (m) => { m.trend.ai = Math.max(-1, m.trend.ai - 0.3); }, fx: (c, t) => (t.industry === 'ai' ? { opex: 0.04, vm: 0.92 } : null) },
  { id: 'i_ev_subsidy_cut', scope: 'industry', title: 'EV subsidy cut', industries: ['ev'], headline: 'Government trims EV subsidies; two-wheeler makers warn of volume hits.', tone: 'down', w: () => 0.5, env: (m) => { m.trend.ev = Math.max(-1, m.trend.ev - 0.4); }, fx: (c, t) => (t.industry === 'ev' ? { g: -0.12, m: -0.03, vm: 0.88 } : null) },
  { id: 'i_ev_push', scope: 'industry', title: 'EV adoption surge', industries: ['ev', 'sustain'], headline: 'EV sales jump on fuel-price spike and new charging mandates.', tone: 'up', w: () => 0.5, env: (m) => { m.trend.ev = Math.min(1, m.trend.ev + 0.4); }, fx: (c, t) => (t.industry === 'ev' ? { g: 0.12, vm: 1.1 } : t.industry === 'sustain' ? { g: 0.04 } : null) },
  { id: 'i_health_price_cap', scope: 'industry', title: 'Healthcare price caps', industries: ['health'], headline: 'Regulator caps diagnostic and device prices.', tone: 'down', w: () => 0.4, env: (m) => { m.trend.health = Math.max(-1, m.trend.health - 0.25); }, fx: (c, t) => (t.industry === 'health' ? { m: -0.04, vm: 0.94 } : null) },
  { id: 'i_data_law', scope: 'industry', title: 'Data protection law enforced', industries: ['saas', 'fintech', 'health', 'ai'], headline: 'New data-protection rules enforced; compliance spend rises across tech.', tone: 'down', w: () => 0.45, env: () => {}, fx: (c, t) => (isTech(t) || t.industry === 'health' ? { opex: 0.03, m: -0.005 } : null) },
  { id: 'i_fintech_crackdown', scope: 'industry', title: 'Fintech lending crackdown', industries: ['fintech'], headline: 'Regulator cracks down on digital lending apps; unlicensed players scramble.', tone: 'down', w: () => 0.55, env: (m) => { m.trend.fintech = Math.max(-1, m.trend.fintech - 0.5); }, fx: (c, t) => (t.industry === 'fintech' ? { g: -0.18, vm: 0.82, surv: -0.06 } : null) },
  { id: 'i_realestate_boom', scope: 'industry', title: 'Real estate upcycle', industries: ['realestate'], headline: 'Housing demand revives as mortgage rates ease.', tone: 'up', w: (m) => (m.rate < 6 ? 1 : 0.2), env: (m) => { m.trend.realestate = Math.min(1, m.trend.realestate + 0.4); }, fx: (c, t) => (t.industry === 'realestate' ? { g: 0.12, vm: 1.1 } : null) },
  { id: 'i_realestate_slump', scope: 'industry', title: 'Real estate slump', industries: ['realestate'], headline: 'Property sales slump as high rates bite; developers delay launches.', tone: 'down', w: (m) => (m.rate > 7 ? 1 : 0.2), env: (m) => { m.trend.realestate = Math.max(-1, m.trend.realestate - 0.4); }, fx: (c, t) => (t.industry === 'realestate' ? { g: -0.12, vm: 0.88 } : null) },
  { id: 'i_travel_surge', scope: 'industry', title: 'Travel boom', industries: ['travel'], headline: 'Domestic tourism hits record highs; hotels report 90% occupancy.', tone: 'up', w: (m) => (m.demand > 1 ? 1 : 0.3), env: (m) => { m.trend.travel = Math.min(1, m.trend.travel + 0.4); }, fx: (c, t) => (t.industry === 'travel' ? { g: 0.14, vm: 1.1 } : null) },
  { id: 'i_qcom_war', scope: 'industry', title: 'Quick-commerce price war', industries: ['qcom'], headline: 'Quick-commerce giants slash delivery fees; smaller players bleed.', tone: 'down', w: () => 0.6, env: (m) => { m.trend.qcom = Math.max(-1, m.trend.qcom - 0.3); }, fx: (c, t) => (t.industry === 'qcom' ? { m: -0.03, vm: 0.88, g: -0.05 } : null) },
  { id: 'i_gaming_ban', scope: 'industry', title: 'Real-money gaming restrictions', industries: ['gaming'], headline: 'Government restricts real-money gaming; sector reels.', tone: 'down', w: () => 0.45, env: (m) => { m.trend.gaming = Math.max(-1, m.trend.gaming - 0.45); }, fx: (c, t) => (t.industry === 'gaming' ? { g: -0.15, vm: 0.85 } : null) },
  { id: 'i_gaming_boom', scope: 'industry', title: 'Gaming boom', industries: ['gaming'], headline: 'Indian gaming market surges as 5G widens mobile reach.', tone: 'up', w: () => 0.45, env: (m) => { m.trend.gaming = Math.min(1, m.trend.gaming + 0.4); }, fx: (c, t) => (t.industry === 'gaming' ? { g: 0.12, vm: 1.1 } : null) },
  { id: 'i_plastic_ban', scope: 'industry', title: 'Single-use plastic ban', industries: ['sustain', 'food'], headline: 'Single-use plastic ban expands; recyclers see a demand rush.', tone: 'up', w: () => 0.4, env: (m) => { m.trend.sustain = Math.min(1, m.trend.sustain + 0.35); }, fx: (c, t) => (t.industry === 'sustain' ? { g: 0.1, vm: 1.1 } : t.industry === 'food' ? { m: -0.01 } : null) },
  { id: 'i_edtech_winter', scope: 'industry', title: 'Edtech winter', industries: ['edu'], headline: 'Edtech funding winter deepens as post-pandemic demand fades.', tone: 'down', w: () => 0.5, env: (m) => { m.trend.edu = Math.max(-1, m.trend.edu - 0.4); }, fx: (c, t) => (t.industry === 'edu' ? { g: -0.1, vm: 0.88 } : null) },
  { id: 'i_robotics_duty', scope: 'industry', title: 'Import duty on robotics components', industries: ['robotics', 'mfg'], headline: 'Import duty hikes on robot components favour local manufacturers.', tone: 'up', w: () => 0.35, env: (m) => { m.trend.robotics = Math.min(1, m.trend.robotics + 0.25); }, fx: (c, t) => (t.industry === 'robotics' ? { g: 0.06, m: -0.01 } : t.industry === 'mfg' ? { g: 0.04 } : null) },
  { id: 'i_luxury_tax', scope: 'industry', title: 'Luxury demand holds firm', industries: ['luxury'], headline: 'Luxury goods demand remains resilient despite economic uncertainty.', tone: 'up', w: (m) => (m.phase === 'bear' || m.phase === 'recession' ? 1 : 0.3), env: (m) => { m.trend.luxury = Math.min(1, m.trend.luxury + 0.3); }, fx: (c, t) => (t.industry === 'luxury' ? { g: 0.05, vm: 1.04 } : null) },
  { id: 'i_pet_boom', scope: 'industry', title: 'Pet adoption surge', industries: ['pet'], headline: 'Pet adoption surges among urban millennials; premium pet food booms.', tone: 'up', w: () => 0.4, env: (m) => { m.trend.pet = Math.min(1, m.trend.pet + 0.3); }, fx: (c, t) => (t.industry === 'pet' ? { g: 0.1 } : null) },
  { id: 'i_solar_tariff', scope: 'industry', title: 'Solar tariff shock', industries: ['sustain'], headline: 'Tariff on imported solar cells raises installation costs.', tone: 'down', w: () => 0.3, env: (m) => { m.trend.sustain = Math.max(-1, m.trend.sustain - 0.25); }, fx: (c, t) => (t.industry === 'sustain' ? { m: -0.03 } : null) },
  { id: 'i_logistics_gst', scope: 'industry', title: 'Logistics digitisation mandate', industries: ['logistics'], headline: 'E-way bill digitisation mandate boosts organised logistics players.', tone: 'up', w: () => 0.35, env: (m) => { m.trend.logistics = Math.min(1, m.trend.logistics + 0.3); }, fx: (c, t) => (t.industry === 'logistics' ? { g: 0.08 } : null) },
  { id: 'i_beauty_clean', scope: 'industry', title: 'Clean-beauty wave', industries: ['beauty'], headline: 'Clean and clinical beauty brands outgrow legacy players.', tone: 'up', w: () => 0.4, env: (m) => { m.trend.beauty = Math.min(1, m.trend.beauty + 0.3); }, fx: (c, t) => (t.industry === 'beauty' ? { g: 0.07 } : null) },
];

export const EVENT_COUNT = CO_EVENTS.length + WORLD_EVENTS.length + 1; // +1 for the generated runway crisis

export const CRISIS_TITLE = 'Out of cash: emergency funding needed';
export function crisisBody(c: Company, t: StartupTemplate, need: number): string {
  const rw = Math.max(0, runwayMonths(c));
  return `${t.name} has two months of runway remaining (${rw.toFixed(1)} on the books). ${t.founder.name} needs ${fmtMoney(need)} in emergency funding to survive the next 18 months.`;
}
