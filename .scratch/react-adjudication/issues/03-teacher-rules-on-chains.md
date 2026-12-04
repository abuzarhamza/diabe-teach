# 03: The teacher rules on chains in peer review

**What to build:** In peer-adjudication, the instructor's view (built on the follow-the-round view: read-only board, roster, chain cards with Trace) gains:
- **"Chains to review."** It has a **To check / All** filter, defaulting to To check (`pending-review` and not locked), and empty texts: "Nothing waiting for review." and "No chains submitted yet this round." A note says "Learners vote during peer review. Your ruling is final and locks the chain."
- **Votes on each card.** "Peer votes: 👍 n · ✋ m", counting each voter's latest vote, and each vote's voter name, decision and comment.
- **The ruling form, on each unlocked card.**
  - A required "Feedback for the learner" textarea, then Approve and Reject.
  - The buttons stay disabled while the trimmed feedback is blank, with a hint linked through `aria-describedby`.
  - They send `instructor-approve` or `instructor-reject` with `{ feedback }` (trimmed), using the instructor's Capability Token. `qualityScore` is never sent.
  - The form is disabled while the request is in flight.
- **After a ruling.** The list is refetched, and the card shows "Your ruling: Approved — feedback" with a lock and no form. A polite status says "Chain approved and locked." or "Chain rejected and locked." Focus moves to the ruling summary. Under To check, the chain disappears.
- **The control bar.** "N chains still to check" appears beside Next phase while N > 0, in a polite live region. It does not block Next.
- **Phases.** There is no ruling form in chain-mapping or the round summary.

**Blocked by:** 02 (Learners review classmates' chains and vote)

**Status:** done

**Spec:** `../spec.md`

- [x] Screen test: the filter defaults to To check and switches to All; the empty texts show.
- [x] Screen test: the tally and the votes are listed with voter names and comments.
- [x] Screen test: Approve and Reject stay disabled with blank or whitespace feedback; each sends the exact body with the instructor's token and no `qualityScore`.
- [x] Screen test: after the refetch, the card shows the ruling and lock and leaves To check; focus is on the summary.
- [x] Screen test: the "still to check" note counts the To check chains and Next phase stays enabled; there is no ruling form in chain-mapping.
- [x] Manual check: the teacher approves a learner's real chain with feedback.

## Comments

**Built (2026-11-28).** Domain: `rulingRequest(decision, feedback)` (trimmed feedback, no `qualityScore`) and `latestVotes` is now exported from `web/src/domain/adjudication.ts`. View: `views/TeacherReviewPanel.tsx` ("Chains to review": To check / All filter as a `group` "Filter chains" of `aria-pressed` buttons, the note, empty texts, a `ReviewCard` per chain with `PeerVotes` (tally + `ul` "Peer votes on <name>'s chain", one entry per voter's latest vote) and either the ruling summary or the form). `TeacherMappingView`'s `RoundFollower` swaps its "Chains this round" panel for it when `screen.view === "adjudication"`, so the board, roster and Trace are shared, not forked; `SessionShellPage` now routes the instructor's `adjudication` view to `TeacherMappingView` (no more ComingSoon there). `InstructorControls` renders `UncheckedNote` ("N chain(s) still to check", `aria-live=polite`, empty at 0) beside Next phase in peer adjudication; it reads the same `useRoundChains` query (same key, so no extra poll) and never disables Next.

**Choices later tickets need.** Approve/Reject carry `aria-label` "Approve <name>'s chain" / "Reject <name>'s chain" (visible text "Approve"/"Reject"). Blank feedback uses real `disabled`, and while sending the textarea and both buttons are `disabled` too. Focus: the click sets a "focus summary" ref and the summary `p.ruling` (tabIndex -1) takes focus from a stable ref callback when it mounts; on a refusal the feedback is kept and an inline (per-render) ref callback refocuses the textarea once it is enabled again. **A just-ruled chain stays visible under To check** (the panel keeps its id, set when the ruling is sent, so the card does not unmount during the refetch) until the teacher changes the filter; this reconciles "focus moves to the ruling summary" with "under To check, the chain disappears". The confirmation is one `role="status"` `p.toast.ok` under the list. A ruling refusal shows the server's message in the card's polite `ErrorBanner`; ticket 04 should swap in the refusal sentences (locked → "Your teacher has already ruled on this chain.") and the "· teacher ruling 🔒" status suffix. Styles: `.chain .votes`, `.chain .rule`, `.chain .ruling`, and a pressed style for `[role=group]>.btn[aria-pressed=true]`. Tests: `web/tests/features/game-session/teacher-ruling.test.tsx` (13), `rulingRequest` in `web/tests/domain/adjudication.test.ts`.

**Manual check.** Run `adj03-rule` (dev:prototype, no `VITE_API_KEY`): the teacher signed in through the UI, started a game on `/setup` and advanced with the control bar; Bilal and Chen joined through `vapi`, Bilal submitted a 4-card chain, the teacher started Round 1 peer review, and Chen challenged it ("link 2 has no reason"). The teacher saw To check pressed, the note, "Peer votes: 👍 0 · ✋ 1", "Chen: ✋ Challenge — link 2 has no reason", both buttons disabled with the hint, and "1 chain still to check" with "Show Round 1 results →" enabled. They typed "  Clear story; give link 2 a reason next time.  " and clicked Approve: `POST …/adjudicate -> 200`, "Chain approved and locked.", "🔒 Your ruling: Approved — Clear story; give link 2 a reason next time." focused, no form, the bar note gone. All → To check showed "Nothing waiting for review.". Bilal's list from the server: `approved`, verdict `{ isApproved: true, isLocked: true, decidedBy: "instructor", feedback: "Clear story; give link 2 a reason next time." }`, no `qualityScore`. No console errors. Evidence in `.verification/adj03-rule/ruling/`. The verify skill's route table now describes the teacher's review. No BDD run: nothing on the server changed.
