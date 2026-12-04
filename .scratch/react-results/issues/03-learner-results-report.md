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

**Status:** done

**Spec:** `../spec.md`

- [x] Domain test: rounding and signed deltas; each missing-test sentence; topics crossed; grouping by domain, including an unknown id; heatmap intensity with 0 learners and with full neglect.
- [x] Screen test: both tests with deltas and class averages; no Pretest; Pretest only; a pack with no assessment.
- [x] Screen test: topics crossed and the no-approved-chain sentence; neglected keywords grouped with pinned labels; the recorded pack request is `…/versions/{packVersion}`; the "used every keyword" message.
- [x] Screen test: no heatmap or other learner's data is shown; the analytics request carries the participant's token and is polled.
- [x] Manual check (verify-diabe-teach-web, `dev:prototype`, no `VITE_API_KEY`). Two learners submit a Pretest through the API in `pretest`. They play Round 1 and the teacher approves one chain. They submit a Posttest through the API in `posttest`, and the game advances to `completed`. Each learner sees their deltas, topics crossed and named neglected keywords.

## Comments

**Built (2026-11-28).**
- **Domain** `web/src/domain/results-report.ts`: `wholePercent`, `signedPoints` ("+20 points", "−5 points" with a true minus, "+1 point", never "-0"), `classAveragePercent` ("Class average 56%" / "No class average yet"), `calibrationRatio` (two decimals), `calibrationSentence`, `testState(report, packQuestionCount)` → `no-assessment | no-pretest | pretest-only | both` and `testStateSentence`, `topicsCrossed` / `topicsSentence` / `classTopicsSentence` (a share of the topics when the pack can't be read), `neglectedByDomain` (pack domain order, report order inside, unknown ids last under "Other keywords"), `heatmapIntensity(neglectCount, participantCount)` (clamped, 0 with no learner) and `heatmapShade` (0 = none, 1..4 by quarters; `HEATMAP_SHADE_STEPS = 4`).
- **API** `getSessionAnalytics(sessionId)` in `api/sessions-api.ts` with the contract types; `SessionAnalyticsResponse` is a union on `role` (participant always carries `participantReport`, instructor never).
- **Hook** `useSessionAnalytics(sessionId)` in `session-hooks.ts`: key `["sessions", id, "analytics", token]`, `RESULTS_POLL_MS = 5000`. A 403 `FORBIDDEN_ROLE` clears the seat inside the `queryFn` (no effect), so the Shell shows the no-seat screen.
- **View** `views/LearnerResultsView.tsx`, routed from `SessionShellPage` for `results` + participant. It waits for the analytics **and** the pinned pack ("Working out your results…"); a failed pack read shows a banner and falls back to ids. A failed analytics read shows "Your results couldn't be read just now. Trying again in a few seconds." and the next poll clears it. A learner who left gets a note that their numbers are not in the class averages. The empty keyword list says "No board was dealt…" when `roundNeglectHeatmaps` is `[]`, else "You used every keyword… Well done!". Figures are `dl.figures` inside `section.stage` regions named "Pretest", "Posttest", "The change".
- **Fixtures** in `tests/support/session-fixtures.ts`: `stageSummary`, `learnerReport` (deltas derived like the server), `roundHeatmap(roundNumber, labels, counts)`, `cohortSummary`, `learnerAnalyticsReply`, `instructorAnalyticsReply`, and `learnerResultsReplies(learner)` (analytics + pinned pack) for any learner test that reaches `completed`.

**For ticket 04.** The teacher at `completed` still gets `ComingSoonView` (the `results` case in `SessionShellPage`). Reuse `useSessionAnalytics`, `heatmapIntensity`/`heatmapShade`, `classAveragePercent`, `classTopicsSentence`, `roundHeatmap` and `instructorAnalyticsReply`. Two existing tests (`instructor-advance`, `learner-leave`) now wait for the learner report at `completed`; an instructor test at `completed` will need analytics replies once 04 lands.

**Manual check** (verify-diabe-teach-web, `dev:prototype`, no `VITE_API_KEY`, run `res03-learner-results`): Asha and Bilal joined in two Chrome tabs; each Pretest and Posttest was sent through the API from the learner's own tab (seat token read in-page, never returned); both built a Round 1 chain in the UI; the teacher approved Asha's through `vapi`. At `completed` Asha saw −10 / +20 points, "crossed 3 of 7 topics", class averages, domain-grouped named keywords; Bilal saw +70 / +70 points and "0 of 7 topics" with the approved-only sentence. No table, no classmate name; pack read was `/versions/1.0.0`; analytics polled every ~5 s. New recipe `features/results-learner-report.md`.

**Not met / notes.** The domain module was written just before its test in one step (not a strict red first). Results' header still shows the phase pill only; no standings (ticket 10).
