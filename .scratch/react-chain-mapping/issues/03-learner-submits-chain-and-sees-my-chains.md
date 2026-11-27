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

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Screen test: Submit is disabled below the minimum, with a blank or whitespace story, and for a chain already in My chains, forward or reversed.
- [ ] Screen test: the recorded request has the exact path, round number, token and body, both with every rationale blank (no `stepRationales`) and with one filled in (all `path.length - 1` entries).
- [ ] Screen test: after the 201 the builder is empty, the status shows, and a second chain-list request is recorded.
- [ ] Screen test: My chains renders labels, length and status, and the empty text.
- [ ] Manual check: a learner submits a chain against `dev:local` and it appears in My chains.
