# diabe-teach MCP verification map

This directory is the maintained feature map for verifying all 25 MCP tools of `diabe-teach` across both live transports: remote stateless Streamable HTTP (`POST http://localhost:8888/mcp`) and local `stdio` (`npm run mcp:stdio`). Define `vmcp` at the start of each shell call:

```bash
vmcp() { node --import tsx .agents/skills/verify-diabe-teach-mcp/scripts/vmcp.ts "$@"; }
```

## Baseline preconditions

- `.agents/skills/verify-diabe-teach-mcp/scripts/launch.sh` printed `DEV READY http://localhost:8888` (in-memory MongoDB seeded with `diabe-teach` System Pack, `x-api-key` enforced).
- `vmcp doctor` printed `DOCTOR HEALTHY` (confirming 25 tools on both HTTP and `stdio`, `GET /mcp` → `405`, and no-key `POST /mcp` → `401`).
- No other agent is running Vitest, BDD, or Bruno on port `8888`.

## Feature entry contract

Every feature file starts with an H1 title and one summary paragraph, then has exactly four H2 sections in this order:

1. `Sub-features`
2. `How to get to it (user POV)`
3. `Driving it with vmcp`
4. `Gotchas`

## Features

- [Transport, health and Instructor Accounts](./transport-and-accounts.md) (`transport-and-accounts`) covers `POST /mcp` guards (`405` on `GET`, `401` without `x-api-key`), `check_api_health`, `sign_up_instructor`, `sign_in_instructor`, `get_current_instructor_account`, cross-kind token refusal, lockout, and `stdio` parity.
- [Shared Curriculum Pack library](./curriculum-packs.md) (`curriculum-packs`) covers `list_curriculum_packs`, `validate_curriculum_pack`, `register_curriculum_pack`, `get_curriculum_pack`, `get_curriculum_pack_version`, role-aware answer-key redaction, `archive_curriculum_pack`, `unarchive_curriculum_pack`, and System Pack protection.
- [Game Session lifecycle](./session-lifecycle.md) (`session-lifecycle`) covers `create_game_session` (Classroom Game, Study RCT, anonymous Solo Practice), `join_game_session` (including `SOLO_SESSION_NOT_JOINABLE`), `get_game_session_state`, `transition_session_phase` (with reproducible seed), `extend_session_phase`, `leave_game_session`, `end_game_session`, and cross-session isolation.
- [Concept Chains and adjudication](./concept-chains.md) (`concept-chains`) covers `submit_concept_chain`, `list_round_chains` visibility, `adjudicate_concept_chain` (peer votes, self-vote refusal, AI evaluation, locking Instructor Final Rulings), and `get_round_standings`.
- [Assessments, perception survey and analytics](./assessments-survey-analytics.md) (`assessments-survey-analytics`) covers `submit_assessment_attempt` (pretest and posttest with Uncertainty Calibration), `submit_perception_survey`, and `get_session_analytics` scoped by role.
