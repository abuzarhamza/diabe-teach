# Spec: Peer Adjudication and the Instructor Final Ruling in the React web app

**Status:** ready-for-agent
**Supersedes:** the "What to build" and acceptance criteria of `.scratch/react-web-ui/issues/09-adjudication-view.md` (that ticket now points here).
**Depends on:** react-web-ui 08, delivered as react-chain-mapping 01–05 and done as of `447f12c`. That work provides the chain list and its 2-second polling, `ChainBoard` tracing, the teacher's chain cards, and the board and chain fixtures.
**Research:** `.scratch/research/adjudication-api-contract.md`, as of `e72e29e`. It builds on `.scratch/research/chain-mapping-api-contract.md`.

**Decided by the user on 2026-11-28:**
- **Small server fix.** The server refuses a vote on your own chain, keeps one vote per learner per chain (a new vote replaces the old one), and refuses `ai-evaluate` from learners.
- **Votes are advisory.** Only the Instructor Final Ruling approves or rejects a chain.
- **No quality score.** The ruling form has no quality score.
- **Rulings in peer review only.** The ruling form appears only in `round-N:peer-adjudication`.
- **Test seam.** The seam carries over from react-game-setup and react-chain-mapping: rendered screens over the fake fetch, plus domain tests. Backend tests cover the server fix.

## Problem Statement

When the teacher presses "Start Round 1 peer review →", everyone sees a "coming soon" panel.

**Learners** can't see their classmates' chains, so they can't approve a chain whose story holds up or challenge a weak link. The game's whole idea, that peers judge each other's reasoning, doesn't happen.

**The teacher** can't approve or reject a chain. Only an approved chain counts in the standings, so every chain stays "To check". Round Summary (ticket 10) and Results (ticket 12) would then show nobody with a valid chain.

**The server has three holes**, which leave the browser to police the rules:
- A learner can vote on their own chain.
- A learner can vote as many times as they like, and every vote piles up.
- A learner can call `ai-evaluate` to approve their own chain. That approval counts in the standings.

**The ticket names an action that doesn't exist.** It says `peer-reject`, but the API calls the negative vote `peer-challenge`. A `peer-reject` request would be refused with a 400.

## Solution

### Server: three rule fixes

The contract changes with them. The request shapes stay the same, and each new refusal is a documented error code.
- **Your own chain:** a peer vote on your own chain is refused with 403 `CANNOT_VOTE_ON_OWN_CHAIN`.
- **One vote per learner per chain:** a new vote replaces that learner's earlier one, so the latest vote counts. The `peerVotes` list holds at most one entry per voter.
- **`ai-evaluate`:** a Capability Token that is not the instructor's is refused with 403 `FORBIDDEN_ROLE`. The web never offers this action.

### Learner: peer review

The learner's view in `round-1:peer-adjudication` and `round-2:peer-adjudication`:
- **The board.** The round's board is shown read-only. Selecting "Show on board" on a chain traces it.
- **"Review classmates"** lists every chain in the round except the learner's own.
  - **Each card** shows:
    - the author and the chain length
    - the status
    - the chain as "A → B → C"
    - the story, and the reason given for each link
  - **Above the list**, the note reads "Approve chains whose story holds up at every link. Challenge any weak step and say why."
  - **Voting.** An open card has an optional comment box ("Say which link is weak"), plus 👍 Approve and ✋ Challenge.
    - The learner's current vote shows as pressed.
    - Voting again changes the vote.
    - A polite message confirms it: "Vote recorded: approve." or "Vote recorded: challenge."
  - **A ruled card** shows "Teacher ruled: Approved" (or "Not approved") with the teacher's feedback, and no vote controls.
- **"My chains"** stays visible. Each of the learner's chains shows:
  - the class tally, "Class votes: 👍 n · ✋ m"
  - the vote comments
  - "Teacher: feedback" once the teacher has ruled

### Teacher: ruling

