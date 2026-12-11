# Spec: Model Context Protocol (MCP) Server for All `diabe-teach` API Endpoints

**Status:** ready-for-agent

## Problem Statement

Today, AI agents and developer assistants can only interact with `diabe-teach` by assembling raw HTTP calls against 25 separate REST endpoints and manually tracking three different credential types (platform API key, **Account Token**, and per-session `instructor` or `participant` **Capability Token**). That makes it hard for an instructor, curriculum author, researcher, or QA agent to drive end-to-end **Curriculum Pack** authoring or **Game Session** workflows from MCP-capable clients (such as desktop IDEs or remote agent hosts).

At the same time, generic OpenAPI-to-MCP HTTP proxies do not fit `diabe-teach`:

- They expect a single static credential from environment variables, whereas a single `diabe-teach` workflow transitions across anonymous calls, **Account Tokens**, `instructor` **Capability Tokens**, and multiple `participant` **Capability Tokens**.
- Proxying over HTTP from a hosted serverless MCP function adds an unnecessary second serverless hop, extra cold starts, and double database connections per tool call.
- Today's OpenAPI specification omits the health check, includes an unimplemented event-stream operation, and omits platform API-key requirements on session routes.
- Today, the check that a **Capability Token** belongs to the requested **Game Session** lives only inside individual HTTP handlers rather than inside the application use cases, creating a security gap for any second inbound adapter.

## Solution

Expose all 25 implemented `diabe-teach` API endpoints as first-class **Model Context Protocol (MCP) tools** through a new Hexagonal inbound adapter that invokes the existing Application Use Cases directly via injected ports, using the official TypeScript MCP SDK v2 and Zod schema validation.

The same MCP server definition serves two transports:

1. **Remote stateless Streamable HTTP** hosted as a single Netlify Functions v2 endpoint (`POST /mcp`), protected by the platform API key when configured, returning JSON responses directly, rejecting open-ended `GET` SSE streams with `405`, and releasing MongoDB worker connections on every invocation.
2. **Local `stdio` CLI** for desktop and IDE MCP clients, routing structured Pino logs strictly to `stderr` so `stdout` remains pure JSON-RPC framing.

