# VENTURE WARS — Capital. Conviction. Control.

A single-player investment reality show in the browser. You have ₹10 crore, twelve founders and four rival sharks.

## Run
```
npm install
npm run dev      # http://localhost:5173
npm test         # engine tests + balance report (writes balance.json)
npm run build    # type-check + production build
```
No API keys, servers or accounts. Everything runs locally; saves live in localStorage.

## How a season plays (about 15-20 minutes)
Opening Round (4 pitches) → First Reveal (Year 2) → Competition Round (4) → Crisis Round + Mid-season Reveal (Year 5) → Final Round (4) → Grand Reveal (Year 10) → ranking.
Each pitch happens on one screen: **A** the founder's 30-60 word pitch, **B** three questions chosen from six, **C** the sharks react and bid, **D** you decide (accept, better offer, negotiate aggressively, beat a shark, partner, custom, or "I'm out"). "Extended career" (30 pitches, one reveal per year) is still available under Customise.

## Architecture
`src/engine` is pure TypeScript (no React); `src/ui` + `src/store` only render and call it.
- `game.ts` state machine: season plan, pitch steps, negotiation, multi-year advances, crisis round, migration.
- `negotiation.ts` founder utility model; `recommend.ts` offer suggestions from live state; `rivals.ts` shark appraisal, reactions, banter, posture (leaders protect, laggards swing), learning.
- `reveal.ts` reveal cards and missed-opportunity replay (real ledger numbers; a rejected deal's value replays real follow-on dilution).
- `simulation.ts`, `valuation.ts`, `market.ts`, `ledger.ts`, `scoring.ts`, `save.ts` — kept from the original engine.
- `data/` startups (46), events (74), voices, banter.
AI hook: all founder/shark speech is chosen in `data/voices.ts`, `data/banter.ts` and `diligence.ts#answerQuestion`; replace those lookups to plug in an LLM. Numbers always come from the engine.

## Saves
Version 2 saves use `venturewars:v2:*`. Old 10-year saves (`venturewars:v1:*`) are never modified; "Import" copies them into an extended-career game.

## Balance (40 seeds per policy, scripted bots, final net worth as multiple of ₹10 cr)
oracle (knows hidden outcomes) median 2.2×, smart bot 1.1×, naive pay-the-ask 1.2×, random 0.9×, passive 1.0×. Rivals average 1.0–2.4× (Vikram strongest, Rhea weakest). Outcomes are heavy-tailed. The scripted "smart" bot is crude and does not beat the naive bot, so these numbers show that hidden quality matters, not how well a human can do. Treat balance as untuned.

## Known limitations
- Dialogue is rules-based; lines repeat occasionally (about 10% in a season).
- Founder tells and shark reactions are text plus portrait expressions; no voice or music.
- Early reveals can show large paper gains: asks are anchored to a neutral market, valuations to the live one.
- Mobile layout works but was only spot-checked; desktop is the target.
- No Playwright suite; the UI was verified by hand in a browser (see below).