The teacher's view in the same phases builds on the existing follow-the-round view: the read-only board, the roster and the chain cards with Trace.
- **The filter.** "Chains to review" has a **To check / All** filter. To check is the default and shows the chains still `pending-review`.
- **Each card** shows:
  - the peer tally, "Peer votes: 👍 n · ✋ m"
  - each vote's voter, decision and comment
  - a **ruling form**: required feedback ("Feedback for the learner"), then **Approve** and **Reject**
- **The note** reads "Learners vote during peer review. Your ruling is final and locks the chain."
- **After a ruling,** the card shows "Your ruling: Approved — feedback" with a lock. A polite message says "Chain approved and locked." or "Chain rejected and locked."
- **Next phase.** While any chain is still To check, the control bar shows a note beside Next phase, for example "3 chains still to check". The note doesn't block Next.

### Only in peer review

Neither the vote controls nor the ruling form appear in chain mapping or the round summary.

## User Stories

### Learner

1. As a learner, I want to see my classmates' chains when peer review starts, so that I can judge their reasoning.
2. As a learner, I want my own chains left out of the review list, so that I only review other people's work.
3. As a learner, I want each classmate's chain shown with its author, length, keywords and story, so that I can judge it fairly.
4. As a learner, I want each link's reason shown when the author wrote one, so that I can see how they got from one keyword to the next.
5. As a learner, I want to trace a classmate's chain on the board, so that I can follow it on the grid.
6. As a learner, I want to approve a chain whose story holds up, so that good reasoning is recognised.
7. As a learner, I want to challenge a chain with a weak link, so that the teacher looks at it.
8. As a learner, I want to add an optional comment saying which link is weak, so that my challenge is useful.
9. As a learner, I want to see which way I voted on each chain, so that I don't lose track.
10. As a learner, I want to change my vote, with only my latest vote counting, so that I can change my mind.
11. As a learner, I want a short confirmation after voting, so that I know it was recorded.
12. As a learner, I want a chain the teacher has ruled on to show the ruling and feedback in place of vote buttons, so that I know it is settled.
13. As a learner, I want a message when there are no classmate chains ("No classmate chains this round."), so that an empty list makes sense.
14. As a learner, I want my own chains still listed, with the class tally and comments, so that I see what classmates thought.
15. As a learner, I want to see the teacher's ruling and feedback on my chains, so that I learn from it.
16. As a learner, I want the vote buttons disabled while my vote is sending, so that a double click doesn't send two votes.
17. As a learner whose vote fails, I want a plain message and my comment kept, so that I can try again.
18. As a learner whose vote reaches a chain the teacher has just ruled on, I want to be told it is already ruled, so that I understand why my vote didn't count.
19. As a learner who has left the game, I want to be told I can't vote, so that I'm not confused.
20. As a learner using a keyboard or screen reader, I want the vote buttons labelled with the chain's author, with their pressed state announced, so that I can review without a mouse.

### Teacher

21. As the teacher, I want every chain of the round listed during peer review, so that I can rule on them.
22. As the teacher, I want a To check / All filter that defaults to To check, so that I can see what is left.
23. As the teacher, I want the peer tally and every vote's voter, decision and comment on each chain, so that I can weigh the class's view.
24. As the teacher, I want to approve or reject a chain with required feedback, so that the learner knows why.
25. As the teacher, I want Approve and Reject disabled until there is feedback, and a plain hint saying so, so that I never send an empty ruling.
26. As the teacher, I want my ruling to lock the chain for good, so that no later vote changes it.
27. As the teacher, I want the card to show my ruling and feedback after I rule, so that I can see it was recorded.
28. As the teacher, I want a ruled chain to leave the To check list, so that the list shrinks as I work.
29. As the teacher, I want a short confirmation, "Chain approved and locked.", so that I know it worked.
30. As the teacher, I want the ruling form disabled while it is sending, so that a double click doesn't rule twice.
31. As the teacher whose ruling fails, I want a plain message and my feedback kept, so that I can try again.
32. As the teacher, I want to see how many chains are still To check beside Next phase, so that I don't move on by accident.
33. As the teacher, I want Next phase to keep working while chains are unchecked, so that I can move on when time runs out.
34. As the teacher, I want to trace any chain on the board, so that I can judge it on the grid.
35. As the teacher, I want the vote tallies to update as learners vote, about every two seconds, so that I can follow the class.
36. As the teacher, I want the extend and timer controls unchanged, so that I can give peer review more time.

