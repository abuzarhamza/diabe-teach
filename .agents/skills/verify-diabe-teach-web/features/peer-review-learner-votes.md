# Learners review classmates' chains and vote (Peer review)

In `round-N:peer-adjudication` a learner's game screen shows the round's board read-only, a "Review classmates" panel and "My chains". Review classmates lists every chain of the round except the learner's own, each with its story, the non-blank link reasons, `Show on board`, an optional comment box and two vote buttons, 👍 Approve and ✋ Challenge. A vote shows "Vote recorded: approve." (or "…challenge."), and the pressed button shows the learner's current vote. Voting again replaces the earlier vote: the server keeps one vote per learner per chain. My chains shows the class tally and the classmates' comments on each of the learner's own chains.

## Sub-features

- `pr-classmates-only`: Review classmates lists only the other learners' chains ("<name> · 4 keywords"); the learner's own chain is absent there and shows in My chains with "Class votes: 👍 0 · ✋ 0". The board has 0 enabled tiles and the note "Pick a chain to see it on the board"; the panel note reads "Approve chains whose story holds up at every link. Challenge any weak step and say why.".
- `pr-approve-comment`: typing a comment and clicking `Approve <name>'s chain` sends `POST …/chains/<chainId>/adjudicate -> 200`; `role="status"` reads "Vote recorded: approve.", Approve is `aria-pressed=true`, focus stays on it, and the comment is kept.
- `pr-change-vote`: replacing the comment and clicking `Challenge <name>'s chain` reads "Vote recorded: challenge.", Challenge pressed and Approve not.
- `pr-one-vote`: the teacher's card and the server both hold one vote from this learner, the latest one (`challenge` with the new comment).
- `pr-comments-mine`: the author's My chains shows "Class votes: 👍 n · ✋ m" and a `list` "Comments on your chain" with "<voter>: <comment>".

## How to get to it (user POV)

- Join a game with the Room Code, submit a chain in Round 1, and wait for the teacher's `Start Round 1 peer review →`: the screen changes by itself.

## Driving it with Claude in Chrome

Preconditions:

- Baseline from [README](./README.md), and `vweb doctor` is healthy. `vapi` and `vweb` are not on PATH: run them from the repo root as `node --import tsx .agents/skills/verify-diabe-teach-api/scripts/vapi.ts …` and `node --import tsx .agents/skills/verify-diabe-teach-web/scripts/vweb.ts …` (see [README](./README.md#commands)).
- The [three-tab setup](../SKILL.md#drive) up to Round 1 peer review: tab 1 the teacher, tab 2 Asha, tab 3 Bilal, each learner with one submitted chain. Drive this feature and [Teacher rules on chains](./teacher-ruling-three-tabs.md) on the same game: vote here first, then rule.

Steps:

- **`pr-classmates-only`.** In tab 2, poll until the `h2` "Review classmates" and an `aside article.chain` exist. Read the pill "ROUND 1: PEER REVIEW", enabled tiles (0), the board note, the panel's `p.note`, the classmate cards' `.by` (only "Bilal · 4 keywords"), each card's buttons with `aria-pressed` (both `false`), the comment box's `aria-label` and placeholder ("Comment on Bilal's chain (optional)", "Say which link is weak") and My chains' text. Read tab 3 the same way: only "Asha · 4 keywords".
- **`pr-approve-comment`.** `find` "Comment on Bilal's chain textbox, Approve Bilal's chain button, Challenge Bilal's chain button". `read_console_messages` (`\[API\] POST`, `clear: true`), click the comment box, type "  story holds up  ", click `Approve Bilal's chain`. Poll for `aside p.toast.ok[role=status]` text, then read both buttons' `aria-pressed`, `document.activeElement`'s `aria-label` and the comment's value. Read the console: one `POST …/adjudicate -> 200`.
- **`pr-change-vote`.** `triple_click` the comment box, type "amylin link is weak", click `Challenge Bilal's chain`. Poll until the status reads "Vote recorded: challenge.", then read the pressed states and the focus.
- **Second learner's vote.** In tab 3, comment "clear story" and click `Approve Asha's chain`: "Vote recorded: approve.".
- **`pr-one-vote`.** In tab 1, poll until the tallies read "Peer votes: 👍 1 · ✋ 0" (Asha's chain) and "Peer votes: 👍 0 · ✋ 1" (Bilal's), and read the `ul[aria-label^="Peer votes on"] li` entries: "Bilal: 👍 Approve — clear story" and "Asha: ✋ Challenge — amylin link is weak", one entry per voter. For the server's view, join a third learner with `vapi` and read the round's chains with that learner's token (a learner may list every chain in peer review):

  ```bash
  vapi req peer-review-learner-votes second-view-join POST /api/v1/sessions/join --json '{"roomCode":"<code>","displayName":"Chen"}' --expect 200 --save sessionId=sessionId --save chenToken=participantToken | sed -n 1p
  vapi req peer-review-learner-votes second-view-chains GET '/api/v1/sessions/{{sessionId}}/rounds/1/chains' --auth chenToken --expect 200 | sed -n 1p
  ```

  Bilal's chain has one `peerVotes` entry from Asha, `challenge`, "amylin link is weak". Chen then shows in the teacher's "Learners" list with 0 chains: say so in the evidence.
- **`pr-comments-mine`.** In tab 3, read My chains: "Class votes: 👍 0 · ✋ 1" and "Asha: amylin link is weak". Tab 2's My chains: "Class votes: 👍 1 · ✋ 0", "Bilal: clear story".
- **Finish.** Go on to [Teacher rules on chains](./teacher-ruling-three-tabs.md), which ends the run.

## Gotchas

- The refusals ("You can't vote on your own chain.", "Your teacher has already ruled on this chain.", "You've left this game.", 400, network) can't be provoked in the browser: the screen hides the controls that would cause them. Screen tests cover them (`web/tests/features/game-session/rulings-and-refusals.test.tsx`).
- The vote buttons use `aria-disabled` while sending, not `disabled`: don't read `disabled` to tell whether a vote is in flight.
- Read the confirmation from `aside p.toast.ok[role=status]`. It belongs to the chain last voted on: it empties once the polled list shows that chain ruled, and a vote on another chain replaces it (react-bug-batch 04, run `bb04-peer-review`).
- The panel's count reads "1 CHAIN" for one chain and "N CHAINS" otherwise (CSS upper-cases it; react-bug-batch 04).
- Don't read the seat tokens out of `sessionStorage` for the server's view: join a learner with `vapi` instead.
