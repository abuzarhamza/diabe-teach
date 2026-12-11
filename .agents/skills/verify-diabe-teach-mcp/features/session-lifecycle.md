# Game Session lifecycle

A teacher starts a Classroom Game (requiring an Account Token), a learner starts an anonymous Solo Practice session (refusing external joins), a class learner joins by room code, the instructor advances phases with a reproducible seed and extends timers, the learner leaves, and the instructor ends the session — with strict role and cross-session isolation throughout.

## Sub-features

- `mcp-session-create-and-solo` requires an Account Token for `classroom`/`study-rct`, allows anonymous `solo`, and refuses `join_game_session` on solo room codes (`SOLO_SESSION_NOT_JOINABLE`).
- `mcp-session-join-and-state` joins a classroom session anonymously and reads live state + roster.
- `mcp-session-phase-and-extend` transitions phases (including reproducible `seed`) and extends active timers (1–600 s; refuses out-of-range and untimed phases).
- `mcp-session-leave-end-and-isolation` enforces instructor/participant roles and refuses foreign-session Capability Tokens (`FORBIDDEN_ROLE`).

## How to get to it (user POV)

- MCP tools: `create_game_session`, `join_game_session`, `get_game_session_state`, `transition_session_phase`, `extend_session_phase`, `leave_game_session`, and `end_game_session`.

## Driving it with vmcp

Preconditions:

- Baseline from [README](./README.md) and `vmcp doctor` printed `DOCTOR HEALTHY`.
- Teacher `accountToken` saved in `vars.json`.

- **Refuse anonymous classroom start.** Run `vmcp call session-lifecycle anon-classroom create_game_session --json '{"packId":"diabe-teach","mode":"classroom","adjudicationMode":"hybrid"}' --expect-code UNAUTHORIZED_TOKEN`.
- **Start anonymous Solo Practice and refuse join.** Run `vmcp call session-lifecycle solo-create create_game_session --json '{"packId":"diabe-teach","mode":"solo","adjudicationMode":"peer-instructor"}' --save soloSessionId=sessionId --save soloRoomCode=roomCode --save soloInstructorToken=instructorToken`, then `vmcp call session-lifecycle solo-join-refused join_game_session --json '{"roomCode":"{{soloRoomCode}}","displayName":"Intruder"}' --expect-code SOLO_SESSION_NOT_JOINABLE`.
- **Start Classroom Game and join learner.** Run `vmcp call session-lifecycle classroom-create create_game_session --json '{"packId":"diabe-teach","mode":"classroom","adjudicationMode":"hybrid","accountToken":"{{accountToken}}"}' --save sessionId=sessionId --save roomCode=roomCode --save instructorToken=instructorToken`, then `vmcp call session-lifecycle learner-join join_game_session --json '{"roomCode":"{{roomCode}}","displayName":"Asha"}' --expect-field sessionId={{sessionId}} --save participantToken=participantToken`.
- **Enforce cross-session isolation.** Run `vmcp call session-lifecycle cross-session-state get_game_session_state --json '{"sessionId":"{{sessionId}}","capabilityToken":"{{soloInstructorToken}}"}' --expect-code FORBIDDEN_ROLE`.
- **Extend timed phase and refuse out-of-range seconds.** Run `vmcp call session-lifecycle extend-ok extend_session_phase --json '{"sessionId":"{{sessionId}}","seconds":60,"capabilityToken":"{{instructorToken}}"}' --expect-field state.currentPhase=pretest` and `vmcp call session-lifecycle extend-bad extend_session_phase --json '{"sessionId":"{{sessionId}}","seconds":999,"capabilityToken":"{{instructorToken}}"}' --expect-code INVALID_REQUEST_BODY`.
- **Advance into Round 1 with reproducible seed, leave, and end.** Advance twice (`trial-orientation`, then `round-1:chain-mapping` with `"seed":"verify-seed-1"`), call `leave_game_session` with `participantToken`, and call `end_game_session` with `instructorToken` expecting `state.currentPhase=completed`.
- **Proof.** `.verification/<run-id>/session-lifecycle/` holds `PASS` evidence for every lifecycle and isolation step.

## Gotchas

- `transition_session_phase` with `action: "jump"` requires `targetPhase` and only jumps to the next valid phase; use `end_game_session` to jump straight to `completed`.
- A participant who has called `leave_game_session` cannot submit chains, peer votes, assessments, or surveys afterwards.
