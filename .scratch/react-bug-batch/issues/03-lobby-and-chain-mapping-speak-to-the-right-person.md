# 03: The Lobby and Chain Mapping speak to the right person

**What to build:** Two copy fixes on session screens, web only.
- **Lobby.** "Waiting for classmates to join…" shows when there is no *other* learner: for the teacher, while no learner has joined; for a learner, while they are the only one. "Keep this tab open. The game screen opens by itself when your teacher starts." shows to learners only.
- **Chain Mapping.** "Pick a keyword touching your last one (highlighted)." shows only while the round accepts chains and a chain is being built; once the round closes it is gone. The polite live region stays in place.

**Blocked by:** None (can start immediately)

**Status:** done

**Spec:** `../spec.md`

- [x] Screen test: teacher Lobby with 0 learners shows the waiting note; with 1 learner it doesn't; the teacher never sees "Keep this tab open".
- [x] Screen test: learner alone sees the waiting note and "Keep this tab open"; with a classmate, no waiting note.
- [x] Screen test: Chain Mapping shows the hint while building in an open round, and not after the round closes (with a path still drawn).
- [x] typecheck:web, vitest, lint:web, build:web no worse.

## Comments

**Built.** `LobbyView` shows "Waiting for classmates to join…" while no participant other than the viewer's own seat is listed (`!state.participants.some(p => p !== me)`; for the teacher `me` is null, so it is "nobody listed"). A departed learner still counts as listed, as before (no test asked for otherwise). "Keep this tab open…" renders for `seat.role === "participant"` only. `ChainMappingView`'s top hint is now `open && path.length > 0`, using the same `open` flag that enables board presses; the polite `span` stays mounted. Tests: `web/tests/features/game-session/lobby-copy.test.tsx` and `chain-mapping-hint.test.tsx`, both over `sessionScreenReplies`. The verify skill's two "product gap" gotchas (instructor-controls-two-browsers.md, chain-mapping-learner.md) now describe the fixed behaviour.

**Red → green cycles, in order.**
1. "stops waiting for classmates on the teacher's screen once one learner has joined": failed (the note showed with Asha in) → `noClassmates` replaces `roster.length <= 1`.
2. "never tells the teacher to keep the tab open" (nobody / one learner): failed (the `<p class="note">` rendered) → gated on the participant seat.
3. "drops the hint once the round has closed, with the chain still drawn on the board": failed at the hint assertion (closed note and 2 steps present) → `open &&` added.

**Pinned behaviour, proved by breaking the code.** "tells the teacher it is waiting… while nobody has joined", the learner-alone and learner-with-classmate tests, and "shows the hint while the learner builds a chain in an open round" passed on first run; each failed when the note/hint was forced off (or the waiting note forced on), then passed again after restoring.

**Manual check** (verify-diabe-teach-web on dev:prototype, run `bb03-lobby-hint`): teacher Lobby with 0 then 1 learner, Asha alone then with Bilal (joined via vapi), hint while building and gone after the 3-min round closed with the draft drawn. The first close was lost to a tab reload caused by a dropped Chrome-extension connection during a batched long wait; re-run after the teacher's +1 min (tiles picked in-page with `element.click()`).
