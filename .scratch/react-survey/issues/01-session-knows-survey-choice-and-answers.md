# 01: The session knows whether there's a survey and who has answered

**What to build:** A small server change, plus the contract, in one commit.
- **`includeSurvey` on create.** `CreateSessionRequest` gains an optional `includeSurvey: boolean`, defaulting to `true`. It is stored on the `GameSession` and persisted. Sessions stored before this change read as `true`.
- **`includeSurvey` in the state.** `PublicSessionState` gains a required `includeSurvey: boolean`.
- **`surveySubmitted` per learner.** `SessionParticipantView` gains a required `surveySubmitted: boolean`, true once that learner's perception survey is recorded. The projector fills both fields. No ratings or comments become readable.
- **The contract describes the survey route as it really behaves.** The `submitPerceptionSurvey` description states:
  - only a participant may call it
  - any subset of known item ids is recorded; unknown ids are dropped, and `recordedItemCount` counts the kept ones
  - an empty `responses` is accepted
  - `phaseEndsAt` doesn't close the survey; only leaving the phase does
  - a second submission gets 409 `SURVEY_ALREADY_SUBMITTED`
- **The error message.** The `PHASE_CLOSED_FOR_SUBMISSIONS` message no longer says "Chain submissions…" when the survey refuses. The code stays the same.
- **Generated files and docs.** Regenerate the request-schema module. Update the Bruno collection and api-docs for the new fields (react-results 01's checklist).

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Test: `includeSurvey` defaults to true, is stored, and appears in the state; sent `false`, the state shows `false`.
- [ ] Test: `surveySubmitted` is false before a learner submits and true after, per learner; another learner stays false.
- [ ] Test: a refused survey's `PHASE_CLOSED_FOR_SUBMISSIONS` message names the survey, not chains.
- [ ] BDD: one step in the session journey asserts the two fields; that feature alone passes on `dev:local`.
- [ ] The contract, generated-schema, Bruno-drift and existing survey tests stay green.
