---
name: verify-diabe-teach-mcp
description: "Launch, health-check and drive the diabe-teach MCP server across both transports — stateless Streamable HTTP (POST /mcp on localhost:8888 via Netlify Functions v2 + in-memory MongoDB) and local stdio CLI (npm run mcp:stdio) — and capture redacted evidence in .verification/. Use to prove MCP tools work in the running app: transport/auth guards, Instructor Accounts, shared Curriculum Pack library, Game Session lifecycle, Concept Chains and adjudication, assessments, perception survey and analytics."
---

# Verify the diabe-teach MCP server

`diabe-teach` exposes all **25 implemented API endpoints** (24 implemented `/api/v1/*` OpenAPI operations plus `check_api_health`, excluding deferred `streamGameSessionEvents`) as **Model Context Protocol (MCP) tools** through one Hexagonal inbound adapter (`src/adapters/inbound/mcp/`) served on **two transports**:

1. **Remote stateless Streamable HTTP:** `POST http://localhost:8888/mcp` (`netlify/functions/mcp.ts`, `WebStandardStreamableHTTPServerTransport` with `sessionIdGenerator: undefined`, `enableJsonResponse: true`, `405` + `Allow: POST` on non-`POST`, `x-api-key` enforced).
2. **Local `stdio` CLI:** `npm run mcp:stdio` (`scripts/mcp-stdio.ts`, `StdioServerTransport` with Pino logs bound strictly to `process.stderr`).

Every helper lives in `.agents/skills/verify-diabe-teach-mcp/scripts/`. Run them from the repo root. Define `vmcp` as a shell function at the start of every shell call:

```bash
vmcp() { node --import tsx .agents/skills/verify-diabe-teach-mcp/scripts/vmcp.ts "$@"; }
```

## Rules

- **One dev server, one agent.** Port `8888` holds one instance. `launch.sh` refuses to start when port `8888` is taken. Never drive an instance this run did not start.
- **Run checks one at a time.** Do not run Vitest, BDD, or Bruno at the same time as a verification run.
- **Never `pkill`.** Always tear down with `.agents/skills/verify-diabe-teach-mcp/scripts/cleanup.sh`.
- **Don't edit source while `dev:local` is running.** Netlify reloads functions mid-run and requests time out.
- **Never print or copy `.env.dev.yaml` or tokens.** `vmcp` loads `x-api-key` through `AppRuntime.loadEnvConfig()` and redacts API keys, passwords, and `*Token` fields from all evidence files.

## Launch

```bash
.agents/skills/verify-diabe-teach-mcp/scripts/launch.sh [run-id] [port]
```

This starts `npm run dev:local` in the background on `port` (default `8888`; pass a free port such as `8899` if port `8888` is already occupied) with an isolated in-memory MongoDB seeded with the `diabe-teach` System Pack, creates `.verification/<run-id>/`, writes the id to `.verification/CURRENT`, records the port and PID, and waits up to 200 s for `DEV READY`. Each launch gets a fresh empty database containing only the seeded `diabe-teach` System Pack.

> **Agent runners that reap child processes on command exit:** Start `DEV_LOCAL_PORT=<port> npm run dev:local` as a daemon task (or in a persistent terminal) instead of `launch.sh`, run `vmcp init <run-id> <port>`, wait for `DEV READY` in `.netlify/dev-local-<port>.log` (or `.netlify/dev-local.log` for `8888`), drive with `vmcp`, and stop the daemon task when done before running `cleanup.sh`.

For local `stdio` drives (`--transport stdio`), `vmcp` spawns `node --import tsx scripts/mcp-stdio.ts` per call, automatically wiring `MONGODB_URI` to the running `dev:local` in-memory MongoDB (`127.0.0.1`) so HTTP and `stdio` drives observe the exact same live database.

## Doctor

Run this first, and again whenever anything looks off. It only reads.

```bash
vmcp doctor
```

