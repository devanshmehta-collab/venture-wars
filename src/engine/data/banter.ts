/** Shark dialogue banks. Each shark has a distinct voice; the engine picks lines with seeded, no-repeat selection. */
export type SharkId = 'arjun' | 'meera' | 'vikram' | 'rhea';
export const SHARKS: SharkId[] = ['arjun', 'meera', 'vikram', 'rhea'];

export interface ReactBank { good: string[]; bad: string[]; evasive: string[]; topic: Record<string, { good: string[]; bad: string[] }> }

export const REACT: Record<SharkId, ReactBank> = {
  arjun: {
    good: ['Now that is a strong answer.', 'Good. That is how a scaling business talks.', 'I like the ambition.', 'That moves the needle for me.', 'Clear thinking. Rare in a pitch room.', 'That is a founder who has done the work.'],
    bad: ['That worries me. Technology scales; that does not.', 'Hmm. I expected a better answer.', 'That is a red flag in my book.', 'I have heard stronger answers from interns.', 'That does not scale. I can already see it.'],
    evasive: ['You are dodging. In my world, dodging means trouble.', 'That was not an answer.'],
    topic: {
      copy: { good: ['A real moat. Finally.', 'Defensible. I can underwrite that.'], bad: ['So a funded rival clones you in a quarter. Noted.', 'No moat. That kills the multiple.'] },
      size: { good: ['That market is big enough to matter.'], bad: ['That is a small market for a big promise.'] },
      now: { good: ['The timing is right. I can feel it.'], bad: ['Why now? You still have not told me.'] },
      return: { good: ['Retention like that compounds. I like it.'], bad: ['Leaky bucket. Growth cannot fix that.'] },
    },
  },
  meera: {
    good: ['Lovely. That is what a brand sounds like.', 'Customers love it, I can tell.', 'I believe that. I have seen that before in winners.', 'That is a founder who knows their customer.', 'Good. Now I can picture the shelf.', 'That is how real customers talk.'],
    bad: ['That does not feel like a brand. It feels like a product.', 'Hmm. Customers will notice that.', 'I am not sure the customer cares as much as you do.', 'No one loves a product that is just fine.', 'I do not hear a customer in that answer.'],
    evasive: ['You are avoiding the question. Customers can tell too.', 'A real brand has no secrets from its buyers.'],
    topic: {
      return: { good: ['People come back. That is the whole game.', 'Repeat purchase like that? I can put that on a shelf.'], bad: ['If they do not come back, it is not a brand.'] },
      cac: { good: ['That customer cost is healthy. Efficient growth.'], bad: ['That acquisition cost will eat you alive.'] },
      competitors: { good: ['You know your enemies. Good.'], bad: ['You are not worried about them? You should be.'] },
    },
  },
  vikram: {
    good: ['Numerically sound. Continue.', 'That is the first answer I can model.', 'Disciplined. I respect that.', 'Acceptable. The books agree with the story.', 'The numbers and the story match. Unusual.', 'Good. Do not change a word of that.'],
    bad: ['That number does not support the valuation.', 'That is a problem. A fixable one, maybe, at the right price.', 'I would model that as a risk, not an opportunity.', 'I will price that in. Unkindly.', 'That belongs in the footnote of a loss.'],
    evasive: ['I asked a numbers question. Give me a number.', 'Evasion is the most expensive thing on a balance sheet.'],
    topic: {
      profit: { good: ['Profitable. A rare and beautiful thing.'], bad: ['Losses are a choice. What is the plan to stop them?'] },
      cash: { good: ['Healthy runway. That removes a lot of risk.'], bad: ['That runway means you will raise again soon. At what price?'] },
      debt: { good: ['Clean balance sheet. I like it.'], bad: ['Debt like that limits your options. And mine.'] },
      breakeven: { good: ['A near break-even point. That is a business, not a bet.'], bad: ['That break-even is a long way off.'] },
    },
  },
  rhea: {
    good: ['Ha! I like this one more and more.', 'Now THAT is a founder.', 'Bold. Exactly what I wanted to hear.', 'That makes me nervous, and excited.', 'I did not expect that. Brilliant.', 'This is either genius or a disaster. Delicious.'],
    bad: ['Hm. That is a little too safe. Or a little too scary. I cannot tell.', 'That is the kind of risk I do not enjoy. The dumb kind.', 'I need to hear more from this founder.', 'That was a safe answer. I am bored.', 'I was hoping for something stranger.'],
    evasive: ['You are hiding something. I love secrets, and I hate surprises.', 'Look me in the eye and say that again.'],
    topic: {
      exp: { good: ['That background has teeth. Respect.'], bad: ['Light on experience. Heavy on hope.'] },
      why: { good: ['That is a real reason. People build empires on that.'], bad: ['That is a business plan, not a reason.'] },
      ft: { good: ['All in. That is what I want.'], bad: ['Part-time? Then why should I go full-time?'] },
      own: { good: ['Skin in the game. Now we are talking.'], bad: ['Not much of your own money. Interesting. Brave.'] },
    },
  },
};

