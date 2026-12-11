# Learners review classmates' chains and vote (Peer review)

In `round-N:peer-adjudication` a learner's game screen shows the round's board read-only, a "Review classmates" panel and "My chains". Review classmates lists every chain of the round except the learner's own, each with its story, the non-blank link reasons, `Show on board`, an optional comment box and two vote buttons, 👍 Approve and ✋ Challenge. The panel's count reads "1 chain" or "N chains". A vote shows "Vote recorded: approve." (or "…challenge.") for that chain until the teacher rules on it or the learner votes on another chain, and the pressed button shows the learner's current vote. Voting again replaces the earlier vote: the server keeps one vote per learner per chain. My chains shows the class tally and the classmates' comments on each of the learner's own chains.

## Sub-features

- `pr-classmates-only`: Review classmates lists only the other learners' chains ("<name> · 4 keywords"); the learner's own chain is absent there and shows in My chains with "Class votes: 👍 0 · ✋ 0". The board has 0 enabled tiles and the note "Pick a chain to see it on the board"; the panel note reads "Approve chains whose story holds up at every link. Challenge any weak step and say why.".
- `pr-approve-comment`: typing a comment and clicking `Approve <name>'s chain` sends `POST …/chains/<chainId>/adjudicate -> 200`; `role="status"` reads "Vote recorded: approve.", Approve is `aria-pressed=true`, focus stays on it, and the comment is kept.
- `pr-change-vote`: replacing the comment and clicking `Challenge <name>'s chain` reads "Vote recorded: challenge.", Challenge pressed and Approve not.
- `pr-one-vote`: the teacher's card and the server both hold one vote from this learner, the latest one (`challenge` with the new comment).
- `pr-count`: the Review classmates count (`.eyebrow`, upper-cased by CSS) reads "1 chain" with one classmate chain and "2 chains" with two (react-bug-batch 04).
- `pr-vote-clears`: "Vote recorded: …" empties once the polled list shows the voted chain ruled (its card then shows "Teacher ruled: …"); a vote on a second chain replaces it, and ruling the first chain then leaves it (react-bug-batch 04).
- `pr-comments-mine`: the author's My chains shows "Class votes: 👍 n · ✋ m" and a `list` "Comments on your chain" with "<voter>: <comment>".

## How to get to it (user POV)

- Join a game with the Room Code, submit a chain in Round 1, and wait for the teacher's `Start Round 1 peer review →`: the screen changes by itself.

## Driving it with Claude in Chrome

Preconditions:

- Baseline from [README](./README.md), and `vweb doctor` is healthy. `vapi` and `vweb` are not on PATH: run them from the repo root as `node --import tsx .agents/skills/verify-diabe-teach-api/scripts/vapi.ts …` and `node --import tsx .agents/skills/verify-diabe-teach-web/scripts/vweb.ts …` (see [README](./README.md#commands)).
- The [three-tab setup](../SKILL.md#drive) up to Round 1 peer review: tab 1 the teacher, tab 2 Asha, tab 3 Bilal, each learner with one submitted chain. Drive this feature and [Teacher rules on chains](./teacher-ruling-three-tabs.md) on the same game: vote here first, then rule.

Steps:

- **`pr-classmates-only`.** In tab 2, poll until the `h2` "Review classmates" exists and its panel holds an `article` (not just any `aside article.chain`: see Gotchas). Read the pill "ROUND 1: PEER REVIEW", enabled tiles (0), the board note, the panel's `p.note`, the classmate cards' `.by` (only "Bilal · 4 keywords"), each card's buttons with `aria-pressed` (both `false`), the comment box's `aria-label` and placeholder ("Comment on Bilal's chain (optional)", "Say which link is weak") and My chains' text. Read tab 3 the same way: only "Asha · 4 keywords". `pr-count`: each panel's `.eyebrow` `textContent` reads "1 chain" (read it after a classmate `article` exists, see Gotchas).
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
- **`pr-vote-clears` (first half).** Done in [Teacher rules on chains](./teacher-ruling-three-tabs.md) `tr-learners-see`: after the teacher rules on the chain a learner voted on last, that learner's `aside p.toast.ok[role=status]` is empty.
- **`pr-count` "2 chains" and `pr-vote-clears` (second half).** These need a round with two classmate chains and a ruling on only one of them. Drive them in Round 2 of a game advanced with `vapi`: one browser learner, the classmates and the teacher through the API (the [two-round recipe](../SKILL.md#drive)). In the learner's tab, poll until Review classmates holds two `article`s and read `.eyebrow` `textContent` "2 chains". Click `Approve Bilal's chain` (poll the toast for "Vote recorded: approve."), then `scroll_to` and click `Challenge Chen's chain` ("Vote recorded: challenge."). Rule Bilal's chain with `vapi` (`instructor-approve`), poll for `article p.ruling`, and read: the toast still "Vote recorded: challenge.", Bilal's card "APPROVED · TEACHER RULING 🔒" with "Teacher ruled: Approved — …" and no vote buttons, Chen's card "TO CHECK" with `Challenge Chen's chain` pressed. Proven in run `maintain-web-2026-12-07-bb`.
- **Finish.** Go on to [Teacher rules on chains](./teacher-ruling-three-tabs.md), which ends the run.

## Gotchas

- The refusals ("You can't vote on your own chain.", "Your teacher has already ruled on this chain.", "You've left this game.", 400, network) can't be provoked in the browser: the screen hides the controls that would cause them. Screen tests cover them (`web/tests/features/game-session/rulings-and-refusals.test.tsx`).
- The vote buttons use `aria-disabled` while sending, not `disabled`: don't read `disabled` to tell whether a vote is in flight.
- Read the confirmation from `aside p.toast.ok[role=status]`. It belongs to the chain last voted on: it empties once the polled list shows that chain ruled, and a vote on another chain replaces it (react-bug-batch 04, run `bb04-peer-review`).
- The panel's count reads "1 CHAIN" for one chain and "N CHAINS" otherwise (CSS upper-cases it; react-bug-batch 04). Read `textContent` for the lower-case words.
- The count reads "0 chains" for a moment after the phase changes, until the round's chain list arrives. Poll for an `article` inside the Review classmates panel (`[...document.querySelectorAll('h2')].find(h => h.innerText === 'Review classmates').closest('section')`) before you read it. `aside article.chain` alone also matches the learner's own chain in My chains, so it can come back first (seen in run `maintain-web-2026-12-07-bb`).
- Don't read the seat tokens out of `sessionStorage` for the server's view: join a learner with `vapi` instead.
