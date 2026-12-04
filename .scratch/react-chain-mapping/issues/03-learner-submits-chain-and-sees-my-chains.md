# 03: Learner submits a chain and sees My chains

**What to build:**

**Explaining the chain:**
- An optional "How does A lead to B?" input sits between each pair of steps.
- A required "The story of your chain" textarea takes the narrative.

**Submit chain:**
- It is enabled only when all of these hold: the chain reaches the board's `minChainLength`, the trimmed story is not blank, the chain (forward or reversed) is not already among My chains for this round, and the request is not in flight.
- The hint says what is missing: "Pick at least N touching keywords." or "Add the story to submit."

**The request** is `POST /api/v1/sessions/{sessionId}/rounds/{activeRoundNumber}/chains`, with the participant seat's Capability Token. Its body:
- `path` is the picked cells as `{ row, col }`.
- `narrativeExplanation` is trimmed.
- `stepRationales` is sent only when at least one box has text. It then has `path.length - 1` trimmed strings, with `""` for a blank box.
- The deprecated `keywordIds` is never sent.

**After the 201:**
- The builder clears.
- A polite status says "Chain submitted. Build another!"
- Focus returns to the board.
- The round's chain list is refetched.

**My chains:**
- It lists `GET …/rounds/{n}/chains`, polled every 2 s while the view shows. The server returns only the learner's own chains during mapping.
- Each chain shows "A → B → C" (labels from its `path` on the board), its length and its status.
- When empty it says "Chains you submit appear here."

A learner may submit any number of distinct chains.

**Blocked by:** 02 (Learner builds a chain on the board)

**Status:** done

**Spec:** `../spec.md`

- [x] Screen test: Submit is disabled below the minimum, with a blank or whitespace story, and for a chain already in My chains, forward or reversed.
- [x] Screen test: the recorded request has the exact path, round number, token and body, both with every rationale blank (no `stepRationales`) and with one filled in (all `path.length - 1` entries).
- [x] Screen test: after the 201 the builder is empty, the status shows, and a second chain-list request is recorded.
- [x] Screen test: My chains renders labels, length and status, and the empty text.
- [x] Manual check: a learner submits a chain against `dev:local` and it appears in My chains.

## Comments

**Built (2026-11-27).** Domain: `chain-path.ts` gained `chainSubmission(path, story, links)` (the exact body: trimmed story, `stepRationales` only when a box has text, then `path.length - 1` trimmed strings) and `missingForSubmit(path, story, min, myChainPaths)` → `"length" | "story" | "duplicate" | null`. API: `sessions-api.ts` `submitChain`, `listRoundChains`, types `SubmittedChainListItem`/`RoundChains` (no `verdict`/`peerVotes` typed yet: ticket 09). Hooks: `useRoundChains(sessionId, n)` (2 s poll, key `["sessions", id, "rounds", n, "chains", token]`) and `useSubmitChain(sessionId, n)` (invalidates that key on 201). View: `ChainMappingView.tsx` `ChainBuilder` holds `path`, `links`, `story`, `submitted` in `useState`; rationale inputs sit inside each step's `li` (so the `li` text is still "N. Label"); `MyChains` renders `article.chain` with the prototype's status words. Tests: `web/tests/features/game-session/submit-chain.test.tsx`, new domain cases, fixture `chainsReply(n, chains)`.

**For later tickets.** 04: `submit.mutate` has only an `onSuccess`; add the refusal texts in an `onError` there (the draft is already kept on error), and the closed state can disable the builder via `missingForSubmit`-like gating. The duplicate hint "You've already submitted this chain." is the same sentence the spec gives for the 409. A view without `activeRoundNumber` shows the no-board message. 05: `useRoundChains` works for the instructor seat too.

**Manual check.** Run `cm03-submit` (dev:prototype via launch.sh, no `VITE_API_KEY`): teacher-paced classroom game via `vapi`, Asha joined in Chrome, advanced to Round 1 (7 × 7, min 4); picked 4 cards, typed a padded story and the 2nd rationale, Submit → `POST …/rounds/1/chains -> 201` then `GET …/chains -> 200`; builder emptied, focus on Board, "Chain submitted. Build another!", My chains shows "4 keywords · To check · Hypoglycemia → Polyphagia → Dyslipidaemia → Glycemic Index". Server list (instructor token) holds the trimmed story and `["", "overeating raises blood fats", ""]`. No console errors. Evidence in `.verification/cm03-submit/`. (Run on dev:prototype, the same in-memory API stack as `dev:local` but with the key check off, as the verify skill requires.)
