# 02: Tracer bullet — MCP server, health & Instructor Account tools over stdio

**What to build:** An AI agent or local MCP client can connect to `diabe-teach` over local `stdio`, discover the first 4 tools (`check_api_health`, `sign_up_instructor`, `sign_in_instructor`, `get_current_instructor_account`), sign up and sign in as an **Instructor Account**, and inspect the signed-in account using an **Account Token** (passed per tool call or read from a local environment variable fallback). Domain errors come back as structured MCP tool errors (`isError: true`), structured logs write strictly to `stderr` so `stdout` stays pure JSON-RPC, and no secrets or PII ever appear in logs.

**Blocked by:** None (can start immediately)

**Status:** done

**Spec:** `../spec.md`

- [x] Official MCP TypeScript SDK v2 server package and Zod (matching its peer range) are installed as production dependencies, and the official MCP TypeScript client package is installed as a dev dependency.
- [x] A new Hexagonal MCP inbound adapter builds an `McpServer` wired exclusively via injected application/domain ports (zero outbound adapter, runtime composition, or Netlify SDK imports inside the inbound adapter).
- [x] Shared MCP execution enforces fail-closed **Account Token** verification (resolving per-tool `accountToken` falling back to transport header or `stdio` env default, refusing invalid/expired/wrong-kind tokens with `UNAUTHORIZED_TOKEN`), validates request payloads with root-object Zod schemas plus OpenAPI-derived Ajv parity checks, returns both `structuredContent` and a serialized JSON text block, and maps every `DomainError` to `{ isError: true }` with `{ code, message, details? }` (and unexpected errors to a generic internal error without stack traces).
- [x] All 4 initial tools (`check_api_health`, `sign_up_instructor`, `sign_in_instructor`, `get_current_instructor_account`) declare accurate `ToolAnnotations` (`openWorldHint: false`, `readOnlyHint`, `destructiveHint`, `idempotentHint`) and pass end-to-end `InMemoryTransport` client tests covering sign-up, duplicate email refusal, short password refusal, sign-in, 5-failure brute-force lockout, and `get_current_instructor_account` with and without a valid **Account Token**.
- [x] A runnable local `stdio` entrypoint (`npm run mcp:stdio`) binds Pino logging strictly to `stderr`, verified by an automated `stdout`/`stderr` isolation check showing `tools/list` succeeds cleanly on `stdout` while logs write only to `stderr`.
- [x] A log-redaction test with an in-memory log sink proves raw passwords, emails, and **Account Tokens** never appear in structured MCP logs (only safe identifiers, tool name, outcome, and duration).
- [x] Typecheck, lint, boundary lint (0 new violations), and Vitest pass, and a smoke test with `@modelcontextprotocol/inspector --cli` over `stdio` lists and invokes `check_api_health`.

## Comments

**Built (2026-12-11):** Installed `@modelcontextprotocol/server@2.5.0`, `zod@4.6.7`, and dev `@modelcontextprotocol/client@2.5.0`. Built `src/adapters/inbound/mcp/` (`mcp-server.types.ts`, `mcp-auth.ts`, `mcp-tool-executor.ts`, `tools/health.tools.ts`, `tools/account.tools.ts`, `create-mcp-server.ts`), extended `AppRuntime.buildProductionDependencies` with `loggerDestination`, and added `scripts/mcp-stdio.ts` + `npm run mcp:stdio`. Verified with `tests/adapters/mcp-server-accounts.test.ts` (6/6), live `stdio` JSON-RPC smoke test (`stdout` pure JSON-RPC, Pino logs strictly on `stderr`), `typecheck`, `eslint`, and `lint:boundaries` (0 new violations).