### For the people building the app and the API

37. As a developer, I want the server to refuse a vote on your own chain with a documented code, so that no client can get it wrong.
38. As a developer, I want one vote per learner per chain on the server, so that tallies are the same in every client.
39. As a developer, I want `ai-evaluate` limited to the instructor, so that a learner can't approve their own chain.
40. As a developer, I want the adjudicate call in the sessions API module, using the contract's action names (`peer-approve`, `peer-challenge`, `instructor-approve`, `instructor-reject`), so that the browser never sends a name the API doesn't know.
41. As a developer, I want the chain list typed with its `verdict` and `peerVotes`, so that views never guess their shape.
42. As a developer, I want the vote, tally and ruling rules as plain functions, so that they are tested without a browser. These are: my latest vote, the tally, To check, ruled, and the refusal sentences.
43. As a developer, I want vote and verdict fixtures in the shared test support, so that tickets 10 and 12 can build on them.

## Implementation Decisions

### API: the server fix
- **Own-chain votes are refused.** `peer-approve` and `peer-challenge` are refused when the voter's `participantId` equals the chain's author, with a new error code `CANNOT_VOTE_ON_OWN_CHAIN` (403, `details { chainId }`). The check runs after the token, chain and lock checks and before the vote is recorded.
- **A new vote replaces the old one.** It replaces the voter's existing vote on that chain: its decision, its comment and its `votedAt`. It is no longer appended, so `peerVotes` holds at most one entry per `voterParticipantId`. Chains stored before this change may still hold several votes from one voter. Nothing migrates them, so readers must treat each voter's latest vote as theirs. The web's tally does exactly that.
- **`ai-evaluate` is instructor-only.** A participant's token gets 403 `FORBIDDEN_ROLE`. The action's other behaviour stays as it is, including its placeholder verdict. Fixing that is out of scope.
- **Contract (`docs/api/openapi.yaml`):**
  - `ApiErrorCode` gains `CANNOT_VOTE_ON_OWN_CHAIN`, and the adjudicate operation lists it under 403.
  - The operation gets a description that states:
    - who may call each action
    - that a peer vote replaces the voter's earlier vote
    - that an Instructor Final Ruling locks the chain
    - that a locked chain is refused with 409 before the role is checked
    - that votes and rulings have no phase or deadline check on the server
    - that peer votes never change `status`
  - `PeerVoteRecord.comment` is documented as possibly absent.
  - The generated request-schema module is regenerated if the change reaches it.
- **Recorded, not fixed** (Further Notes): the server has no phase gate, the path `roundNumber` is ignored, feedback isn't trimmed, `ai-evaluate` writes a placeholder verdict, and the verdict fields are never sent.

### Web: the sessions API module
- `SubmittedChainListItem` gains `verdict` and `peerVotes`, typed from the contract. The `verdict` fields the server writes are `isApproved`, `isLocked`, `decidedBy`, `decidedAt`, `feedback` and an optional `qualityScore`. Each `peerVotes` entry has `voterParticipantId`, `voterDisplayName`, `decision`, an optional `comment` and `votedAt`.
- `adjudicateChain(sessionId, roundNumber, chainId, body)` calls `adjudicateConceptChain` with the seat's Capability Token. There are four bodies:
  - `peer-approve` with an optional trimmed `comment`
  - `peer-challenge` with an optional trimmed `comment`
  - `instructor-approve` with trimmed `feedback`
  - `instructor-reject` with trimmed `feedback`