It verifies:
1. `DEV READY` and an in-memory `mongodb://127.0.0.1` URI in `.netlify/dev-local.log` (never a remote Atlas cluster).
2. `GET /mcp` returns `405` with `Allow: POST`.
3. `POST /mcp` without `x-api-key` returns `401`.
4. `POST /mcp` with `x-api-key` returns all **25 tools** on `tools/list` and `{ status: "ok" }` on `check_api_health`.
5. Local `stdio` (`scripts/mcp-stdio.ts`) returns all **25 tools** on `tools/list` with zero non-JSON lines on `stdout`.

It writes `<run-dir>/doctor.json` and prints `DOCTOR HEALTHY` (exit 0) or `DOCTOR UNHEALTHY` (exit 1). Drive only after `DOCTOR HEALTHY`.

## Drive

Use `vmcp call` (and `vmcp raw` for transport-level HTTP checks):

```bash
vmcp call <feature> <label> <toolName> \
  [--transport http|stdio] [--auth <var>] [--json '<args>'] [--no-key] \
  [--expect-error] [--expect-code <ApiErrorCode>] \
  [--expect-field <dot.path>=<value>]... [--save <var>=<dot.path>]...

vmcp raw <feature> <label> <METHOD> [--no-key] [--expect <status>]
```

- `{{var}}` in `--json` or `--expect-field` expands from `<run-dir>/vars.json`.
- `--save accountToken=accountToken` stores a response field for later calls; `--auth accountToken` sends `Authorization: Bearer <token>` on HTTP (or `DIABE_TEACH_ACCOUNT_TOKEN` / `DIABE_TEACH_CAPABILITY_TOKEN` on `stdio`). You can also pass tokens explicitly inside `--json` (`{"accountToken":"{{accountToken}}"}` or `{"capabilityToken":"{{instructorToken}}"}`) to prove multi-role switching in one agent session.
- Official MCP Inspector CLI can also be run manually for ad-hoc checks:
  - `npx --yes @modelcontextprotocol/inspector --cli node --import tsx scripts/mcp-stdio.ts --method tools/list`
  - `npx --yes @modelcontextprotocol/inspector --cli --transport http --server-url http://localhost:8888/mcp --header "x-api-key: <key>" --method tools/list`

Follow the step-by-step recipes in [`features/README.md`](features/README.md).

## Evidence

All proof artifacts are saved under `.verification/<run-id>/` (git-ignored; preserved across cleanup):

| File | What it proves |
|---|---|
| `doctor.json` | Git HEAD, in-memory MongoDB check, `GET /mcp` 405, no-key 401, 25 tools on both HTTP and `stdio` |
| `<feature>/NN-<label>.json` | Transport, tool name, redacted args/headers, `isError`, redacted payload, failures, `PASS`/`FAIL` verdict |
| `dev-local.stdout.log`, `dev-local.log` | Netlify server & structured Pino JSON logs (copied at cleanup; confirms no secrets/PII logged) |

Proof standards:
- **Drive real transports, not unit mocks.** Every proof runs against live `POST /mcp` (Netlify v2 + in-memory MongoDB) and/or live `scripts/mcp-stdio.ts`.
- **Pair every write with a second-view read.** Confirm persisted state from another tool call or another role (or via `stdio` after an HTTP write).
- **Assert domain error codes (`--expect-code`), not just `isError: true`.**
- **Confirm zero secret/PII leakage** in both evidence files and `dev-local.log`.

## Cleanup

```bash
.agents/skills/verify-diabe-teach-mcp/scripts/cleanup.sh
```

Copies `.netlify/dev-local.log` into `<run-dir>/`, sends SIGTERM to the PID recorded by `launch.sh`, runs `npm run dev:local:stop`, verifies `PORT 8888 FREE`, deletes `<run-dir>/vars.json` (live tokens), and lists the surviving proof files in `<run-dir>/`. Always run cleanup even after failed runs.

## Helpers

- `.agents/skills/verify-diabe-teach-mcp/scripts/launch.sh [run-id]` — starts isolated `dev:local` and creates `.verification/<run-id>/`.
- `.agents/skills/verify-diabe-teach-mcp/scripts/vmcp.ts` — MCP HTTP + `stdio` driver, assertion runner, redactor, and `doctor`.
- `.agents/skills/verify-diabe-teach-mcp/scripts/cleanup.sh` — stops what `launch.sh` started, scrubs `vars.json`, keeps evidence.
