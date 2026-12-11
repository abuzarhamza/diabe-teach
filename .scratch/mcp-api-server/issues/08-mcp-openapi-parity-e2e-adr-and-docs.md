# 08: Full 25-tool OpenAPI parity, end-to-end gameplay verification, ADR & docs

**What to build:** The repository permanently guards 1-to-1 coverage between implemented API endpoints and MCP tools, proves the complete 25-tool multi-role gameplay journey end-to-end with zero secret leakage, and documents the MCP inbound adapter architecture and decisions for future maintainers.

**Blocked by:** 03 (Shared Curriculum Pack library MCP tools), 05 (Concept Chain, Narrative Adjudicator & standings MCP tools), 06 (Assessment Attempt, perception survey & session analytics MCP tools), 07 (Remote stateless Streamable HTTP MCP transport on Netlify)

**Status:** done

**Spec:** `../spec.md`

- [x] An automated OpenAPI-to-MCP contract parity test asserts that every implemented operation in the OpenAPI specification (all 24) plus `health` has a matching registered MCP tool (total 25), and that the unimplemented `streamGameSessionEvents` operation is excluded.
- [x] A full end-to-end multi-role `InMemoryTransport` journey test exercises all 25 tools in realistic sequence (health → sign-up/sign-in/me → validate/register/list/get/version/archive/unarchive pack → create classroom & solo sessions → join → pretest → transition/extend phases → submit/list/adjudicate chains → standings → posttest → perception survey → analytics → leave/end) while asserting zero secrets or PII in captured Pino log lines.
- [x] Transport smoke verification confirms `tools/list` returns all 25 tools over `StdioServerTransport` and stateless Streamable HTTP `POST /mcp` (direct Web `Request`/`Response` handler tests); live `@modelcontextprotocol/inspector --cli` against `netlify dev` requires an unsandboxed run (see Comments).
- [x] An ADR records the MCP inbound adapter architecture, stateless Streamable HTTP + `stdio` transports, SDK v2 + Zod selection, dual-JWT credential precedence, and defense-in-depth `sessionId` binding.
- [x] API architecture documentation describes the MCP inbound adapter and updates the stale 21-endpoint count to 25 REST endpoints + MCP.
- [x] Full validation suite passes: typecheck, lint, boundary lint (0 new violations), and the targeted MCP/scan/session-binding Vitest suites.

## Comments

**Completed & hardened (2026-12-11):**
- Parity & E2E: `tests/contracts/mcp-openapi-parity.test.ts` guards 1-to-1 coverage for all 24 implemented OpenAPI operations + `check_api_health` (25 tools total, excluding `streamGameSessionEvents`). `tests/adapters/mcp-server-full-journey.test.ts` exercises all 25 tools end-to-end across both anonymous Solo Practice and instructor Classroom Game flows with zero secrets/PII in captured Pino logs.
- Docs & ADR: Recorded `docs/adr/0009-mcp-inbound-adapter.md` and updated `docs/agents/api-architecture.md` (§9–§10, 25 REST endpoints + MCP).
- Standards + Spec review fixes applied (TDD red → green):
  - `src/adapters/inbound/mcp/mcp-auth.ts`: added `nonEmpty()` so whitespace default tokens never short-circuit `??`, and delegated `sessionId` binding to `CapabilitySessionGuard.assertMatchesSession`.
  - `src/adapters/inbound/mcp/mcp-tool-executor.ts`, `account.tools.ts`, `session.tools.ts`: switched unexpected error logging to `{ err: error }` (enabling Pino's `MongoCredentialStripper`), removed unused `operationId`/`bodyForSchemaCheck` from `ExecuteMcpToolOptions`, and aligned `sign_up_instructor`, `sign_in_instructor`, and `join_game_session` to call `executor.validateRequestBody(...)` inside `run()`.
  - `src/adapters/inbound/mcp/tools/session.tools.ts` & `chain.tools.ts`: derived `PHASE_ENUM` from domain `PHASE_ORDER`, updated glossary wording to `"solo learner or instructor"`, and kept `seconds`, `qualityScore`, and `path` permissive in Zod so Ajv/domain rules return uniform structured JSON `{ code, message, details? }` `isError: true` payloads.
  - `netlify/functions/mcp.ts` & `tests/adapters/netlify-toml-redirects.test.ts`: exported `config = { path: "/mcp" }` (no `method` restriction so `GET /mcp` reaches the 405 handler), fixed `requireApiKey: false` precedence, accepted optional Netlify `Context`, bound a request child logger (`requestId`, `route`, `method`) into `deps`, logged `{ err: error }` on 500, and emitted `"request completed"` with `{ statusCode, durationMs }`.
- Verification: `npm run typecheck` (0 errors), `npx eslint` on all touched files (0 errors/warnings), `npm run lint:boundaries` (6 baseline violations, 0 new), and `npx vitest run --no-file-parallelism` across all 8 MCP test files + 4 Netlify/OpenAPI/Bruno scan tests + `session-binding-use-cases.test.ts` (13/13 files, 235/235 tests passing).
- Live inspector note: `StdioServerTransport` (`tests/adapters/mcp-server-accounts.test.ts`) and stateless Streamable HTTP `POST /mcp` (`tests/functions/mcp.test.ts`) were verified in-process via Vitest; live `@modelcontextprotocol/inspector --cli` against a running `netlify dev` process was not executed inside the sandbox (network/port-binding restricted) and remains a quick unsandboxed smoke check.
