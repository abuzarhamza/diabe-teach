# 04: Game Session lifecycle MCP tools (7 tools — classroom, study & solo)

**What to build:** An AI agent or MCP user can run the complete **Game Session** lifecycle across Classroom Game, Study RCT, and anonymous Solo Practice modes: start sessions, join by room code, inspect live session state and dealt boards, advance or jump phases (including reproducible Study RCT seeds), extend active phase timers, leave as a participant, and end sessions early as an instructor — with strict role and cross-session isolation.

**Blocked by:** 01 (Enforce session-binding inside all 12 session-scoped use cases), 02 (Tracer bullet — MCP server, health & Instructor Account tools over stdio)

**Status:** done

**Spec:** `../spec.md`

- [x] Shared MCP auth verification supports **Capability Tokens** (`BearerAuth`), resolving optional per-tool `capabilityToken` falling back to transport `Authorization` header or `stdio` env default, verifying fail-closed (never accepting an **Account Token**), and enforcing role and `sessionId` binding.
- [x] All 7 **Game Session** lifecycle tools are registered with root-object Zod schemas, Ajv parity validation, `structuredContent` + JSON text responses, and accurate `ToolAnnotations` (`readOnlyHint: true` on `get_game_session_state`; `destructiveHint: true` on `end_game_session` and `leave_game_session`): `create_game_session`, `join_game_session`, `get_game_session_state`, `transition_session_phase`, `extend_session_phase`, `end_game_session`, and `leave_game_session`.
- [x] `create_game_session` requires a valid **Account Token** for Classroom Game and Study RCT modes, allows anonymous calls for Solo Practice mode, pins the session to the pack's latest **Pack Version**, and returns room code, state, and issued **Capability Tokens**.
- [x] `join_game_session` works anonymously for Classroom Game and Study RCT sessions and refuses Solo Practice room codes with `SOLO_SESSION_NOT_JOINABLE` (`isError: true`).
- [x] Role and session boundaries are enforced via `InMemoryTransport` tests: participants are refused on `transition_session_phase`, `extend_session_phase`, and `end_game_session`; instructors are refused on `leave_game_session`; and a **Capability Token** from another **Game Session** is refused on every session-scoped tool.
- [x] Reproducible `seed` transitions deal identical boards, `extend_session_phase` validates 1–600 seconds and refuses untimed phases, and `leave_game_session` / `end_game_session` follow domain rules identically to HTTP.
- [x] Typecheck, lint, boundary lint (0 new violations), and Vitest pass.

## Comments

**Built (2026-12-11):** Added `src/adapters/inbound/mcp/tools/session.tools.ts` registering all 7 Game Session lifecycle tools and wired into `create-mcp-server.ts`. Verified red → green with `tests/adapters/mcp-server-sessions.test.ts`, `typecheck`, and `eslint`.