export const IN_LINES: Record<SharkId, string[]> = {
  arjun: ['This is where the world is going. I am in.', 'Great growth curve. I will write the cheque today.', 'I want a piece of this, and I will pay for it.'],
  meera: ['I can put this on 5,000 shelves by Diwali. I am in.', 'The brand has soul. I want it.', 'My customers would love this. I am in.'],
  vikram: ['The unit economics are defensible. I will back this at the right price.', 'Margins are sound. I am in.', 'The numbers hold up. I am in, at my price.'],
  rhea: ['Everyone else will pass. That is why I want it.', 'Brilliant and slightly insane. I am in.', 'I have a bad feeling, which means a very good feeling. In.'],
};
export const OUT_LINES: Record<SharkId, string[]> = {
  arjun: ['Not enough technology moat. I am out.', 'Great business, wrong game for me. Out.', 'Not scalable enough. Out.'],
  meera: ['It is a commodity, no brand magic. I am out.', 'Retention is too weak. I am out.', 'I cannot see the brand here. Out.'],
  vikram: ['No path to profit I can model. I am out.', 'Too much leverage. Out.', 'The price is fantasy. I am out.'],
  rhea: ['Too safe. Nothing here scares me. Out.', 'I back risk, not mediocrity. Out.', 'Not weird enough. I am out.'],
};
export const PRICEY_LINES: Record<SharkId, string[]> = {
  arjun: ['Even I will not pay that. Come back when the numbers catch up.', 'That valuation needs a miracle. I am not in the miracle business.'],
  meera: ['You are valuing a brand that does not exist yet.', 'I love the product. I do not love the price.'],
  vikram: ['At that multiple? Please. The maths does not work.', 'That valuation is fantasy.'],
  rhea: ['I love risk, not stupidity. Price it sanely.', 'That price is just a lack of nerve disguised as confidence.'],
};
export const LATE_ENTRY: Record<SharkId, string[]> = {
  arjun: ['Wait. The answer to that changed my mind. I am in.', 'I have reconsidered. The growth is real. I am in.'],
  meera: ['Actually, I have reconsidered. I want in.', 'That last answer won me over. I am in.'],
  vikram: ['Hold on. Having run the numbers again, I will make an offer.', 'I was wrong about the price. I will bid.'],
  rhea: ['Oh, now I am interested. I changed my mind.', 'Do not close yet. I want in.'],
};
export const WITHDRAW: Record<SharkId, string[]> = {
  arjun: ['That is more than I can justify. I withdraw.', 'Not at that price. I am out.'],
  meera: ['The price has gone beyond where the brand justifies. Out.', 'I am done. Good luck to whoever takes it.'],
  vikram: ['I have a price discipline for a reason. I withdraw.', 'No. Not at that level. Out.'],
  rhea: ['I love a fight, but not a stupid one. I am out.', 'That is no longer a bet, that is a donation. Out.'],
};
export const PARTNER_LINES: Record<SharkId, string[]> = {
  arjun: ['Why fight? Let us do this together and split the upside.'],
  meera: ['Shall we do this one together? You bring the cheque, I bring the shelves.'],
  vikram: ['We could share the risk. Joint investment, a better price for both of us.'],
  rhea: ['Partner with me. We take the risk together and laugh at the others.'],
};

