# Learner builds and submits chains (Chain Mapping)

In `round-N:chain-mapping` a learner's game screen shows the round's dealt board (7 × 7 for `diabe-teach`, `group` "Board" of tile buttons named by the keyword), a "Build a chain" panel and a "My chains" panel. The learner taps a first keyword, then keywords touching the last one (diagonals count); only those and the last pick are enabled. Tapping the last pick again takes it back; `Undo` drops the last pick and `Clear` empties the chain. Each link gets an optional "How does A lead to B?" box, and the whole chain needs a story. `Submit chain` is enabled once the chain has the board's minimum length (4 for `diabe-teach`) and a story, and isn't a repeat of one of the learner's own chains. After the submit the builder empties, focus goes to the board, "Chain submitted. Build another!" shows, and the chain appears in My chains as "To check". When the round's deadline plus a 5 s grace window has passed, everything is disabled with "Time's up. Wait for your teacher to start peer review.", the draft kept; the teacher's `+1 min` reopens it on the next poll.

## Sub-features

- `cm-board`: the dealt board with 49 enabled tiles, "Tap any keyword on the board to start." and the hint "Pick at least 4 touching keywords.".
- `cm-build`: picks show as "<keyword>, step N" (`aria-pressed`), a line joins them, only the touching tiles (class `near`) and the last pick stay enabled, the `list` "Your chain" reads "1. A", "2. B", … with a textbox "How does A lead to B?" per link; at the minimum length the hint becomes "Add the story to submit.".
- `cm-takeback`: tapping the last pick removes it; `Undo` removes the last pick; `Clear` empties the chain, disables `Undo`/`Clear` and moves focus to the board.
- `cm-submit`: `Submit chain` sends `POST …/rounds/1/chains -> 201` then `GET …/chains -> 200`; the builder empties, focus is on the board, `.toast.ok` reads "Chain submitted. Build another!", My chains shows "4 keywords", "To check", "A → B → C → D".
- `cm-duplicate`: building the same chain again with a story shows "You've already submitted this chain." and keeps `Submit chain` disabled (nothing is sent).
- `cm-closed`: past the deadline + 5 s the header timer reads "Time's up" (class `clock over`), 0 tiles are enabled, the story, link boxes, `Submit chain`, `Undo` and `Clear` are disabled, the note reads "Time's up. Wait for your teacher to start peer review.", the board's top note "Pick a keyword touching your last one (highlighted)." is gone (it shows only while the round is open and a chain is being built; react-bug-batch 03), and the draft is still there.
- `cm-reopen`: `+1 min` (from the teacher) reopens the board and the builder on the learner's next poll, with the same draft (and, from source, the top note back while the draft is non-empty).

## How to get to it (user POV)

- Join a game with the Room Code on `/login`, and wait until the teacher starts Round 1: the screen changes by itself.

## Driving it with Claude in Chrome

Preconditions:

- Baseline from [README](./README.md), and `vweb doctor` is healthy. `vapi` and `vweb` are not on PATH: run them from the repo root as `node --import tsx .agents/skills/verify-diabe-teach-api/scripts/vapi.ts …` and `node --import tsx .agents/skills/verify-diabe-teach-web/scripts/vweb.ts …` (see [README](./README.md#commands)).
- A game created through the API with a short round, so the closing can be seen in one run (the browser's shortest timer is 3 min). See [SKILL.md: a game advanced through the API](../SKILL.md#drive). Use `roundMappingSec: 90`: that leaves about 80 s for the build, submit and duplicate steps, which is enough when you don't stop to write evidence in between. Write the `vweb record` files while you wait for the close.

Steps:

- **Setup.** `vapi` sign-up and create (as in SKILL.md, with `"roundMappingSec":90`). Read the Room Code from `vapi vars` (`roomCode`). In a tab of your own, join as `Asha` on `/login` and wait for `.phase-pill` "PRE-TEST". Then advance twice with `vapi` (`--expect-field state.currentPhase=round-1:chain-mapping --expect-field state.activeBoard.minChainLength=4` on the second). The clock starts now.
- **`cm-board`.** Poll for `[role=group][aria-label=Board]`. Read the pill "ROUND 1: BUILD CHAINS", 49 tiles, all enabled, the `aside .note` hint and the empty text. Return the first row's labels: the board is shuffled per game, so you pick from what was dealt.
- **`cm-build`.** `find` the first four tiles of row 0 (they touch in a line) plus `Undo`, `Clear`, the story textbox and `Submit chain`, and click the four tiles. Read the pressed labels, the enabled labels (the last pick and its neighbours), the `near` count, `ol[aria-label="Your chain"] li .kw`, the link textboxes' labels, `.overlay polyline` present, and the hint "Add the story to submit.".
- **`cm-takeback`.** Click the last pick again, then `Undo`: the chain is the first two picks and the hint is back to "Pick at least 4 touching keywords.". Click `Clear`: 0 pressed, 49 enabled, `document.activeElement` is the "Board" group, `Undo` disabled.
- **`cm-submit`.** Pick the same four again, click the story box and type a story. `read_console_messages` (`\[API\] POST`, `clear: true`), click `Submit chain`, then poll for `aside article.chain`. Read `.toast.ok` (not `.toast[role=status]`: two empty toasts come first), focus, the empty builder and My chains. Read the console: `POST …/rounds/1/chains -> 201` and a `GET …/chains -> 200`.
- **`cm-duplicate`.** Pick the same four again and type any story: the hint is "You've already submitted this chain." and `Submit chain` is disabled. Leave this draft in place for the next step.
- **`cm-closed`.** Wait in `javascript_tool` for the `aside .note` to start with "Time's up" (poll every 200 ms, cap the wait at 28 s, and call it again if needed). Read the timer and its class, enabled tiles, the draft, the story's length and `disabled`, the disabled buttons, and the top note `.row.between span.note[aria-live=polite]` (read it before the close too: "Pick a keyword touching your last one (highlighted)."; after: empty, the span still present). Screenshot.
- **`cm-reopen`.** `vapi req … POST '/api/v1/sessions/{{sessionId}}/phase/extend' --auth instructorToken --json '{"seconds":60}' --expect 200`, then poll the learner tab until `#chain-story` is enabled: the timer counts down again from about 01:00 (the server sets `max(phaseEndsAt, now) + 60 s`, so 01:00 or 01:01 is right), the draft and story are back, and the touching tiles are enabled (in run `maintain-web-2026-11-27-cm` it had already reopened when the read started).
- **Finish.** Close the tab (the learner never signed in), run cleanup.

## Gotchas

- Each `vapi req` round trip takes 0.3 to 1.5 s and each Chrome tool call about 1 s, so a 90 s round has room for one build-and-submit cycle plus the duplicate check. Don't screenshot or record between steps; the reads' JSON is enough to record later.
- The duplicate check is local: the server's 409 can't be reached in the browser. The other refusals (422, 409 closed, 403) can't either: the closed UI and the local checks stop the learner first. Screen tests cover them (`web/tests/features/game-session/round-closing.test.tsx`).
- The grace window means a submit up to 5 s after "Time's up" is still accepted (seen in run `cm04-closing`). Don't call the builder closed when the timer first reads "Time's up": wait for the closed note.
- The board's top note "Pick a keyword touching your last one (highlighted)." shows only while the round is open and a chain is being built: once the closed note appears it is gone, the draft still drawn (react-bug-batch 03; before it, the note stayed, seen in run `maintain-web-2026-11-27-cm`).
- The board is shuffled per game; refs and labels from one game don't carry over to the next.