Every tool returns both machine-readable `structuredContent` and a serialized JSON text block for client compatibility, declares accurate MCP `ToolAnnotations` (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`), enforces fail-closed JWT verification and role/session isolation (with session-binding promoted into the 12 session-scoped use cases for defense-in-depth), validates payloads against the OpenAPI-derived schemas, and maps domain errors to structured MCP tool errors (`isError: true`) without leaking secrets or stack traces.

## User Stories

### Discovery & Platform Health

1. As an MCP client, I want to call `tools/list` and receive all 25 implemented `diabe-teach` tools with root-object JSON Schemas and accurate `ToolAnnotations`, so that an AI agent knows every valid parameter and risk profile upfront.
2. As an operator or MCP client, I want a `check_api_health` tool, so that I can verify the MCP server and runtime wiring are alive without authenticating.
3. As an MCP client developer, I want the unimplemented event-stream operation excluded from `tools/list`, so that an agent never calls a dead endpoint and instead polls **Game Session** state and **Gameplay Round** chains.

### Instructor Accounts

4. As a teacher using an AI assistant, I want a `sign_up_instructor` tool that registers a new **Instructor Account** with email and password (minimum 10 characters) and returns an **Account Token**, so that I can onboard through MCP.
5. As a teacher, I want a `sign_in_instructor` tool that authenticates my **Instructor Account** and returns an **Account Token**, so that I can manage **Curriculum Packs** and start classroom **Game Sessions**.
6. As a teacher, I want `sign_in_instructor` to enforce the same brute-force lockout (5 consecutive wrong passwords lock for 15 minutes) and generic error message as the HTTP API, so that MCP cannot weaken account security.
7. As a signed-in teacher, I want a `get_current_instructor_account` tool that returns my account identity using my **Account Token**, so that my assistant can confirm who is signed in.

### Shared Curriculum Pack Library

8. As a teacher or learner, I want a `list_curriculum_packs` tool with an optional `includeArchived` flag, so that I can discover available **Curriculum Packs**, their latest **Pack Version**, and author handles.
9. As a curriculum author, I want a `validate_curriculum_pack` tool authenticated with my **Account Token** that checks a draft **Curriculum Pack** without writing to storage, so that I can fix schema or rubric issues before publishing.
10. As a curriculum author, I want a `register_curriculum_pack` tool authenticated with my **Account Token** to publish a new **Curriculum Pack** or a new immutable **Pack Version**, so that colleagues can play updated content without overwriting earlier versions.
11. As a teacher or learner, I want `get_curriculum_pack` and `get_curriculum_pack_version` tools that return the latest or a specific **Pack Version**, so that an assistant can inspect **Keyword Cards**, **Semantic Domains**, **Calibration Examples**, and instruments.
12. As a platform owner, I want `get_curriculum_pack` and `get_curriculum_pack_version` to return assessment answer keys and explanations only when called with a valid **Account Token** or an `instructor` **Capability Token**, so that learners and anonymous callers never see answer keys via MCP.
13. As a curriculum author, I want `archive_curriculum_pack` and `unarchive_curriculum_pack` tools authenticated with my **Account Token** to hide or restore non-system packs, while refusing to archive a **System Pack**, so that **Pack Archive** rules match the HTTP API.

### Game Sessions & Lifecycle

14. As a signed-in teacher, I want a `create_game_session` tool that starts a Classroom Game or Study RCT **Game Session** pinned to the selected **Curriculum Pack**'s latest **Pack Version** and returns the room code and `instructor` **Capability Token**, so that I can host a class from an agent.
15. As a learner, I want to call `create_game_session` in Solo Practice mode without any **Account Token** and receive both session state and my solo **Capability Tokens**, so that anonymous self-study works through MCP.
16. As a learner, I want a `join_game_session` tool that joins an active Classroom Game or Study RCT using only the room code and optional display name and returns my `participant` **Capability Token**, while refusing to join a Solo Practice session.
17. As an instructor or participant, I want a `get_game_session_state` tool scoped by my **Capability Token**, so that I can inspect the current phase, timer deadline, participant roster, and dealt board grid.
18. As a supervising instructor, I want a `transition_session_phase` tool supporting `advance`, `jump`, and reproducible `seed` values, so that I can move the **Game Session** through phases and deal reproducible boards for a Study RCT.
19. As a supervising instructor, I want an `extend_session_phase` tool to add 1 to 600 seconds to the active timed phase, so that learners get extra time without switching phases.
20. As a supervising instructor, I want an `end_game_session` tool marked destructive to end a **Game Session** early from any phase, so that I can wrap up class cleanly.
21. As a participant, I want a `leave_game_session` tool marked destructive to leave a **Game Session** while keeping my submitted **Concept Chains** and votes intact, so that I can exit without skewing standings.

### Concept Chains, Adjudication & Standings

22. As an instructor or participant, I want a `list_round_chains` tool for **Gameplay Round** 1 or 2 that respects role- and phase-based visibility rules, so that learners only see peer chains when permitted.
23. As a participant, I want a `submit_concept_chain` tool that submits an ordered grid path, narrative explanation, and optional step rationales during Chain-Mapping, so that the server resolves **Keyword Cards** from its stored board and validates minimum length and adjacency.
24. As a participant, I want an `adjudicate_concept_chain` tool to cast a `peer-approve` or `peer-challenge` vote (with optional comment) on classmates' **Concept Chains** while being refused on my own chains, so that peer **Narrative Adjudicator** consensus works via MCP.
25. As a supervising instructor, I want `adjudicate_concept_chain` to trigger `ai-evaluate` or issue an **Instructor Final Ruling** (`instructor-approve` or `instructor-reject` with feedback and optional quality score) that permanently locks the verdict.
26. As an instructor or participant, I want a `get_round_standings` tool for **Gameplay Round** 1 or 2, so that I can view current or finalized round rankings.

### Assessments, Perception Survey & Analytics

27. As a participant, I want a `submit_assessment_attempt` tool for both `pretest` and `posttest` stages accepting option indices or `"I_DONT_KNOW"`, so that **Uncertainty Calibration** and learning gains are recorded one-shot and the posttest returns the learner's report and answer-key review.
28. As a participant, I want a `submit_perception_survey` tool accepting 5-point Likert ratings and optional comments, so that I can submit my end-of-game feedback once.
29. As an instructor or participant, I want a `get_session_analytics` tool that returns the cohort summary (including the **Board Neglect Heatmap** and mean **Chain Diversity Index**) to instructors and both the personal report and cohort summary to participants.

### Multi-Role Authentication, Security & Isolation

30. As an AI agent orchestrating a full classroom simulation or QA run in a single conversation, I want to pass an optional `accountToken`, `capabilityToken`, or `token` argument per tool call, so that I can switch seamlessly between teacher and multiple learner roles without reconnecting the MCP server.
31. As a single-role desktop or remote MCP user (such as a teacher connecting Claude Desktop), I want tools to fall back to the HTTP `Authorization: Bearer` header (on Streamable HTTP) or local environment variables (on `stdio`) when no per-tool token argument is provided, so that credentials stay out of my prompts during single-role use.
32. As a security reviewer, I want **Account Tokens** and **Capability Tokens** to fail closed and never cross-verify, so that a **Capability Token** is always refused where an **Account Token** is required and vice versa.
33. As a security reviewer, I want every session-scoped tool AND every session-scoped application use case to verify that `verifiedCapability.sessionId === sessionId`, so that a participant or instructor from one **Game Session** can never read or mutate another **Game Session** through any inbound adapter.
34. As a security reviewer, I want role rules enforced identically to HTTP (only `instructor` may transition/extend/end or issue final rulings; only `participant` may leave, submit chains, cast peer votes, submit assessments, or submit surveys).
35. As an operator, I want the remote Streamable HTTP MCP endpoint to enforce `x-api-key` using constant-time comparison whenever `API_KEY` is configured (and respect local prototype disablement), while never exposing `x-api-key` as an LLM tool argument.

### Transports, Error Handling & Observability

36. As a remote MCP client, I want to connect to a stateless Streamable HTTP endpoint (`POST /mcp`) returning direct `application/json` responses, and receive `405 Method Not Allowed` on `GET` requests, so that Netlify Functions never time out on open SSE streams.
37. As a developer running `netlify dev`, I want the Netlify MCP function to release MongoDB worker connections in a `finally` block on both success and failure, so that local dev workers never leak.
38. As a developer using a local IDE or desktop agent, I want a `stdio` CLI entrypoint that routes all structured Pino logs strictly to `stderr`, so that log output never corrupts JSON-RPC framing on `stdout`.
39. As an AI agent, I want domain and validation failures returned as structured MCP tool errors (`isError: true` containing `{ code, message, details? }`) rather than protocol crashes or leaked stack traces, so that I can inspect the domain reason and self-correct.
40. As a privacy-conscious operator, I want MCP logs to record only identifiers (`toolName`, `sessionId`, `packId`, `accountId`, `participantId`, `chainId`, `roundNumber`, `isError`, `errorCode`, `durationMs`) and never log raw tool arguments, raw results, JWTs, passwords, emails, learner display names, or chain narratives.
41. As a maintainer, I want automated contract-parity and architecture-boundary checks to fail if a new API endpoint lacks an MCP tool or if the MCP adapter imports outbound adapters, runtime composition, or Netlify SDK types.

## Implementation Decisions

### Hexagonal Architecture & Dependency Boundaries

- **New inbound adapter ring:** Add a dedicated MCP inbound adapter alongside the existing HTTP inbound adapter. It depends exclusively on Application Use Cases, application ports/DTOs, and Domain errors/types. It must never import outbound adapters, runtime composition, or Netlify SDK modules, maintaining zero new boundary-lint violations.
- **NPM-first selection (ADR-0005):** Use the official MCP TypeScript SDK v2 server package (`@modelcontextprotocol/server`) with `zod` (matching the SDK's peer range) for tool registration and schema exposure, plus `@modelcontextprotocol/client` as a dev dependency for in-process client testing. Do not use OpenAPI-to-MCP HTTP proxy generators or hand-rolled JSON-RPC framing.
- **Defense-in-depth session-binding promotion:** Move (or duplicate inside) the `verifiedCapability.sessionId !== sessionId` (`ForbiddenRoleError`) invariant into all 12 session-scoped Application Use Cases in addition to the MCP execution guard, so neither HTTP nor MCP nor any future inbound adapter can ever bypass session isolation.

### Tool Contract & Schema Parity

- **Exact 25-tool surface:** Register 1-to-1 tools across 6 domain-grouped registration modules (Health: 1, Accounts: 3, Curriculum Packs: 7, Game Sessions: 7, Concept Chains & Standings: 4, Assessments / Survey / Analytics: 3), naming tools in `snake_case` aligned with OpenAPI `operationId`s. Exclude the unimplemented `streamGameSessionEvents` operation.
- **Root-object Zod schemas + Ajv parity:** Define every tool's `inputSchema` as a root `z.object(...)` (avoiding top-level discriminated unions so every exported JSON Schema has root `type: "object"`). On mutation tools backed by an OpenAPI request body, also run the existing generated Ajv validator so MCP and HTTP validation constraints cannot drift.
- **Structured output & annotations:** Every successful tool call returns both `structuredContent` and a serialized JSON text content block. Every tool declares explicit `ToolAnnotations` (`openWorldHint: false` on all 25 tools; `readOnlyHint: true` on the 8 read/validation tools; `destructiveHint: true` on `archive_curriculum_pack`, `end_game_session`, and `leave_game_session`).
- **Uniform error mapping:** Map all `DomainError` subclasses and input validation failures through a single shared MCP tool executor into `{ isError: true, content: [{ type: "text", text: JSON.stringify({ code, message, details? }) }] }`. Unexpected non-domain errors return a generic internal error code and message without stack traces or credentials.

### Authentication & Credential Precedence

- **Platform gate (`x-api-key`):** Validated exclusively at the remote HTTP transport boundary using constant-time comparison whenever `API_KEY` is configured; bypassed in local `stdio` mode and when local prototype mode explicitly disables the API key. Never exposed as a tool parameter.
- **Dual-JWT precedence & fail-closed verification:** On authenticated tools, resolve bearer tokens in order: (1) explicit optional per-tool parameter (`accountToken` for `AccountAuth`, `capabilityToken` for `BearerAuth`, `token` for `BearerOrAccountAuth`), (2) incoming Streamable HTTP `Authorization: Bearer ...` header, (3) local `stdio` environment variable default. Verify through the existing `AccountTokenPort` and `CapabilityTokenPort` fail-closed: an invalid, expired, or wrong-kind token always fails with `UNAUTHORIZED_TOKEN`. Anonymous tools (`sign_up_instructor`, `sign_in_instructor`, `list_curriculum_packs`, `join_game_session`, solo `create_game_session`) never fail simply because an unrelated transport header is absent, and never cross-accept the wrong token kind.

### Dual Transport Entrypoints

- **Remote stateless Streamable HTTP (`POST /mcp`):** Implemented as a single Netlify Functions v2 handler using `WebStandardStreamableHTTPServerTransport` configured with `sessionIdGenerator: undefined` and `enableJsonResponse: true`. Rejects non-`POST` methods (including `GET` SSE probes) with `405 Method Not Allowed`. Instantiates a fresh `McpServer` per request wired to `ProductionDependencies` and invokes the MongoDB worker-release hook inside a `finally` block.
- **Local `stdio` CLI:** Implemented as a lightweight runnable TypeScript entrypoint (`npm run mcp:stdio`) connecting `StdioServerTransport` to the same `McpServer` factory, explicitly constructing `PinoLogger` with `process.stderr` as its destination so `stdout` carries only JSON-RPC frames.
- **Logging redaction:** The shared MCP tool executor logs structured completion/failure entries using only safe identifiers (`toolName`, entity IDs, `isError`, `errorCode`, `durationMs`), honoring the repository's never-log policy.

### Existing Repository Guard Updates

- Update the four existing automated tests that enumerate top-level Netlify function files (v2 wrapper check, `netlify.toml` route uniqueness check, request-body-schema check, and Bruno collection drift check) so they recognize the non-REST MCP endpoint cleanly alongside the health endpoint without weakening REST coverage.
- Update architecture documentation to reflect the 25 REST endpoints + MCP inbound adapter and record the architectural choices in a new ADR.

## Testing Decisions

### What Makes a Good Test Here

- Tests assert **external observable behavior** through real protocol boundaries (`tools/list`, `tools/call`, HTTP `Request`/`Response`, `stdout`/`stderr` streams, and structured log output) rather than internal helper functions or private methods.
- Tests use real `McpServer`, real Application Use Cases, real domain aggregates, real JWT signing/verification, and existing in-memory repositories — **never mocking internal MCP modules or use cases**.

### Testing Seams

1. **Primary behavioral seam — Real MCP protocol over existing in-memory ports:**
   - Connect `@modelcontextprotocol/client` to the real `McpServer` factory via `InMemoryTransport.createLinkedPair()`, wired through the existing `ProductionDependencies` port boundary to in-memory repositories, real JWT token adapters, a fixed clock, and an in-memory Pino log sink.
   - Verifies `tools/list` metadata/annotations, end-to-end gameplay and pack-authoring lifecycles across all 25 tools, fail-closed auth & cross-kind token refusals, cross-session isolation, role enforcement, Zod + Ajv validation errors, `DomainError` → `isError: true` mapping, and zero sensitive data in logged lines.
2. **Thin transport-edge seams (transport-specific behavior only):**
   - **Netlify Streamable HTTP edge:** Call the Netlify v2 MCP function directly with Web `Request` objects (reusing in-memory dependencies + an `afterInvocation` spy) to test `POST /mcp` JSON-RPC calls, `GET` → `405`, `x-api-key` enforcement, `Authorization` header passthrough, and `afterInvocation` cleanup even on thrown errors.
   - **Local `stdio` edge:** Exercise the `stdio` startup path with isolated `stdout`/`stderr` streams to prove `tools/list` succeeds cleanly on `stdout` while all Pino log lines write exclusively to `stderr`.
3. **Existing repo contract & architecture guards:**
   - Contract-parity test asserting all 24 implemented OpenAPI operations plus health have a matching registered MCP tool (and the unimplemented stream operation does not).
   - `npm run lint:boundaries` (0 new violations), `npm run typecheck`, `npm run lint`, the 4 updated function-scan tests, and live smoke verification via `@modelcontextprotocol/inspector --cli` against both `stdio` and local `netlify dev`.

### Prior Art in the Codebase

- Existing function integration tests wire real inbound handlers to in-memory repositories and invoke them through the inbound boundary without mocks.
- Existing logger redaction tests pass a custom writable stream into `PinoLogger` and assert raw serialized JSON lines never contain secrets or PII.
- Existing drift tests parse the OpenAPI contract and verify 1-to-1 coverage against registered handlers.

## Out of Scope

- Exposing `GET /api/v1/sessions/{sessionId}/stream` (`streamGameSessionEvents`) as an MCP tool or implementing live SSE push notifications.
- Full MCP OAuth 2.1 authorization server / RFC 9728 Protected Resource Metadata (`/.well-known/oauth-protected-resource`) for consumer web connectors (revisit after PoC if needed).
- Opaque server-side token alias vaults (incompatible with stateless Netlify Functions without adding persistent token-handle storage).
- MCP Resources (such as `pack://{packId}` or `session://{sessionId}`) and MCP Prompts (can be added incrementally after the 25-tool surface ships).
- High-level composite workflow tools (such as a single tool that creates a session and joins mock learners); this spec delivers exact 1-to-1 endpoint parity.
- Changes to the React web application (`web/`).

## Further Notes

- Full primary-source research backing this spec is captured in `.scratch/research/mcp-server-for-api-endpoints.md`, with an interactive architecture walkthrough in `.show-me/mcp-api-implementation/index.html`.
- Existing test-suite layout tests enforce the documented folder taxonomy under `tests/` (`adapters`, `functions`, `contracts`, `security`, etc.); place new MCP test files inside those existing folders rather than creating an undocumented top-level test folder.
- Because `netlify/functions/` has `node_bundler = "esbuild"`, verify during implementation that `@modelcontextprotocol/server` and `zod` bundle cleanly for Netlify Functions v2 under Node 24 ESM.
