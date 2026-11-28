# 02: Learners review classmates' chains and vote

**What to build:** In `round-1:peer-adjudication` and `round-2:peer-adjudication`, a learner seat sees the peer-review view in place of "coming soon".

**What the learner sees:**
- The round's board, read-only.
- **Review classmates:** every chain in the round's list whose `participantId` is not the seat's. A note above it reads "Approve chains whose story holds up at every link. Challenge any weak step and say why." When there are none, it says "No classmate chains this round."
- **Each card:** the author · length, the status, "A → B → C", the story, and any non-blank link reasons. "Show on board" traces the chain on the board.
- **Each unlocked card** also has:
  - an optional comment input ("Say which link is weak")
  - 👍 Approve and ✋ Challenge, each with an accessible name that includes the author, and `aria-pressed` set from the learner's latest vote

**Voting:**
- A vote sends `peer-approve` or `peer-challenge` with the participant's Capability Token. A non-blank comment is trimmed and sent; a blank one is left out.
- Voting again sends the other action.
- While sending, both buttons are disabled.
- On success the round's chain list is refetched, and a polite status says "Vote recorded: approve." or "Vote recorded: challenge."
- Vote controls appear only in peer-adjudication, never in chain-mapping or the round summary.

**Code:**
- **API module:** `adjudicateChain`, and the chain list typed with `verdict` and `peerVotes` from the contract.
- **Domain module:** my latest vote, the tally (each voter's latest vote only), classmates' chains, To check, ruled, and the unchecked count.
- **Tests:** vote and verdict fixtures in the shared session fixtures. The view reuses the existing read-only board, tracing and chain card; it does not fork them.

**Blocked by:** 01 (The server enforces the voting rules)

**Status:** done

**Spec:** `../spec.md`

- [x] Domain test: the latest vote; the tally, including a stored chain with duplicate votes from one voter; To check; ruled; classmates' chains; the unchecked count.
- [x] Screen test: the learner's own chains are absent; the empty text shows.
- [x] Screen test: Approve and Challenge send the exact body to the exact path with the participant's token; a trimmed comment is sent; a blank one omits the key.
- [x] Screen test: the pressed state follows the latest vote in the list; changing a vote sends the other action; the buttons are disabled while pending; the status message shows.
- [x] Screen test: there are no vote controls in chain-mapping or the round summary.
- [x] Manual check (verify-diabe-teach-web, `dev:prototype`, no `VITE_API_KEY`): a learner votes on a classmate's real chain, and then changes the vote.

## Comments

**Built (2026-11-28).** API: `sessions-api.ts` types `AdjudicationVerdict` (only the fields the server writes) and `PeerVote` on `SubmittedChainListItem` (`verdict`, `peerVotes`), plus `AdjudicationRequest` (no `ai-evaluate`, no `qualityScore`) and `adjudicateChain(sessionId, n, chainId, request)`. Domain: `web/src/domain/adjudication.ts`: `myLatestVote`, `voteTally` (each voter's latest vote only: latest `votedAt`, a tie goes to the later entry), `isRuled` (`verdict.isLocked`), `isToCheck` (`pending-review` and not locked), `classmatesChains`, `uncheckedCount`, `peerVoteRequest` (trimmed comment or no key). The domain can't import `web/src/api`, so it uses structural `*Like` types. Hook: `useAdjudicateChain(sessionId, n)`. Its `onSuccess` **returns** the list invalidation, so the mutation stays pending until the refetched list is in, and the pressed state and the status message appear together. `isSeatRefused` (403 `FORBIDDEN_ROLE`) clears the seat. View: `views/PeerReviewView.tsx`, which the Session Shell routes to for `adjudication` + participant seats. The instructor still gets `ComingSoonView` (ticket 03).

**Reuse.** `RoundChainCard` moved out of `TeacherMappingView` into `views/ChainCard.tsx` (`ChainCard`) with a `traceLabel` prop (teacher "Trace on board", learner "Show on board") and `children` for what the phase adds. 03 should put the ruling form in `children` and the tally above it. `MyChains` is now exported from `ChainMappingView` with an `emptyText` prop. 04 extends it with the tally, comments and "Teacher: feedback".

**Choices later tickets need.** The vote buttons use `aria-disabled` (not `disabled`) while sending, and `send` ignores clicks while pending, so focus stays on the pressed button (a `disabled` button drops focus in Chrome). The accessible name is an `aria-label` "Approve <name>'s chain" / "Challenge <name>'s chain". A visually-hidden span didn't work because jsdom's name computation trimmed its leading space. Each card has its own mutation (pending is per card) and its own comment `useState`. The comment is kept after a vote. The confirmation is one `role="status"` `p.toast.ok` under the list. A vote refusal shows the server's message in a polite `ErrorBanner` inside the card. 04 replaces it with the refusal sentences, makes it an alert and moves focus. A locked chain shows no vote controls yet. 04 adds "Teacher ruled: …". Fixtures: `peerVote(learner, decision, comment?, votedAt)`, `instructorVerdict(isApproved, feedback)`, `adjudicateReply(chain)`; `submittedChain`'s `verdict`/`peerVotes` are now typed so overrides type-check. Styles: pressed `.btn.good`/`.btn.bad` fill, `.btn[aria-disabled=true]`, `.chain .vote`. Tests: `web/tests/domain/adjudication.test.ts`, `web/tests/features/game-session/peer-review.test.tsx`.

**Manual check.** Run `adj02-vote` (dev:prototype, no `VITE_API_KEY`): a teacher-paced game set up through `vapi`; Bilal joined and submitted a 4-card chain over the API; Asha joined in Chrome; the game was advanced to Round 1 peer review. Asha saw 49 disabled tiles and only Bilal's chain (story, rationales, "—" for the blank link). She typed "  story holds up  " and clicked Approve: `POST …/adjudicate -> 200`, "Vote recorded: approve.", Approve pressed and focused, comment kept. The server held one vote `approve`, "story holds up". She cleared the comment and clicked Challenge: 200, "Vote recorded: challenge.", Challenge pressed. The server then held one vote, `challenge`, with no `comment` key, and status `pending-review`. No console errors. Evidence in `.verification/adj02-vote/peer-vote/`. The verify skill's route table now describes the learner's peer review. No BDD run: nothing on the server changed.