- The web never sends `ai-evaluate` and never sends `qualityScore`, which the user chose to leave out.
- The 200 reply has no display names, so it isn't merged into the cache. The hook invalidates the round's chain list instead.

### Web: hooks
- `useAdjudicateChain`: a mutation that invalidates the round's chain-list query on success. The `useSubmitChain` pattern is the model.
- The chain list keeps the existing 2-second `useRoundChains` poll.

### Web: domain (a pure module, beside the chain rules)
- **My vote.** Of a chain's votes, the latest one by the given `participantId`.
- **Tally.** Counts approvals and challenges, taking only each voter's latest vote, so older chains with duplicate votes still count correctly.
- **To check.** A chain is To check when its `status` is `pending-review` and its verdict is not locked.
- **Ruled.** A chain is ruled when its `verdict?.isLocked` is true.
- **Classmates' chains.** Every chain whose `participantId` is not the seat's.
- **Unchecked count.** How many of the round's chains are To check, for the note beside Next phase.
- **Refusal sentences:**

  | Response | Sentence |
  |---|---|
  | 409 `ADJUDICATION_LOCKED_BY_INSTRUCTOR` | "Your teacher has already ruled on this chain." |
  | 403 `CANNOT_VOTE_ON_OWN_CHAIN` | "You can't vote on your own chain." |
  | 403 `PARTICIPANT_HAS_LEFT` | "You've left this game." |
  | 404 `CHAIN_NOT_FOUND` | "That chain is no longer available." |
  | 409 `CONCURRENT_UPDATE_CONFLICT` | "Try again." |
  | 400 | a plain "couldn't record that" |
  | network failure | a plain message |

  A 403 `FORBIDDEN_ROLE` shows the existing no-seat screen. `chainRefusalSentence` is the model.

### Web: views
- `SessionShellPage` routes view `"adjudication"` by role: the learner's peer-review view or the teacher's ruling view. Both are keyed by `roundViewKey`, so drafts reset when the round changes.
- **Reuse.** The views reuse the read-only `ChainBoard` with tracing, the chain card from the teacher's mapping view, the status words, and the roster. The chain card is extended, not forked.
  - **Status words.** "To check", "Approved" and "Not approved" gain a "· teacher ruling" suffix with a lock when the chain is ruled.
- **The ruling form and the vote controls** render only in `round-N:peer-adjudication`. The phase decides: `phaseScreen(...).view === "adjudication"`. The deadline doesn't, because the server keeps votes and rulings open after `phaseEndsAt` and the timer only paces the class.
- **The teacher's control bar** shows "N chains still to check" beside Next phase in peer adjudication, when N > 0. The note is in a polite live region and doesn't block Next.
- **Focus.** After a vote, focus stays on the pressed button. After a ruling, focus moves to the card's ruling summary. Blank feedback leaves Approve and Reject disabled, with a hint linked to the textarea through `aria-describedby`. There is no `useEffect` and no `flushSync`; focus is moved in event handlers or mutation callbacks.
- **No quality score.** The ruling form has no quality score field. If an older chain already has a score from another client, it is not shown.

## Testing Decisions

- **What a test checks.** A good test checks only what a learner or teacher can see and what goes over the wire. That means the text, the pressed and disabled states, focus, and the requests the fake fetch records (filtered by method and path). It never checks hook internals. This is the seam the user confirmed on 2026-11-28.
- **Backend.** Use-case and route tests in the existing style, plus BDD steps in `classroom-session-journey` (run alone on `dev:local`):
  - A self-vote gets 403 `CANNOT_VOTE_ON_OWN_CHAIN`, and nothing is recorded.
  - A second vote by the same learner replaces the first: one entry, with the new decision and comment.
  - `ai-evaluate` with a participant's token gets 403 `FORBIDDEN_ROLE`, and with the instructor's token behaves as before.
  - The existing BDD vote and lock scenarios still pass. The step that counted appended votes is updated to the replace rule.
  - The contract and generated-schema tests stay green.
