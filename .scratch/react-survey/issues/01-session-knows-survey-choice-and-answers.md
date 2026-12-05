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

**Status:** done

**Spec:** `../spec.md`

- [x] Test: `includeSurvey` defaults to true, is stored, and appears in the state; sent `false`, the state shows `false`.
- [x] Test: `surveySubmitted` is false before a learner submits and true after, per learner; another learner stays false.
- [x] Test: a refused survey's `PHASE_CLOSED_FOR_SUBMISSIONS` message names the survey, not chains.
- [x] BDD: one step in the session journey asserts the two fields; that feature alone passes on `dev:local`.
- [x] The contract, generated-schema, Bruno-drift and existing survey tests stay green.

## Comments

**Built (2026-12-05).**
- `includeSurvey`: optional on `CreateSessionRequest` (default `true`), stored on `GameSession` (prop, snapshot, getter), persisted in Mongo (`includeSurvey`, schema default `true`; the repository maps a missing field to `true`, so older sessions read as `true`). `PublicSessionState.includeSurvey` is required.
- `SessionParticipantView.surveySubmitted` (required): the projector sets it from `session.getSurveyResponse(participantId) !== undefined`. No ratings or comments are exposed.
- Survey refusal: `PhaseClosedForSubmissionsError` takes a new reason `{ submission: "perception-survey" }`; message "The perception survey is not open during phase '<phase>'.", `details` stays `{ currentPhase }`, code unchanged. Chains and assessments keep their old message (the assessment one still says "Chain submissions…"; out of scope).
- Contract: `submitPerceptionSurvey` gained a `description` (participant only, subset/unknown ids/`recordedItemCount`, empty `responses`, `phaseEndsAt` doesn't close it, one submission then 409, `surveySubmitted` turns true). Request schemas regenerated (+5 lines). Bruno: create-session sends `includeSurvey` and asserts it; get-session-state docs list both fields, and its tests now read `res.body.state.*` (they read `res.body.sessionId`, which the `{ state }` wrapper never had); submit-survey docs list the rules and the correct 201 shape (`participantId`, not `sessionId`). `api-docs.html` regenerated. No route or operation count changed.
- BDD: new scenario "The session state says the survey is included and who has answered" in `survey-journey.feature` (Alice and Bob join, Alice submits, the instructor's state shows `includeSurvey: true`, Alice true, Bob false). The feature alone passed on `dev:local` (7 scenarios).

**For later tickets.** The web `PublicSessionState` / participant types do not have the two fields yet: add them (and to the session fixtures) in 02-04. Setup should send `includeSurvey` in the create body. Not fixed: the Bruno submit-survey pre-request reads `stateRes.data.phase` (the body is `{ state: { currentPhase } }`), so it always advances 11 times.

**Red → green cycles.**
1. `includes the survey by default, stores it, and shows it in the state` → red (`undefined`); green with `includeSurvey: true` in the projector.
2. `leaves the survey out when includeSurvey is sent false, and the state shows false` → red (`true`); green by storing `includeSurvey` on the session (command → `GameSession` → projector).
3. Repository contract `keeps every field of a fully populated session` with `includeSurvey: false` → red on Mongo only; green with the Mongo schema field and mapping. The legacy-load assertion (`includeSurvey` true) passed at once; proved by temporarily mapping a missing field to `false` (Mongo test failed), then restored.
4. `shows in the state which learner has submitted: nobody before, then only that learner` → red (`undefined`); green with `surveySubmitted` in the projector.
5. `names the survey, not chains, in the refusal message` → red ("Chain submissions are not allowed…"); green with the `perception-survey` reason.
Two existing get-session tests that pin the exact participant shape were updated to include `surveySubmitted: false`.
