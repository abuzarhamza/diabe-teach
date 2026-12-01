# 06: Pretest / Posttest Assessment View

**Status:** wontfix (2026-11-30: the user decided the web app needs no Pre-test / Post-test screens and dropped this ticket; no spec was written)
**Blocked by:** 05

**What to build:** `sessionsApi.submitAssessment`; `views/AssessmentView.tsx` for `pretest` and `posttest` — pack MCQs plus explicit "I don't know" (Uncertainty Calibration) option; submit once; show score + calibration summary. Instructor sees submission progress only.

## Acceptance criteria
- [ ] Tested as the rendered Session Shell in `pretest` / `posttest` over the fake fetch (`web/tests/features/game-session/assessment-view.test.tsx`).
- [ ] Cannot submit until every question answered (pure rule in `domain/`, unit-tested in `web/tests/domain/`).
- [ ] Duplicate submit shows server error code.
