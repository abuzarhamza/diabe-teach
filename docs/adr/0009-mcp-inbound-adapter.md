# ADR-0009: Model Context Protocol (MCP) Inbound Adapter & Dual Transports

- **Date:** 2026-12-11
- **Status:** Accepted
- **Related:** ADR-0002 (Hexagonal DDD & Netlify Serverless), ADR-0004 (JWT Verification), ADR-0005 (NPM-First Dependency Policy), ADR-0007 (Instructor Accounts & Shared Pack Library)

## Context

AI agents, developer assistants, and automated QA workflows benefit from calling all 25 implemented `diabe-teach` API operations through the **Model Context Protocol (MCP)** rather than hand-crafting raw HTTP calls across three separate credential types (`x-api-key`, **Account Token**, and per-session `instructor` or `participant` **Capability Token**).

Two architectural options were evaluated:

1. **OpenAPI-to-MCP HTTP proxy generator** wrapping `/api/v1/*` routes over `fetch`.
2. **Direct Hexagonal inbound adapter** (`src/adapters/inbound/mcp/`) invoking the existing 23 Application Use Cases via injected ports, exposed over both remote stateless Streamable HTTP (`netlify/functions/mcp.ts`) and local `stdio` (`scripts/mcp-stdio.ts`).

Generic OpenAPI proxies were rejected because they assume static single-token env-var auth (incompatible with runtime transitions across anonymous calls, **Account Tokens**, and multi-role **Capability Tokens**), miss `GET /api/health` and conditional Solo Practice auth, and incur double Netlify Function invocations and double MongoDB connections when hosted remotely.

## Decision

1. **Direct Hexagonal Inbound Adapter (`src/adapters/inbound/mcp/`):**
   - Implement an MCP inbound adapter alongside `src/adapters/inbound/http/` depending exclusively on `src/application/` ports/use-cases, `src/domain/` errors/types, and shared request-body schemas. It never imports `src/adapters/outbound/`, `src/app-runtime*`, or `@netlify/functions`, preserving zero new `.dependency-cruiser.cjs` violations.
   - Expose exact 1-to-1 tools for all **25 implemented endpoints** (24 implemented `/api/v1/*` OpenAPI operations plus `check_api_health`), excluding the unimplemented `streamGameSessionEvents` (`x-implemented: false`) SSE operation.
   - Adopt the official **MCP TypeScript SDK v2** (`@modelcontextprotocol/server`, dev `@modelcontextprotocol/client`) and **`zod`** (per ADR-0005), paired with the repo's existing OpenAPI-generated Ajv validator so MCP and HTTP schemas cannot drift.
   - Return both `structuredContent` (JSON-normalized) and a serialized JSON `text` content block on success, accurate `ToolAnnotations` (`openWorldHint: false` on all 25 tools), and structured `isError: true` payloads (`{ code, message, details? }`) for `DomainError` subclasses.

2. **Defense-in-Depth `sessionId` Binding in Application Use Cases:**
   - Promote `verifiedCapability.sessionId === sessionId` (`CapabilitySessionGuard.assertMatchesSession`) into all 12 session-scoped Application Use Cases so cross-session isolation is guaranteed across HTTP, MCP, and any future inbound adapter.

3. **Multi-Role Credential Precedence & Fail-Closed Auth:**
   - Validate `x-api-key` exclusively at the remote HTTP transport boundary (`timingSafeEqual`); never expose `x-api-key` as an LLM tool parameter.
   - Resolve bearer tokens with strict precedence: (1) explicit optional per-tool argument (`accountToken` / `capabilityToken` / `token`) so one agent can orchestrate teacher + multiple learners in a single conversation, (2) incoming Streamable HTTP `Authorization: Bearer ...` header, (3) local `stdio` env defaults (`DIABE_TEACH_ACCOUNT_TOKEN` / `DIABE_TEACH_CAPABILITY_TOKEN`). Verify fail-closed with zero cross-kind acceptance.

4. **Dual Transports & Runtime Safety:**
   - **Remote (`netlify/functions/mcp.ts` at `POST /mcp`):** Stateless `WebStandardStreamableHTTPServerTransport` (`sessionIdGenerator: undefined`, `enableJsonResponse: true`), rejecting non-`POST` requests (including `GET` SSE probes) with `405 Method Not Allowed`, and calling `AppRuntime.invocationOptions.afterInvocation()` in `finally` to prevent `netlify dev` MongoDB worker leaks.
   - **Local (`scripts/mcp-stdio.ts`, `npm run mcp:stdio`):** `StdioServerTransport` wired with `AppRuntime.buildProductionDependencies(env, { loggerDestination: process.stderr })` so Pino logs never corrupt JSON-RPC framing on `stdout`.
   - **Never-log policy:** Log only `{ toolName, ...entityIds, isError, errorCode?, durationMs }`, never raw tool arguments, raw results, passwords, emails, JWTs, learner display names, chain narratives, or survey comments.

## Consequences

- **Positive:** Single source of truth for domain rules and use cases; zero double serverless hops; fast deterministic `InMemoryTransport` testing; automated OpenAPI-to-MCP parity test prevents drift.
- **Trade-offs:** Adding a non-REST Netlify Function (`netlify/functions/mcp.ts`) required excluding `mcp.ts` alongside `health.ts` in the REST-specific function-scan tests (`lambda-to-v2-wrapper`, `request-body-schema`, `bruno-collection-drift`). Full MCP OAuth 2.1 Protected Resource Metadata (`/.well-known/oauth-protected-resource`) and MCP Resources/Prompts remain deferred until needed beyond the PoC.
