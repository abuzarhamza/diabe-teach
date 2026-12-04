# 04: Learners see rulings, and refusals are explained

**What to build:**

**Rulings on the learner's screen:**
- **In Review classmates,** a ruled chain (`verdict.isLocked`) shows "Teacher ruled: Approved" or "Not approved" with the teacher's feedback, and no vote controls.
- **"My chains" stays visible in peer review.** Each of the learner's chains shows:
  - "Class votes: 👍 n · ✋ m"
  - the vote comments, with the voter's name
  - "Teacher: feedback" once ruled
- **The status words** gain "· teacher ruling" with a lock for ruled chains, for both roles.

**Refusals,** in the error banner, with focus moved there. The comment or feedback is kept, and the list is refetched:

| Refusal | Sentence |
|---|---|
| 409 `ADJUDICATION_LOCKED_BY_INSTRUCTOR` | "Your teacher has already ruled on this chain." |
| 403 `CANNOT_VOTE_ON_OWN_CHAIN` | "You can't vote on your own chain." |
| 403 `PARTICIPANT_HAS_LEFT` | "You've left this game." |
| 404 `CHAIN_NOT_FOUND` | "That chain is no longer available." |
| 409 `CONCURRENT_UPDATE_CONFLICT` | "Try again." |
| 400 | a plain "couldn't record that" |
| network failure | a plain message |

A 403 `FORBIDDEN_ROLE` shows the existing no-seat screen. The teacher's ruling form uses the same sentences: a ruling refused because another tab ruled first shows the locked sentence.

**Blocked by:** 03 (The teacher rules on chains in peer review)

**Status:** done

**Spec:** `../spec.md`

- [x] Domain test: each refusal sentence.
- [x] Screen test: a ruled classmate chain shows the ruling and feedback and has no vote buttons; My chains shows the tally, comments and the teacher's feedback.
- [x] Screen test: each refusal shows its sentence, focus is on the banner, and the comment is kept; the teacher's ruling refused with 409 shows the locked sentence and keeps the feedback.
- [x] Manual check (three browser contexts: two learners and the teacher): both learners submit; each votes on the other's chain and then changes the vote; the teacher sees the tally and rules; the learner sees "Teacher: feedback" on their chain; the "still to check" note drops to 0.

## Comments

**Built (2026-11-28).** Domain: `adjudicationRefusalSentence(error)` and `ADJUDICATION_BAD_REQUEST_SENTENCE` ("We couldn't record that. Try again.") in `web/src/domain/adjudication.ts`; the network sentence reuses `CHAIN_NETWORK_ERROR_SENTENCE`; any other code gives the server's message. Status words: `ChainStatus` in `views/ChainCard.tsx` (the status word in its own span, then " · teacher ruling " and a `role="img"` "Locked" 🔒 when `verdict.isLocked`), used by `ChainCard` and `MyChains`, so both roles get it. Learner: `PeerReviewView`'s `VoteControls` became `ClassmateCard` (owns the mutation and the comment, renders "Teacher ruled: Approved|Not approved — feedback" or the vote controls). `MyChains` takes `reviewed` (peer review only): "Class votes: 👍 n · ✋ m", a `ul` "Comments on your chain" ("<voter>: comment", latest vote per voter, blank comments skipped), "Teacher: feedback" once ruled.

**Choices.** Refusals show in **one panel-level** `ErrorBanner alert` (Review classmates; Chains to review), not inside the card: a locked or deleted chain's controls (or card) vanish after the refetch and would take a card-level banner with them. The card owns the mutation so a locked refusal still reports after the refetch locks it. `useAdjudicateChain`'s `onError` now refetches the round list (fire-and-forget, so the per-call `onError` still runs while the card is mounted); a 403 `FORBIDDEN_ROLE` only clears the seat. Sending clears the last refusal; a refusal clears the success toast. **Teacher focus changed:** a refused ruling now focuses the panel banner (ticket 03 refocused the feedback); the feedback is kept, and the ticket-03 test was updated. A ruling refused as locked shows "Your teacher has already ruled on this chain." even to the teacher, as the table says. A ruled teacher card now has two locks (status + summary).

**Manual check.** Run `adj04-rulings` (dev:prototype, no `VITE_API_KEY`), three Chrome tabs: the teacher (vapi sign-up, UI sign-in, `/setup` Start game, advanced with the bar), Asha and Bilal (joined by room code in the UI). Both built and submitted 4-card chains in the browser. In peer review Asha challenged Bilal ("amylin link is weak") then approved; Bilal approved Asha ("clear story") then challenged with "link 3 needs a reason": four `POST …/adjudicate -> 200`. The teacher saw "Peer votes: 👍 0 · ✋ 1 | Bilal: ✋ Challenge — link 3 needs a reason" and "👍 1 · ✋ 0 | Asha: 👍 Approve — amylin link is weak", "2 chains still to check". Approve Asha → "1 chain still to check"; Reject Bilal → the note gone (0). Asha's My chains: "APPROVED · TEACHER RULING 🔒 | Class votes: 👍 0 · ✋ 1 | Bilal: link 3 needs a reason | Teacher: Good chain; give link 3 a reason."; her classmate card: "Teacher ruled: Not approved — Amylin to pregnancy does not follow." with no vote controls; Bilal's mirror view matched. No console errors. Refusals were not driven in Chrome (the UI hides the controls that would provoke them); they are covered by screen tests. Evidence in `.verification/adj04-rulings/rulings/`. No BDD run: nothing on the server changed.
