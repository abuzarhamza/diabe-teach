# 01: X-Robots-Tag noindex on every API and MCP response

**What to build:** Every response from an API route, the health route and the MCP endpoint carries `X-Robots-Tag: noindex`, including errors; the static JSON 404 for unknown `/api/*` paths carries it through `netlify.toml`.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] The shared response wrapper adds the header to every response; health and MCP add it too.
- [ ] Handler tests: success, domain error, generic 500, health, MCP.
- [ ] `netlify.toml` header rule for the static JSON 404 file (test).
- [ ] On a deploy preview, `curl -I` shows the header on `/api/health`, `/api/v1/packs`, `/api/v1/no-such-route`, `POST /mcp`.
