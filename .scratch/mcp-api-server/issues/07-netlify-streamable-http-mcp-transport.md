# 07: Remote stateless Streamable HTTP MCP transport on Netlify (POST /mcp)

**What to build:** Remote MCP clients can connect over Streamable HTTP to a single stateless Netlify Functions v2 endpoint (`POST /mcp`) protected by `x-api-key`, call registered MCP tools with HTTP `Authorization` header fallback or per-tool tokens, receive direct JSON responses without SSE timeout failures, and cleanly release MongoDB dev worker connections on every invocation — while all existing repository guard tests remain green.

**Blocked by:** 02 (Tracer bullet — MCP server, health & Instructor Account tools over stdio)

**Status:** done

**Spec:** `../spec.md`

- [x] A stateless Netlify Functions v2 endpoint at `POST /mcp` uses `WebStandardStreamableHTTPServerTransport` with `sessionIdGenerator: undefined` and `enableJsonResponse: true`, creating a fresh `McpServer` per request wired to `ProductionDependencies`.
- [x] Non-`POST` requests (including `GET` SSE stream probes) return `405 Method Not Allowed`.
- [x] When `API_KEY` is configured (and not explicitly disabled for local prototype mode), missing or invalid `x-api-key` headers are refused with `401` using constant-time comparison; `x-api-key` is never exposed as an LLM tool argument.
- [x] Incoming HTTP `Authorization: Bearer ...` headers flow through to MCP tool auth fallback whenever a tool call omits an explicit token parameter, while keeping anonymous tools working when no header is sent.
- [x] The MongoDB dev worker-release hook runs inside a `finally` block on both successful and failed requests.
- [x] The four existing automated tests that scan top-level Netlify function files (v2 wrapper check, `netlify.toml` redirect/uniqueness check, request-body-schema check, and Bruno collection drift check) are updated to recognize the non-REST MCP endpoint cleanly alongside health without weakening REST coverage.
- [x] Direct Web `Request`/`Response` tests verify `initialize`, `tools/list`, `tools/call`, `GET` → `405`, `x-api-key` enforcement, `Authorization` passthrough, and `afterInvocation` cleanup even on error; live smoke verification via `@modelcontextprotocol/inspector --cli --transport http` passes against local `netlify dev` (`POST http://localhost:8888/mcp`).
- [x] Typecheck, lint, boundary lint (0 new violations), esbuild bundling under Netlify, and Vitest pass.

## Comments

**Built (2026-12-11):** Added stateless Netlify Functions v2 endpoint `netlify/functions/mcp.ts` (`POST /mcp`, `WebStandardStreamableHTTPServerTransport` with `sessionIdGenerator: undefined` and `enableJsonResponse: true`, `405` on non-POST, `timingSafeEqual` `x-api-key`, `Authorization` passthrough, `afterInvocation` in `finally`). Updated `lambda-to-v2-wrapper.test.ts`, `request-body-schema.test.ts`, and `bruno-collection-drift.test.ts` to recognize `mcp.ts` alongside `health.ts` (`netlify-toml-redirects.test.ts` passes automatically). Verified red → green with `tests/functions/mcp.test.ts` + all 4 scan tests (212/212), `typecheck`, and `eslint`.
