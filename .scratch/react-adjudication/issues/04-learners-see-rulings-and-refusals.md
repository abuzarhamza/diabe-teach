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

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Domain test: each refusal sentence.
- [ ] Screen test: a ruled classmate chain shows the ruling and feedback and has no vote buttons; My chains shows the tally, comments and the teacher's feedback.
- [ ] Screen test: each refusal shows its sentence, focus is on the banner, and the comment is kept; the teacher's ruling refused with 409 shows the locked sentence and keeps the feedback.
- [ ] Manual check (three browser contexts: two learners and the teacher): both learners submit; each votes on the other's chain and then changes the vote; the teacher sees the tally and rules; the learner sees "Teacher: feedback" on their chain; the "still to check" note drops to 0.
