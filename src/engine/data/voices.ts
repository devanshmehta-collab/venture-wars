import type { PersonalityId, Expr } from '../types';

/** Everything a founder says, in their own voice. Rules-based now; an AI adapter can replace `Voice` lookups later. */
export interface PitchCtx { n: string; f: string; d: string; rev: string; g: string; ask: string; eq: string }
export interface Voice {
  pitch: ((c: PitchCtx) => string)[];
  tells: string[];
  entry: Expr;
  counter: string[]; reject: string[]; accept: string[]; absurd: string[]; hesitate: string[]; pleased: string[]; walkout: string[]; lostOut: string[];
  rev: { win: string[]; mid: string[]; lose: string[] };
}

export const VOICES: Record<PersonalityId, Voice> = {
  visionary: {
    entry: 'excited',
    pitch: [
      (c) => `Forget what you know about this industry. ${c.n} is not a company, it is a movement. ${c.d} We do ${c.rev} today, growing ${c.g}%. I'm asking ${c.ask} for ${c.eq}, which is a rounding error against what comes next.`,
      (c) => `I'm ${c.f}, and in ten years you will tell people you were in this room. ${c.d} Today: ${c.rev} in revenue, up ${c.g}%. Tomorrow: everything. ${c.ask} for ${c.eq} gets you a seat on the rocket.`,
      (c) => `Most founders pitch a product. I pitch an inevitability. ${c.d} ${c.rev} revenue, ${c.g}% growth, and we have barely started. ${c.ask} for ${c.eq}. Please keep up.`,
    ],
    tells: ['Strides to centre stage, arms already wide.', 'Does not wait to be introduced.', 'Paces while talking, eyes on a horizon only they can see.'],
    counter: ['You are thinking too small. Meet me here.', 'I will bend a little, because I like visionaries. This number.', 'Close. Raise your sights, and I will lower mine to this.'],
    reject: ['You do not see it yet. That is fine, most people do not.', 'No. History will not be kind to this decision.'],
    accept: ['Done. Remember this day.', 'Yes. The future thanks you.', 'Deal. Buckle up.'],
    absurd: ['That is not an offer, that is a lack of imagination.', 'You are valuing a rocket like a bicycle.'],
    hesitate: ['Hmm. That is... not nothing.', 'I need a moment. Visionaries still do arithmetic, occasionally.'],
    pleased: ['Now we are talking.', 'You get it. Finally.'],
    walkout: ['I am not going to be insulted in my own pitch. Good day.'],
    lostOut: ['The rest of you will regret this by Diwali.'],
    rev: { win: ['I told you. I TOLD you.', 'This is only chapter one.'], mid: ['The vision is intact. The timeline, flexible.', 'Slower than I promised. Bigger than I told you.'], lose: ['The market was not ready for us.', 'History will remember us kindly. Spreadsheets, less so.'] },
  },
  desperate: {
    entry: 'nervous',
    pitch: [
      (c) => `Thank you for seeing me. ${c.d} We're at ${c.rev}, up ${c.g}%, and honestly, we need this round to keep going. ${c.ask} for ${c.eq}. Please. I will work harder than anyone you have ever backed.`,
      (c) => `I'll be quick, because the clock matters to me more than it should. ${c.d} Revenue ${c.rev}, growth ${c.g}%. ${c.ask} for ${c.eq}, and I mean it when I say this company is my life.`,
      (c) => `Hi, I'm ${c.f}. I have not slept much. ${c.d} We did ${c.rev} and grew ${c.g}%. We are asking ${c.ask} for ${c.eq}. Anything you can do, I will remember forever.`,
    ],
    tells: ['Hands trembling slightly; a glance at the exit.', 'Clutches the pitch deck like a lifeline.', 'Voice cracks on the first sentence, then steadies.'],
    counter: ['Please, could we meet closer to this?', 'I really want to make this work. Would this be possible?', 'I can stretch to this. I cannot go further.'],
    reject: ['I wish I could. I truly cannot go that low.', 'I am sorry, I just cannot. It would sink us.'],
    accept: ['Yes! Thank you. Yes.', 'You have no idea what this means. Deal.', 'Oh thank god. Yes. Deal.'],
    absurd: ['I need this, but I cannot give the company away.', 'That would not keep the lights on, let alone grow.'],
    hesitate: ['I... let me think. Please do not leave.', 'That is almost... can I have a second?'],
    pleased: ['Oh, that is so generous.', 'Thank you. Really.'],
    walkout: ['I... cannot do this. I am sorry.'],
    lostOut: ['I understand. I will find another way.'],
    rev: { win: ['I never thought we would get here. Thank you for believing.', 'We made payroll for a year, then we made history.'], mid: ['We are still here. That is already a win.', 'Not easy, but we are breathing.'], lose: ['I am so sorry. I tried everything.', 'I let you down. I know.'] },
  },
  serial: {
    entry: 'smug',
    pitch: [
      (c) => `Third company, first one I'm proud of. ${c.d} ${c.rev} in revenue, ${c.g}% growth, clean books. I'm raising ${c.ask} for ${c.eq}. I know the drill, so let's not waste each other's time.`,
      (c) => `I have sold one company and shut another, so I know exactly what you will ask. ${c.d} We do ${c.rev}, up ${c.g}%. ${c.ask} for ${c.eq}. Ask the hard questions first.`,
      (c) => `${c.f} here. Last time I raised money I made my investors four times their cheque. ${c.d} Now: ${c.rev}, growing ${c.g}%. ${c.ask} for ${c.eq}. Fair for both sides.`,
    ],
    tells: ['Sits down before being invited. Smiles like someone who has done this before.', 'Checks the sharks like a chess opening.', 'Never once glances at notes.'],
    counter: ['Let us land the plane. This is where it works for both of us.', 'I will give you that. Here is my number.', 'Smart ask. My counter is this.'],
    reject: ['Not at that price. Come back with something real.', 'I have taken worse offers and walked. No.'],
    accept: ['Good. We have a deal.', 'That works. Pleasure doing business.', 'Sold. Let us build.'],
    absurd: ['Please. I did not come here to be insulted.', 'I have seen cleverer lowballs in a vegetable market.'],
    hesitate: ['Interesting. Let me think about the optics.', 'You are closer than most. Give me a moment.'],
    pleased: ['Now that is how you make an offer.', 'Reasonable. I appreciate that.'],
    walkout: ['I have had better meetings in lifts. We are done.'],
    lostOut: ['Fine. Someone else will understand the business.'],
    rev: { win: ['Told you the numbers would speak.', 'As planned. Slightly better than planned.'], mid: ['Pivots happen. We are adapting.', 'A solid year in a hard market.'], lose: ['Some you win, some you learn from. Mostly the second.', 'I have been here before. Not proud of it.'] },
  },
  naive: {
    entry: 'nervous',
    pitch: [
      (c) => `Um, hi! I'm ${c.f}. I practised this in the mirror. ${c.d} We made ${c.rev} and grew ${c.g}%, which I think is good? We are asking ${c.ask} for ${c.eq}. Is that how you say it?`,
      (c) => `Hello! Sorry, I'm a bit nervous. ${c.d} Revenue is ${c.rev} and we grew ${c.g}%. I would love ${c.ask}, and my mentor said ${c.eq} is a normal amount to give. Is it?`,
      (c) => `So, ${c.n} started in my bedroom. ${c.d} Now we're at ${c.rev}, up ${c.g}%! We need ${c.ask} and I'll give you ${c.eq}. I have slides, but I forgot the clicker.`,
    ],
    tells: ['Smooths a crumpled slide, twice.', 'Laughs nervously at their own opening line.', 'Keeps glancing at a mentor in the audience.'],
    counter: ['Oh! Okay. Could we maybe do this, instead?', 'My mentor says to ask for... this? Is that okay?', 'I think this is fair? Is it fair?'],
    reject: ['Oh. I do not think I can do that. Sorry!', 'That feels like a lot of the company. Sorry.'],
    accept: ['Really?! Yes! Oh my god, yes.', 'Yes! Wait, do we shake hands?', 'Deal! I think. Deal!'],
    absurd: ['I may be new, but even I know that is not right.', 'My mentor would faint.'],
    hesitate: ['Hm, hold on, I need to check with, um, myself.', 'That sounds... good? Let me think.'],
    pleased: ['Oh wow. That is very kind.', 'Thank you! That makes me feel better.'],
    walkout: ['I am sorry, I think I should go.'],
    lostOut: ['Okay. I understand. Thank you for listening!'],
    rev: { win: ['I cannot believe it. Thank you for trusting a bedroom startup!', 'Okay, so, we did... a lot better than the slides said.'], mid: ['I think we are doing okay? My accountant says okay.', 'Learning a lot. Mostly about spreadsheets.'], lose: ['I should have asked for help sooner. I am so sorry.', 'I did not know what I did not know.'] },
  },
  aggressive: {
    entry: 'smug',
    pitch: [
      (c) => `I'll be direct: you need this deal more than I do. ${c.d} ${c.rev} revenue, ${c.g}% growth. ${c.ask} for ${c.eq}. Sharks who hesitate watch someone else get rich.`,
      (c) => `Three investors already called me this week. ${c.d} ${c.rev} in revenue, up ${c.g}%. Here is the price: ${c.ask} for ${c.eq}. Take it or watch from the sidelines.`,
      (c) => `${c.f}. No slides. ${c.d} We turn over ${c.rev}, we grow ${c.g}%. ${c.ask} for ${c.eq}. I am not negotiating, I am announcing.`,
    ],
    tells: ['Leans back, arms folded, eyes level.', 'Stares each shark down in turn.', 'Taps the table once. Waits.'],
    counter: ['Nice try. Here is a real number. Take it or leave it.', 'You are leaving money on the table. This is my best.', 'Cute. Now the serious version.'],
    reject: ['Not even close. Next.', 'No. And do not insult me twice.'],
    accept: ['Fine. You drive a hard bargain. Deal.', 'Done. Do not make me regret it.', 'Deal. Try to keep up.'],
    absurd: ['Do you read the numbers before you say them? No.', 'I have heard better offers from my landlord.'],
    hesitate: ['That is... in the neighbourhood.', 'I am not saying yes. I am not saying no.'],
    pleased: ['Finally, someone serious.', 'Now that deserves a conversation.'],
    walkout: ['Waste of my morning. I am out.'],
    lostOut: ['Your loss. You will read about us.'],
    rev: { win: ['Obviously.', 'Never in doubt. You are welcome.'], mid: ['Good enough for now. Do not get comfortable.', 'The market is a street fight. We are winning rounds.'], lose: ['This was not my fault. It was the market, the team and the weather.', 'Sometimes you hit the wall. Hard.'] },
  },
  technical: {
    entry: 'neutral',
    pitch: [
      (c) => `We built something genuinely hard. ${c.d} Revenue is ${c.rev}, growth ${c.g}%. The engineering is the moat. I'm raising ${c.ask} for ${c.eq}. Please ask me about the architecture, not the sales.`,
      (c) => `I'm ${c.f}. I would rather be coding, but here I am. ${c.d} ${c.rev} so far, up ${c.g}%. Technically it is excellent. Commercially, we need ${c.ask} for ${c.eq} to find out how excellent.`,
      (c) => `To be precise: ${c.d} We are at ${c.rev}, growing ${c.g}%. I'm asking ${c.ask} for ${c.eq}. My co-founder usually handles this part. He's stuck in traffic.`,
    ],
    tells: ['Pushes up their glasses before every sentence.', 'Holds a prototype and strokes it like a pet.', 'Gives very precise numbers, then goes quiet.'],
    counter: ['Technically speaking, I can do this.', 'I ran the numbers on a napkin. This works.', 'If we adjust the equity, to this, I can justify it.'],
    reject: ['I cannot make that arithmetic work.', 'No. The model does not close at that price.'],
    accept: ['Acceptable. Let us ship.', 'That is... yes. Good. Yes.', 'Deal. Now can I go back to work?'],
    absurd: ['That number has no relationship to reality.', 'I think you divided instead of multiplied.'],
    hesitate: ['Let me recompute that.', 'Interesting. Give me a minute with the spreadsheet.'],
    pleased: ['That is a rational offer.', 'Good. You understand.'],
    walkout: ['I have a build to ship. We are finished here.'],
    lostOut: ['Pity. The product will speak for itself.'],
    rev: { win: ['The product held up. The sales team, shockingly, did too.', 'Throughput is excellent. So are revenues.'], mid: ['Technically stable. Commercially: improving.', 'We shipped. Customers shipped back a few complaints.'], lose: ['We built the right thing. For a market that was not there.', 'Beautiful engineering. Terrible runway.'] },
  },
  honest: {
    entry: 'neutral',
    pitch: [
      (c) => `I'll tell you the good and the bad. The good: ${c.d} ${c.rev} revenue, ${c.g}% growth. The bad: we are not perfect yet. I'm asking ${c.ask} for ${c.eq}, and I will answer anything you ask.`,
      (c) => `I'm ${c.f}. I would rather you hear our flaws from me than discover them later. ${c.d} We are at ${c.rev}, up ${c.g}%. ${c.ask} for ${c.eq}. Ask me anything.`,
      (c) => `No spin, I promise. ${c.d} ${c.rev} in revenue and ${c.g}% growth, with real challenges attached. I'm raising ${c.ask} for ${c.eq}, and I think it is fair.`,
    ],
    tells: ['Meets every shark in the eye.', 'Keeps hands open on the table.', 'Gives a small nod after every hard question.'],
    counter: ['I will be straight: this is the lowest I can reasonably go.', 'This is a number I can defend to my team.', 'Fair is fair. Here is what works.'],
    reject: ['I would rather say no than agree to something I cannot deliver.', 'No, and I would rather tell you now.'],
    accept: ['That is fair. Deal.', 'Agreed. Thank you for being straight with me.', 'Yes. A deal. Let us do this properly.'],
    absurd: ['I believe in fair, and that is not fair.', 'I will not insult you by pretending that works.'],
    hesitate: ['Close. Let me be honest with myself for a moment.', 'I want to say yes. Let me make sure I can.'],
    pleased: ['That is generous, and I appreciate it.', 'Thank you. That is respectful.'],
    walkout: ['I think we want different things. Thank you for your time.'],
    lostOut: ['Thank you for the honesty. Good luck to you all.'],
    rev: { win: ['Better than the honest forecast. Do not tell my team I said that.', 'It worked, and I can tell you exactly why.'], mid: ['Steady, sometimes bumpy. As I promised.', 'Neither a disaster nor a triumph. Just real.'], lose: ['I warned you about the risks. I did not think they would all come at once.', 'I am sorry. I told you what could go wrong. I did not expect it all.'] },
  },
  charismatic: {
    entry: 'happy',
    pitch: [
      (c) => `Close your eyes. Imagine every home in India with ${c.n}. Now open them, because it is already starting. ${c.d} ${c.rev}, up ${c.g}%. ${c.ask} for ${c.eq}. Come on, who wants in?`,
      (c) => `${c.f} here, and you look like winners. ${c.d} Last year: ${c.rev}, growing ${c.g}%. This year? Let me tell you a story, but first: ${c.ask} for ${c.eq}.`,
      (c) => `You know that feeling when you find something nobody else has? That is ${c.n}. ${c.d} ${c.rev} so far, ${c.g}% growth. ${c.ask} for ${c.eq}. And yes, the story is even better.`,
    ],
    tells: ['Works the room with a grin before saying a word.', 'Winks at the nearest shark.', 'Speaks in anecdotes; the numbers arrive late.'],
    counter: ['I love your energy. Let us land the plane here.', 'We are so close. How about this?', 'You are my favourite so far. My number is this.'],
    reject: ['I adore you, but not at that price.', 'Beautiful offer, wrong decade. No.'],
    accept: ['Wonderful! I knew you were the right partner.', 'Yes! Everyone, we have a partner!', 'Deal! Champagne is on me.'],
    absurd: ['Ha! You are joking. Surely.', 'Darling, that is not an offer, that is a haiku.'],
    hesitate: ['Hmm, you are tempting me.', 'I am a romantic. And this is almost romantic.'],
    pleased: ['Now that is what I am talking about!', 'You are making me blush.'],
    walkout: ['I have charmed tougher rooms. This one is not worth it.'],
    lostOut: ['Everyone loves a good story. Not everyone writes the cheque.'],
    rev: { win: ['What did I say? Magic!', 'The story got even better. Brace yourself.'], mid: ['A little plot twist, a lot of promise.', 'Season two will be better than season one.'], lose: ['Even the best story needs a better ending.', 'We sold the dream. The dream sold back.'] },
  },
  bootstrapper: {
    entry: 'neutral',
    pitch: [
      (c) => `I built this without a rupee of outside money. ${c.d} ${c.rev} revenue, ${c.g}% growth, my own sweat. I do not love dilution, but ${c.ask} for ${c.eq} buys real growth. Convince me you deserve ${c.eq}.`,
      (c) => `${c.f}. Plain talk. ${c.d} We turned over ${c.rev}, growing ${c.g}%, with nobody else's money. I will take ${c.ask} for ${c.eq}, if the partner is worth it.`,
      (c) => `I come from a family that counts every rupee. ${c.d} ${c.rev} in sales, up ${c.g}%. ${c.ask} for ${c.eq} and no more. Every share I sell, I earned first.`,
    ],
    tells: ['Wears the same shirt as the first factory day.', 'Counts a figure on their fingers before answering.', 'Looks suspicious of the word "synergy".'],
    counter: ['If I give up this much, you must bring more than cash.', 'I can go to this. No lower.', 'Every percent matters. This one I can accept.'],
    reject: ['I have not given away the company for fifteen years. Not at that price.', 'No. I would rather grow slowly than sell cheap.'],
    accept: ['Done. You had better be worth it.', 'Agreed. I like how you negotiate.', 'Fine. Deal. Do not waste my cash.'],
    absurd: ['I worked ten years for this. That is an insult to all of them.', 'No.'],
    hesitate: ['I need to sleep on that, but I will not get to.', 'Hmm. That costs me something I cannot buy back.'],
    pleased: ['That is more than fair.', 'You respect the work. Good.'],
    walkout: ['I do not need this money badly enough. Good day.'],
    lostOut: ['I have survived without you before.'],
    rev: { win: ['Grew faster with your help than I would have alone. I admit it.', 'Every rupee worked hard. So did we.'], mid: ['Slow and steady. Like always.', 'We did not lose money. In this market, that counts.'], lose: ['I should have stayed small. Or kept control.', 'It cost me more than money.'] },
  },
  unrealistic: {
    entry: 'smug',
    pitch: [
      (c) => `${c.n} is the next unicorn, and the valuation says so. ${c.d} ${c.rev}, ${c.g}% growth. I'm asking ${c.ask} for just ${c.eq}. Frankly, that is a discount compared to the comparables I have seen.`,
      (c) => `I read that a company like mine sold for two thousand crore. ${c.d} We do ${c.rev} at ${c.g}% growth. ${c.ask} for ${c.eq}. I am giving you a bargain.`,
      (c) => `Let me save you time: I do not take lowball offers. ${c.d} ${c.rev} revenue, ${c.g}% growth, world-class team. ${c.ask} for ${c.eq}, which, again, is generous.`,
    ],
    tells: ['Opens with a slide of unicorn logos. One of them is theirs.', 'Scoffs audibly at a shark\'s question.', 'Straightens an invisible crown.'],
    counter: ['My comparables suggest more. This is as low as I will go.', 'Fine, a small concession for the right partner. This number.', 'I am being flexible, which I rarely am. This.'],
    reject: ['You clearly do not understand what we are building.', 'No. At that price I would be giving charity.'],
    accept: ['Alright. The market will prove me right.', 'Deal. You will thank me in five years.', 'Done. Remember, I offered you a bargain.'],
    absurd: ['At that valuation I might as well give it away.', 'Are you pricing a company or a samosa?'],
    hesitate: ['Hmm. That is below my expectations, but not by an outrageous amount.', 'Let me talk to my advisor. Who is me.'],
    pleased: ['Now you are showing respect.', 'That is closer to what we are worth.'],
    walkout: ['I am not going to be undervalued by amateurs.'],
    lostOut: ['You will see our valuation next year. Then you will remember me.'],
    rev: { win: ['Told you. A bargain at any price.', 'Exactly what I said. The valuation was modest.'], mid: ['The market has not caught up with my numbers.', 'We are still on a unicorn trajectory. Roughly.'], lose: ['The market misjudged us.', 'Comparables were lying to me.'] },
  },
};

export const WORDS = (s: string) => s.trim().split(/\s+/).length;

const TITLES = ['Dr.', 'Prof.', 'Capt.', 'Col.'];
/** Given name without honorifics: "Dr. Varun Kapoor" -> "Varun". */
export const firstName = (full: string): string => { const p = full.split(' '); return TITLES.includes(p[0]) && p[1] ? p[1] : p[0]; };
/** How the room addresses a founder: "Dr. Kapoor" or "Kavya". */
export const callName = (full: string): string => { const p = full.split(' '); return TITLES.includes(p[0]) ? `${p[0]} ${p[p.length - 1]}` : p[0]; };
