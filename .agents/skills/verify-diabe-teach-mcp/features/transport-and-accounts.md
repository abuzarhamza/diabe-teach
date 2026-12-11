# Transport, health and Instructor Accounts

An MCP client verifies transport guards (`405` on `GET /mcp`, `401` without `x-api-key`), checks platform health over both Streamable HTTP and `stdio`, signs up and signs in as an Instructor Account, and reads its profile using either a per-tool `accountToken` or transport header/env fallback while failing closed on missing or wrong-kind tokens.

## Sub-features

- `mcp-http-method-guard` refuses `GET /mcp` with `405 Method Not Allowed` and `Allow: POST`.
- `mcp-http-api-key` refuses `POST /mcp` without `x-api-key` with `401`.
- `mcp-health-http-and-stdio` answers `{ status: "ok" }` on `check_api_health` over both `POST /mcp` and `stdio`.
- `mcp-account-sign-up` registers an Instructor Account, normalises email, and returns a 12-hour Account Token.
- `mcp-account-sign-in-and-me` signs in, verifies persistence via `get_current_instructor_account` (both per-tool arg and HTTP `Authorization` header), and confirms cross-transport visibility over `stdio`.
- `mcp-account-refusals` refuses duplicate email (`EMAIL_ALREADY_REGISTERED`), short password (`INVALID_REQUEST_BODY` / `INVALID_ACCOUNT_PASSWORD`), missing token (`UNAUTHORIZED_TOKEN`), and Capability Token on an `AccountAuth` tool (`UNAUTHORIZED_TOKEN`).

## How to get to it (user POV)

- Remote MCP client sending JSON-RPC `POST http://localhost:8888/mcp` with `x-api-key` and optional `Authorization: Bearer <token>`.
- Local MCP client spawning `npm run mcp:stdio` (`node --import tsx scripts/mcp-stdio.ts`) and calling `check_api_health`, `sign_up_instructor`, `sign_in_instructor`, and `get_current_instructor_account`.

## Driving it with vmcp

Preconditions:

- Baseline from [README](./README.md) and `vmcp doctor` printed `DOCTOR HEALTHY`.
- No Instructor Account exists for `mcp.verify@example.edu`.

- **Refuse GET /mcp.** Run `vmcp raw transport-and-accounts get-405 GET --expect 405`. Response is `405` with `Allow: POST`.
- **Refuse missing x-api-key.** Run `vmcp raw transport-and-accounts no-key-401 POST --no-key --expect 401`. Response is `401 UNAUTHORIZED_TOKEN`.
- **Health over HTTP and stdio.** Run `vmcp call transport-and-accounts health-http check_api_health --expect-field status=ok` and `vmcp call transport-and-accounts health-stdio check_api_health --transport stdio --expect-field status=ok`. Both return `{ status: "ok" }` and `stdio` writes zero log lines to `stdout`.
- **Sign up Instructor Account.** Run `vmcp call transport-and-accounts sign-up sign_up_instructor --json '{"email":"  MCP.Verify@Example.edu ","password":"correct horse battery"}' --expect-field email=mcp.verify@example.edu --save accountId=accountId --save accountToken=accountToken`. Returns normalised email and Account Token.
- **Refuse duplicate sign-up.** Run `vmcp call transport-and-accounts sign-up-dup sign_up_instructor --json '{"email":"mcp.verify@example.edu","password":"another long password"}' --expect-code EMAIL_ALREADY_REGISTERED`. Returns `isError: true` with `EMAIL_ALREADY_REGISTERED`.
- **Sign in and verify profile via HTTP header + per-tool arg + stdio.**
  - Run `vmcp call transport-and-accounts sign-in sign_in_instructor --json '{"email":"mcp.verify@example.edu","password":"correct horse battery"}' --expect-field accountId={{accountId}} --save signInToken=accountToken`.
  - Run `vmcp call transport-and-accounts me-http-header get_current_instructor_account --auth signInToken --expect-field accountId={{accountId}} --expect-field email=mcp.verify@example.edu`.
  - Run `vmcp call transport-and-accounts me-per-tool-arg get_current_instructor_account --json '{"accountToken":"{{signInToken}}"}' --expect-field accountId={{accountId}}`.
  - Run `vmcp call transport-and-accounts me-stdio-env get_current_instructor_account --transport stdio --auth signInToken --expect-field accountId={{accountId}}`.
- **Refuse missing token and wrong-kind Capability Token.**
  - Run `vmcp call transport-and-accounts me-missing get_current_instructor_account --expect-code UNAUTHORIZED_TOKEN`.
  - Run `vmcp call transport-and-accounts solo-for-cap create_game_session --json '{"packId":"diabe-teach","mode":"solo","adjudicationMode":"peer-instructor"}' --save soloCapToken=instructorToken`.
  - Run `vmcp call transport-and-accounts me-wrong-kind get_current_instructor_account --json '{"accountToken":"{{soloCapToken}}"}' --expect-code UNAUTHORIZED_TOKEN`.
- **Proof.** `.verification/<run-id>/transport-and-accounts/` contains one `PASS` file per bullet, with `x-api-key`, `password`, and all `*Token` fields redacted, and `dev-local.log` contains request-correlated `"request completed"` lines with zero raw secrets.

## Gotchas

- `vmcp call --transport stdio` wires `MONGODB_URI` from `.netlify/dev-local.log` automatically so `stdio` sees accounts created over HTTP.
- Argon2id hashing takes a few hundred milliseconds per sign-up/sign-in; that latency is intentional.
- Never paste raw tokens or `.env.dev.yaml` secrets onto the command line — always use `--save` and `{{var}}` / `--auth`.
