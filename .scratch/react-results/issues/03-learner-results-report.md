# 03: The learner's Results report

**What to build:** At `completed`, a learner seat sees its Results in place of "coming soon".

**What the learner sees:**
- **The two tests.**
  - Pretest and Posttest side by side. Each shows correct %, wrong guesses, "I don't know" answers and the Uncertainty Calibration ratio, with one sentence explaining the ratio.
  - Knowledge gain and guessing reduction in signed whole points, next to the class averages from `cohortSummary`.
  - A plain sentence for each missing-test state: no Pretest, Pretest only (no change to show yet), or a pack with no assessment (`totalQuestions === 0`, test section hidden).
- **Topics crossed.** The Chain Diversity Index appears as "your approved chains crossed N of M topics", with M from the pinned pack's domains, next to the class mean. When the index is 0, a sentence says only approved chains count.
- **"Keywords you never used."** The neglected keywords, grouped by Semantic Domain, with display labels from the pinned Pack Version (`usePinnedPack`, ticket 01). An id the pack doesn't know is shown as the id. When there are none, a positive message shows.
- **What it never shows:** no heatmap and no other learner's data. A learner who left still sees their own report.

**Code:**
- **Sessions API:** `getSessionAnalytics(sessionId)` with the seat's Capability Token, typed from the contract. `participantReport` is present for the participant role.
- **Hook:** `useSessionAnalytics` polls every 5 s while Results shows.
- **Pure results module:**
  - rounding and signed deltas
  - the missing-test sentences
  - topics crossed
  - grouping by domain
  - heatmap intensity (for 04)
- **Fixtures:** analytics fixtures for every report shape go in the shared session fixtures.
- **Other states:** loading shows "Working out your results…". A failed fetch shows the banner and retries on the poll. A 403 `FORBIDDEN_ROLE` shows the no-seat screen.
- **Words:** they follow the glossary and avoid its _Avoid_ terms ("test score", "guessing rate").

**Blocked by:** 01 (Read the exact Pack Version a game was played with)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Domain test: rounding and signed deltas; each missing-test sentence; topics crossed; grouping by domain, including an unknown id; heatmap intensity with 0 learners and with full neglect.
- [ ] Screen test: both tests with deltas and class averages; no Pretest; Pretest only; a pack with no assessment.
- [ ] Screen test: topics crossed and the no-approved-chain sentence; neglected keywords grouped with pinned labels; the recorded pack request is `…/versions/{packVersion}`; the "used every keyword" message.
- [ ] Screen test: no heatmap or other learner's data is shown; the analytics request carries the participant's token and is polled.
- [ ] Manual check (verify-diabe-teach-web, `dev:prototype`, no `VITE_API_KEY`). Two learners submit a Pretest through the API in `pretest`. They play Round 1 and the teacher approves one chain. They submit a Posttest through the API in `posttest`, and the game advances to `completed`. Each learner sees their deltas, topics crossed and named neglected keywords.
