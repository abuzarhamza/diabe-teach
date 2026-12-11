# 06: Assessment Attempt, perception survey & session analytics MCP tools (3 tools)

**What to build:** Learners can complete pretest and posttest **Assessment Attempts** (including explicit *"I don't know"* **Uncertainty Calibration** choices) and submit their end-of-game perception survey through MCP, while both learners and instructors can retrieve end-of-game session analytics (personal reports, cohort means, **Chain Diversity Index**, and **Board Neglect Heatmap**).

**Blocked by:** 04 (Game Session lifecycle MCP tools)

**Status:** done

**Spec:** `../spec.md`

- [x] All 3 tools are registered with root-object Zod schemas, Ajv parity validation, `structuredContent` + JSON text responses, and accurate `ToolAnnotations` (`readOnlyHint: true` on `get_session_analytics`): `submit_assessment_attempt`, `submit_perception_survey`, and `get_session_analytics`.
- [x] `submit_assessment_attempt` requires a `participant` **Capability Token** bound to the session, supports `pretest` and `posttest` stages accepting option indices or `"I_DONT_KNOW"`, enforces one-shot submission per stage, and returns the pretest summary or posttest report + answer-key review.
- [x] `submit_perception_survey` requires a `participant` **Capability Token** bound to the session, validates 5-point Likert ratings and optional word-counted comments with uniform `{ code, message, details? }` `isError: true` errors on bad payloads, and enforces one-shot submission.
- [x] `get_session_analytics` accepts either an `instructor` or `participant` **Capability Token** bound to the session, returning the cohort summary (including mean **Chain Diversity Index** and **Board Neglect Heatmap**) to instructors and both `participantReport` and `cohortSummary` to participants.
- [x] End-to-end `InMemoryTransport` tests verify happy paths, duplicate-submission refusals, malformed payload `isError: true` responses, role/cross-session refusals, and zero PII/comment leakage in logs.
- [x] Typecheck, lint, boundary lint (0 new violations), and Vitest pass.

## Comments

**Built (2026-12-11):** Added `src/adapters/inbound/mcp/tools/assessment-analytics.tools.ts` registering `submit_assessment_attempt`, `submit_perception_survey`, and `get_session_analytics`, wired into `create-mcp-server.ts` (bringing the registered total to all 25 implemented endpoints). Verified red → green with `tests/adapters/mcp-server-assessments-analytics.test.ts`, `typecheck`, and `eslint`.
