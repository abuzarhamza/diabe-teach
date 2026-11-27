# 05: Teacher follows the round live

**What to build:** During `round-1:chain-mapping` and `round-2:chain-mapping`, an instructor seat sees the mapping view in place of "coming soon":

- **The board,** read-only: no card can be pressed.
- **A roster** with each learner's chain count this round. Counts come from the round's chain list, matched by `participantId`. Names come from the state's participants, and learners who left show "(left)".
- **A live chain list:** every chain submitted this round, polled every 2 s with the instructor's Capability Token. Each entry shows `participantDisplayName`, "A → B → C", the story and the status.
- **Tracing:** selecting a chain traces its path on the board, and selecting it again clears the trace.
- **No submit controls.**

The control bar and timer stay exactly as they are. Approve and Reject, the "To check" filter and peer votes are ticket 09.

**Blocked by:** 03 (Learner submits a chain and sees My chains)

**Status:** done

**Spec:** `../spec.md`

- [x] Screen test: an instructor seat sees the board with every card disabled, and no Submit, story or rationale controls.
- [x] Screen test: the roster counts match a chain-list reply with chains from two learners; a departed learner shows "(left)".
- [x] Screen test: the list shows names, labels and story; selecting a chain marks its cells as traced, and selecting again clears it.
- [x] Screen test: the chain-list request carries the instructor's Capability Token and is polled.
- [x] Manual check, in two browser contexts against `dev:local` + `dev:prototype`: a learner submits, and the teacher's list and count show it within about 2 s.

## Comments

**Built (2026-11-27).** Domain: `web/src/domain/round-roster.ts` `roundRoster(participants, chains)` → `{ participantId, name, chainCount }[]` in the state's order, " (left)" on `leftAt` (`web/tests/domain/round-roster.test.ts`). View: `views/TeacherMappingView.tsx` (the Session Shell routes the instructor seat there in chain-mapping; `ComingSoonView` stays for other phases). It reuses `ChainBoard` with no `onPress` (read-only) and the traced chain's `path`, and `useRoundChains` (works with the instructor seat as is). The traced chain is a `useState` chain id; a chain missing from the list traces nothing (derived, no effect). Chains are listed oldest first by `submittedAt`. The status words moved to `views/chain-status.ts` (shared with My chains). Non-blank `stepRationales` show as an `ol.steps-r` like the prototype. `.roster` styles came from the prototype's shared.css, as a `ul`. Tests: `web/tests/features/game-session/teacher-mapping.test.tsx`.

**For ticket 09.** Each `article.chain` in "Chains this round" is `RoundChainCard`; add the ruling form and the "To check"/"All" filter there (the list today shows every status). The trace toggle is a plain button whose text changes ("Trace on board" / "Hide on board"); focus stays on it. No "Clear highlight" button (the ticket only asked for select-again).

**Manual check.** Run `cm05-follow` (dev:prototype via launch.sh, no `VITE_API_KEY`; the brief says `dev:local`, but the verify skill requires dev:prototype, the same in-memory stack with the key check off). Teacher signed in and started the game in tab 1; Asha joined in tab 2; tab 1 advanced to Round 1 with the control bar: 49 tiles, 0 enabled, no Submit or textboxes, roster "Asha 0", "No chains submitted yet this round.". Asha submitted a 4-card chain (201); tab 1 showed "Asha 1" and the chain (name, labels, story, "To check") 1.28 s after the click (0.67 s after the 201). Trace on board marked the 4 tiles and drew the line; Hide on board cleared it. Chain list polled every ~2 s with 200s; no console errors. Submit was clicked with a JS `click()` on the button (the picks, story and trace were real clicks). Evidence in `.verification/cm05-follow/teacher-follows/`.