- **Domain test:**
  - my latest vote
  - the tally with duplicate votes from a stored chain
  - To check and ruled
  - classmates' chains
  - the unchecked count
  - each refusal sentence
- **Rendered screens over the fake fetch** (vote and verdict fixtures are added to the shared session fixtures):
  - **Learner:**
    - Own chains are absent from Review classmates.
    - Approve and Challenge send the right body to the right path with the participant's token.
    - The trimmed comment is sent, and the key is left out when the comment is blank.
    - The pressed state follows the latest vote.
    - Changing a vote sends the other action.
    - A ruled card shows the ruling and has no buttons.
    - My chains shows the tally, the comments and the teacher's feedback.
    - Each refusal shows its sentence, and the comment is kept.
    - There are no vote controls in chain mapping or the round summary.
  - **Teacher:**
    - The filter defaults to To check and switches to All.
    - The tally and the votes are listed with voter names.
    - Approve and Reject are disabled until the feedback is non-blank.
    - Each sends `instructor-approve` or `instructor-reject` with the trimmed feedback, and never `qualityScore`.
    - After the refetch, the card shows the ruling and leaves To check.
    - The "N chains still to check" note shows beside Next phase and doesn't block it.
    - There is no ruling form in chain mapping.
- **Live check.** New features go in `verify-diabe-teach-web`, added through `maintain-verification-skill`. They run in two or three browser contexts on `dev:prototype`, with no `VITE_API_KEY`:
  1. Two learners each submit a chain.
  2. The teacher starts peer review.
  3. Each learner sees only the other's chain, votes, then changes the vote.
  4. The teacher sees the tally and rules with feedback.
  5. The learner sees the ruling on their chain.
  6. The To check note counts down to 0.

## Out of Scope

- **Peer consensus.** A peer majority setting the status is out. The user chose advisory votes.
- **The quality score.** The user chose to leave it out of the form.
- **Showing the AI adjudicator** (`ai-evaluate`) anywhere in the web, and fixing its placeholder verdict.
- **A server-side phase or deadline gate** for votes and rulings. The web gates by phase; the server change waits for its own ticket.
- **Rulings in chain mapping or in the round summary.** The user chose peer review only.
- **Undoing, editing or unlocking a ruling.** The API has no call for it.
- **Round Summary standings** (ticket 10) and **Results** (ticket 12).
- **`adjudicationMode` changing the UI.** The server ignores it.
- **Trimming feedback, and checking the path `roundNumber`, on the server.** These are recorded only.

## Further Notes

- **The ticket's action names are corrected.** The ticket and the umbrella spec say `peer-reject`, but the API action is `peer-challenge`, and this spec uses the API name. The umbrella spec's lines are corrected to point here.
- **Where the 11 mismatches between the contract and the code end up:**
  - **Fixed** by the server change: self-votes (3), repeat votes (3) and `ai-evaluate`'s missing role check (4).
  - **Documented** in the contract: who may call each action (11), the lock coming before the role check (7), the possibly absent comment (10), and that votes never change the status.
  - **Avoided** by the web: `peer-reject` (1), which the web never sends, and the missing `adjudicatorType` and `overallFeedback` (5), which the web never reads; it reads `decidedBy` and `feedback`.
  - **Recorded** for later: the missing phase gate (2), the ignored path `roundNumber` (6), the untrimmed feedback and fractional `qualityScore` (8), and the reply that leaves out `stepRationales` (9), which the web works around by refetching.
- **Learners can read each other's feedback and votes.** After peer review starts, the chain list shows every learner every chain's votes, voter names and teacher feedback. This matches the paper's open, consensus-style review and is noted here so tickets 10 and 12 don't assume otherwise.
- **Unreviewed chains count for nothing in the standings.** Chains left To check when the teacher advances stay `pending-review` for good. The "still to check" note is how the teacher learns about them before moving on.
