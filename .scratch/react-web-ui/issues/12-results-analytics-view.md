# 12: Results — learner report and cohort analytics

**Status:** ready-for-agent
**Blocked by:** 06, 09
**Detailed spec:** `.scratch/react-results/spec.md` (2026-11-28; supersedes the "What to build" and acceptance criteria below: a pinned-version pack read and per-round heatmaps added to the API; learners see their report plus class averages, the heatmap is the teacher's; no standings; buildable before 06 with API-submitted assessments).

**What to build:** `sessionsApi.getSessionAnalytics`; `views/ResultsView.tsx` — learner `participantReport` (knowledge-gain delta, guessing-reduction delta, Chain Diversity Index, neglected cards); instructor `cohortSummary` incl. Board Neglect Heatmap grid.

## Acceptance criteria
- [ ] Heatmap intensity computed by a pure `domain/` function with a unit test in `web/tests/domain/`.
- [ ] `web/tests/features/game-session/results-view.test.tsx` (rendered over the fake fetch): learner sees their report, instructor sees the cohort summary.