/** Interruptions: BANTER[speaker][target] is something `speaker` says to `target`; RETORT[target][speaker] is the reply. */
export const BANTER: Record<SharkId, Partial<Record<SharkId, string[]>>> = {
  arjun: { vikram: ['Vikram, you would have passed on every great company in history.', 'Vikram, spreadsheets do not build the future.'], meera: ['Meera, a logo is not a moat.'], rhea: ['Rhea, even I think that is reckless.'] },
  meera: { arjun: ['Arjun, not everything needs an app.', 'Arjun, customers are not an API.'], vikram: ['Vikram, brands are not spreadsheets.'], rhea: ['Rhea, you would fund a lighthouse in a desert.'] },
  vikram: { arjun: ['Arjun, you are paying for a story. I pay for cash flow.', 'Arjun, growth without profit is a hobby.'], meera: ['Meera, love is not a valuation method.'], rhea: ['Rhea, some of us have to answer to investors.'] },
  rhea: { arjun: ['Arjun, you pay for certainty. That is why you never find anything new.'], meera: ['Meera, safe brands, safe returns, safe boredom.'], vikram: ['Vikram, you would never have backed anybody who changed anything.', 'Vikram, if everyone were like you, nothing would ever get built.'] },
};
export const RETORT: Record<SharkId, Partial<Record<SharkId, string[]>>> = {
  arjun: { vikram: ['Spreadsheets also do not make exits.'], meera: ['Neither is a shelf.'], rhea: ['At least I know when I am gambling.'] },
  meera: { arjun: ['Customers still decide.'], vikram: ['Neither is cash flow, in a flop.'], rhea: ['And yet you keep losing money elegantly.'] },
  vikram: { arjun: ['Then watch my returns while you wait for yours.'], meera: ['Neither are fashion trends.'], rhea: ['And some of us get paid.'] },
  rhea: { arjun: ['I like my chaos better than your safety.'], meera: ['I like my disasters better than your sensible bets.'], vikram: ['I can count, Vikram. I just choose not to.'] },
};

export const WIN_LINES: Record<SharkId, string[]> = {
  arjun: ['Another one for the portfolio.', 'Remember this day when the valuation triples.'],
  meera: ['I knew they would choose me. They always do.', 'The shelves are going to look beautiful.'],
  vikram: ['At the right price, as always.', 'A disciplined deal. They are the best kind.'],
  rhea: ['Everyone said I was mad. Again.', 'I do love being the only one in the room.'],
};
export const WIN_JABS: Record<SharkId, string[]> = {
  arjun: ['Sorry, {p}. Perhaps think bigger next time.'],
  meera: ['Better luck next round, {p}.'],
  vikram: ['You overbid, {p}. I did not.'],
  rhea: ['You blinked, {p}. I did not.'],
};
export const LOSE_LINES: Record<SharkId, string[]> = {
  arjun: ['Well played, {p}. I will not make that mistake again.'],
  meera: ['{p}, you moved fast. I am impressed. Annoyed, but impressed.'],
  vikram: ['{p} paid a fair price. A pity. I wanted it cheaper.'],
  rhea: ['{p}! You took my favourite. We are not friends now.'],
};
export const STREAK_LINES: Record<SharkId, string[]> = {
  arjun: ['{p}, three passes in a row. Are you here to invest, or watch?'],
  meera: ['{p}, you are very choosy today. I admire it. Mostly.'],
  vikram: ['Patience is underrated, {p}. But idleness is not patience.'],
  rhea: ['Come on, {p}. Do something reckless. For me.'],
};
export const LEADING_LINES: Record<SharkId, string[]> = {
  arjun: ['I am comfortably ahead. I can be selective now.'],
  meera: ['The leaderboard looks very pretty with my name on top.'],
  vikram: ['Protect the lead. No flashy bids from me today.'],
  rhea: ['Leading is boring. I might do something silly.'],
};
export const TRAILING_LINES: Record<SharkId, string[]> = {
  arjun: ['I am behind. That means I have to swing harder.'],
  meera: ['I am not used to chasing. I will fix that.'],
  vikram: ['Behind, and I do not like it. I may have to bid up.'],
  rhea: ['Last place? Perfect. Nothing to lose.'],
};
export const REGRET_LINES: Record<SharkId, string[]> = {
  arjun: ['I passed on that one. That will sting for a while.', 'I should have seen it. I did not.'],
  meera: ['I walked away from that. Awful, awful decision.', 'I had a bad feeling. I was wrong.'],
  vikram: ['I thought the price was too high. The price was not the problem.', 'My discipline cost me that one.'],
  rhea: ['I passed on THAT? I back crazy ideas for a living!', 'I hate that I was out on that one.'],
};
export const TOLDYOU_LINES: Record<SharkId, string[]> = {
  arjun: ['I told you the market was ready for it.'],
  meera: ['The brand was always going to work.'],
  vikram: ['I said it was too expensive. Now look.'],
  rhea: ['Someone had to be crazy. I volunteered.'],
};

export const pickFresh = <T,>(arr: readonly T[], used: Set<string>, rnd: () => number, key: (t: T) => string = (t) => String(t)): T => {
  const fresh = arr.filter((x) => !used.has(key(x)));
  const pool = fresh.length ? fresh : arr;
  return pool[Math.floor(rnd() * pool.length)];
};
