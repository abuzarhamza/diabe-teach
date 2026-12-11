# Assessments, perception survey and analytics

A participant completes pretest and posttest Assessment Attempts (supporting explicit `"I_DONT_KNOW"` Uncertainty Calibration choices) and submits a one-shot 5-point Likert perception survey; instructors and participants then inspect role-scoped session analytics (personal report, cohort means, Chain Diversity Index, and Board Neglect Heatmap).

## Sub-features

- `mcp-assessment-pretest-posttest` submits pretest (one-shot receipt) and posttest (one-shot report + answer-key review) and refuses duplicates (`ASSESSMENT_ALREADY_SUBMITTED`) or incomplete answers (`ASSESSMENT_INCOMPLETE`).
- `mcp-perception-survey` submits 5-point Likert ratings + optional comments once during `feedback-survey` and refuses duplicates (`SURVEY_ALREADY_SUBMITTED`) or instructor callers (`FORBIDDEN_ROLE`).
- `mcp-session-analytics` returns cohort summary only to instructors and `participantReport` + `cohortSummary` to participants.

## How to get to it (user POV)

- MCP tools: `submit_assessment_attempt`, `submit_perception_survey`, and `get_session_analytics`.

## Driving it with vmcp

Preconditions:

- Baseline from [README](./README.md) and a classroom Game Session in `pretest` with `instructorToken` and `participantToken` saved in `vars.json`.

- **Refuse incomplete pretest.** Run `vmcp call assessments-survey-analytics pretest-incomplete submit_assessment_attempt --json '{"sessionId":"{{sessionId}}","stage":"pretest","answers":{},"capabilityToken":"{{participantToken}}"}' --expect-code ASSESSMENT_INCOMPLETE`.
- **Submit full pretest and refuse duplicate.** Submit all question IDs from `get_curriculum_pack` mapped to `"I_DONT_KNOW"` (`--expect-field stage=pretest`), then repeat expecting `--expect-code ASSESSMENT_ALREADY_SUBMITTED`.
- **Advance to `posttest` and submit posttest.** Advance through `trial-orientation`, Rounds 1 and 2 into `posttest`, submit all question IDs with option indices `0`–`3`, expecting `stage=posttest` and a populated `answerKeyReview`.
- **Advance to `feedback-survey`, refuse instructor survey, submit participant survey once.** Calling `submit_perception_survey` with `instructorToken` returns `FORBIDDEN_ROLE`; calling with `participantToken` succeeds and a repeat returns `SURVEY_ALREADY_SUBMITTED`.
- **Verify role-scoped analytics.** Run `vmcp call assessments-survey-analytics analytics-instructor get_session_analytics --json '{"sessionId":"{{sessionId}}","capabilityToken":"{{instructorToken}}"}' --expect-field role=instructor` and `analytics-learner` with `participantToken` expecting `--expect-field role=participant`.
- **Proof.** `.verification/<run-id>/assessments-survey-analytics/` holds `PASS` evidence for assessments, survey, and analytics across both roles, and `dev-local.log` contains zero survey comment text.

## Gotchas

- Submitting a posttest requires a recorded pretest for the same participant (`PHASE_CLOSED_FOR_SUBMISSIONS` otherwise).
- `submit_perception_survey` comments are limited to 1000 words (`SURVEY_COMMENTS_TOO_LONG`).
