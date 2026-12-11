# Developing MCP Tools for All `diabe-teach` API Endpoints

**Date:** 2026-12-11 (all repository files and external primary sources were read on this date)
**Author:** Research Agent
**Status:** Research complete. Sections 1–4 are sourced facts and architectural analysis grounded in primary sources; the recommendation and implementation checklist are in Section 5, kept separate.

---

## Executive Summary

**API surface to expose:** `diabe-teach` currently implements **25 HTTP endpoints** (24 `/api/v1/*` routes plus `GET /api/health`) across 25 top-level Netlify Functions v2 entrypoints (`netlify/functions/*.ts`) backed by 23 application use cases (`src/application/use-cases/*.use-case.ts`, with `GetCurriculumPackByIdUseCase` serving both pack-read routes and `GET /api/health` using no use case). One additional operation in `docs/api/openapi.yaml` (`GET /api/v1/sessions/{sessionId}/stream`, `streamGameSessionEvents`) is marked `x-implemented: false` and has no function or use case.

**Core challenge — multi-role, dual-JWT authentication:** Unlike single-token APIs, `diabe-teach` enforces up to **three credential mechanisms** across endpoints (`x-api-key`, `AccountAuth` 12-hour Instructor Account JWTs, and `BearerAuth` per-session `instructor` or `participant` Capability Token JWTs), plus `BearerOrAccountAuth` on pack reads and anonymous access on solo session creation and joining. Critically, the session-binding check (`verifiedCapability.sessionId !== sessionId`) currently lives **only in the 12 session-scoped HTTP handlers**, not inside the application use cases — any direct MCP inbound adapter must enforce it explicitly.

**Official MCP SDK & Netlify alignment:** The MCP specification (latest revision `2026-07-28`) is stateless-first over **Streamable HTTP** (the legacy HTTP+SSE transport is deprecated) and supports **`stdio`** for local agent clients. The official TypeScript SDK v2 (`@modelcontextprotocol/server`, `@modelcontextprotocol/client`, `@modelcontextprotocol/core`) provides `McpServer.registerTool()` with `zod` schemas, `ToolAnnotations`, `structuredContent` + `outputSchema`, `WebStandardStreamableHTTPServerTransport` (with `sessionIdGenerator: undefined` and `enableJsonResponse: true` for serverless), `createMcpHandler`, `extra.requestInfo.headers`, and `InMemoryTransport` for in-process testing. Netlify's official Functions v2 guidance recommends a single stateless v2 function using the Web Standard `Request`/`Response` Streamable HTTP transport and rejecting `GET` SSE streams.

**Repository-specific gotchas discovered in primary source code:**
1. **Four existing test suites scan `netlify/functions/*.ts`** and assume every file except `health.ts` is a wrapped REST route with a single string `method`, an OpenAPI `operationId`, and a matching Bruno `.bru` file. Adding `netlify/functions/mcp.ts` will fail all four unless they are updated.
2. **`PinoLogger` writes synchronously to `stdout` (fd 1) by default** (`src/adapters/outbound/pino-logger.ts:109`). In an MCP `stdio` server, anything written to `stdout` corrupts JSON-RPC framing — `stdio` entrypoints must redirect logging to `stderr`.
3. **`netlify dev` worker-thread leak guard:** Any Netlify Function touching MongoDB must invoke `MongoDevWorkerRelease.afterInvocation(...)` in a `finally` block (`src/adapters/outbound/mongo-dev-worker-release.ts:14-24`).
4. **OpenAPI-to-MCP generators are a poor fit** for `diabe-teach`: they proxy HTTP with static single-token env vars, cannot cleanly model runtime token transitions (sign-in → Account Token → create/join session → per-session instructor/participant Capability Tokens) or role-aware redaction, and duplicate the HTTP stack instead of acting as a Hexagonal inbound adapter.

**Recommendation (Section 5):** Build a native Hexagonal inbound adapter under `src/adapters/inbound/mcp/` using the official TypeScript MCP SDK (`@modelcontextprotocol/server` + `zod`, with `@modelcontextprotocol/client` for `InMemoryTransport` tests), calling the existing Application Use Cases via `ProductionDependencies` (plus shared auth/session-binding/schema-validation guards). Expose it through **both** a local `stdio` CLI entrypoint (`scripts/mcp-stdio.ts`, logging to `stderr`) and a stateless Netlify Functions v2 Streamable HTTP endpoint (`netlify/functions/mcp.ts` at `POST /mcp`, rejecting `GET` with 405 and calling `MongoDevWorkerRelease.afterInvocation`).

---

## 1. Complete `diabe-teach` API Endpoint & Auth Inventory

All facts below were verified directly against `docs/api/openapi.yaml`, all 25 top-level files in `netlify/functions/*.ts`, all 24 handler implementations in `netlify/functions/{accounts,packs,sessions}/*.ts`, `netlify/functions/health.ts`, `src/adapters/inbound/http/middy/auth.middleware.ts`, and `src/application/use-cases/*.use-case.ts`.

### 1.1 Authentication Mechanisms in the Codebase

Per ADR-0004 (`docs/adr/0004-openapi-security-handlers-and-jwt-verification.md`), ADR-0007 (`docs/adr/0007-instructor-accounts-and-shared-pack-library.md:26-34`), `src/adapters/outbound/token-kinds.ts:5-6`, and `src/adapters/inbound/http/middy/auth.middleware.ts:32-238`:

- **`ApiKeyAuth` (`x-api-key` header):** Enforced on every `/api/v1/*` route whenever `API_KEY` is configured (or `requireApiKey: true`), using `crypto.timingSafeEqual` (`auth.middleware.ts:136-165`). Disabled only under `npm run dev:prototype` (`DEV_DISABLE_API_KEY=true` + `NETLIFY_DEV=true`, `src/app-runtime.ts:162-164`). Not applied to `GET /api/health`.
- **`AccountAuth` (`Authorization: Bearer <accountToken>`):** HS256 JWT signed with `ACCOUNT_TOKEN_SECRET`, carrying `kind: "account"`, `sub` (accountId), and `email`, valid 12 hours (`docs/adr/0007-instructor-accounts-and-shared-pack-library.md:28-33`). Fails closed (`401 UNAUTHORIZED_TOKEN`) if present and invalid/expired/wrong kind.
- **`BearerAuth` (`Authorization: Bearer <capabilityToken>`):** HS256 JWT signed with `CAPABILITY_TOKEN_SECRET`, carrying `kind: "capability"`, `role` (`"instructor"` | `"participant"`), `sessionId`, and (for participants) `participantId` (`docs/agents/api-architecture.md:106-108`). Fails closed if present and invalid/expired/wrong kind.
- **`BearerOrAccountAuth`:** Accepts either a Capability Token or an Account Token on the two pack-detail read routes; refuses any token that verifies as neither (`auth.middleware.ts:195-211`).
- **`none`:** Ignores any `Authorization` header (used on `sign-up` and `sign-in`, `auth.middleware.ts:168-172`).

### 1.2 All 25 Implemented Endpoints + 1 Unimplemented Spec Operation

> **Key:** In the "Inputs" column, `*` marks required fields/parameters. In "Auth", all `/api/v1/*` routes also enforce `x-api-key` when `API_KEY` is set.

#### Health (1 endpoint)

| # | Method & Path | Entrypoint / Impl | OpenAPI `operationId` | Use Case | Auth Scheme & Role | Inputs (Path / Query / Body) | Success Response |
|---|---|---|---|---|---|---|---|
| 1 | `GET /api/health` | `netlify/functions/health.ts:1-13` | *(not in OpenAPI)* | *(none)* | None (no middy, no `x-api-key`) | None | `200 { status: "ok" }` |

#### Instructor Accounts (3 endpoints)

| # | Method & Path | Entrypoint / Impl | OpenAPI `operationId` | Use Case | Auth Scheme & Role | Inputs (Path / Query / Body) | Success Response |
|---|---|---|---|---|---|---|---|
| 2 | `POST /api/v1/accounts/sign-up` | `netlify/functions/sign-up.ts` → `accounts/sign-up.ts` | `signUpInstructor` (`openapi.yaml:33-35`) | `SignUpInstructorUseCase` | `none` (`tokenRequired: false`) | Body: `{ email*, password* }` (min 10 chars) | `201 { accountId, email, accountToken, expiresAt }` |
| 3 | `POST /api/v1/accounts/sign-in` | `netlify/functions/sign-in.ts` → `accounts/sign-in.ts` | `signInInstructor` (`openapi.yaml:86-88`) | `SignInInstructorUseCase` | `none` (`tokenRequired: false`) | Body: `{ email, password }` (5 failures lock 15 min → 423) | `200 { accountId, email, accountToken, expiresAt }` |
| 4 | `GET /api/v1/accounts/me` | `netlify/functions/get-current-account.ts` → `accounts/get-current-account.ts` | `getCurrentInstructorAccount` (`openapi.yaml:150-152`) | `GetCurrentInstructorAccountUseCase` | `AccountAuth` (`tokenRequired: true`) | None | `200 { accountId, email, createdAt }` |

#### Curriculum Packs (7 endpoints)

| # | Method & Path | Entrypoint / Impl | OpenAPI `operationId` | Use Case | Auth Scheme & Role | Inputs (Path / Query / Body) | Success Response |
|---|---|---|---|---|---|---|---|
| 5 | `GET /api/v1/packs` | `netlify/functions/list-packs.ts` → `packs/list-packs.ts` | `listCurriculumPacks` (`openapi.yaml:175-177`) | `ListCurriculumPacksUseCase` | Default `BearerAuth` (`tokenRequired: false`; see §1.3 discrepancy) | Query: `includeArchived` (`"true"` \| omitted) | `200 { packs: CurriculumPackListItem[] }` |
| 6 | `POST /api/v1/packs` | `netlify/functions/register-pack.ts` → `packs/register-pack.ts` | `registerCurriculumPack` (`openapi.yaml:175,214`) | `RegisterCurriculumPackUseCase` | `AccountAuth` (`tokenRequired: true`) | Body: `CurriculumPackInput` (`{ id*, title*, version*, description*, boardConfig*, domains*, cards*, adjudicationRubric*, assessmentInstrument?, perceptionSurvey? }`) | `201 { packId, version, warnings }` |
| 7 | `POST /api/v1/packs/validate` | `netlify/functions/validate-pack.ts` → `packs/validate-pack.ts` | `validateCurriculumPack` (`openapi.yaml:293-295`) | `ValidateCurriculumPackUseCase` | `AccountAuth` (`tokenRequired: true`) | Body: `CurriculumPackInput` | `200 { valid, errors, warnings }` |
| 8 | `GET /api/v1/packs/:packId` | `netlify/functions/get-pack-by-id.ts` → `packs/get-pack-by-id.ts` | `getCurriculumPackById` (`openapi.yaml:358-360`) | `GetCurriculumPackByIdUseCase` | `BearerOrAccountAuth` (`tokenRequired: false`). Answer keys (`correctIndex`, `explanation`) returned only for `AccountAuth` or instructor `BearerAuth`. | Path: `packId*` | `200 { pack: CurriculumPackDetail }` (role-redacted) |
| 9 | `GET /api/v1/packs/:packId/versions/:version` | `netlify/functions/get-pack-version.ts` → `packs/get-pack-version.ts` | `getCurriculumPackVersion` (`openapi.yaml:402-404`) | `GetCurriculumPackByIdUseCase` | `BearerOrAccountAuth` (`tokenRequired: false`). Same role-aware answer-key redaction. | Path: `packId*`, `version*` | `200 { pack: CurriculumPackDetail }` (role-redacted) |
| 10 | `POST /api/v1/packs/:packId/archive` | `netlify/functions/archive-pack.ts` → `packs/archive-pack.ts` | `archiveCurriculumPack` (`openapi.yaml:460-462`) | `ArchiveCurriculumPackUseCase` | `AccountAuth` (`tokenRequired: true`). Refuses System Packs (`403 PACK_IS_SYSTEM_PACK`). | Path: `packId*` | `200 { packId, isArchived, archivedAt, archivedBy }` |
| 11 | `POST /api/v1/packs/:packId/unarchive` | `netlify/functions/unarchive-pack.ts` → `packs/unarchive-pack.ts` | `unarchiveCurriculumPack` (`openapi.yaml:523-525`) | `UnarchiveCurriculumPackUseCase` | `AccountAuth` (`tokenRequired: true`) | Path: `packId*` | `200 { packId, isArchived, unarchivedAt, unarchivedBy }` |

#### Game Sessions, Chains, Adjudication, Assessments, Survey & Analytics (14 implemented + 1 unimplemented)

| # | Method & Path | Entrypoint / Impl | OpenAPI `operationId` | Use Case | Auth Scheme & Role | Inputs (Path / Query / Body) | Success Response |
|---|---|---|---|---|---|---|---|
| 12 | `POST /api/v1/sessions` | `netlify/functions/create-session.ts` → `sessions/create-session.ts` | `createGameSession` (`openapi.yaml:579-581`) | `CreateGameSessionUseCase` | `AccountAuth` (`tokenRequired: false` in middleware; use case requires `AccountAuth` for `mode: "classroom"`/`"study"`, anonymous allowed for `mode: "solo"`, `create-game-session.use-case.ts:35-43`). | Body: `{ packId*, mode*, adjudicationMode*, timerConfig?, seed?, creatorDisplayName?, includeSurvey? }` | `201 { sessionId, roomCode, instructorToken, participantId, participantToken, state }` (`participantId`/`participantToken` populated for `solo`, `null` otherwise) |
| 13 | `POST /api/v1/sessions/join` | `netlify/functions/join-session.ts` → `sessions/join-session.ts` | `joinGameSession` (`openapi.yaml:642-644`) | `JoinGameSessionUseCase` | Default `BearerAuth` with `tokenVerifier: undefined`, `tokenRequired: false` (anonymous; any `Authorization` header fails closed with 401 — see §1.3). Refuses solo sessions (`409 SOLO_SESSION_NOT_JOINABLE`). | Body: `{ roomCode*, displayName? }` | `200 { sessionId, participantId, participantToken, state }` |
| 14 | `GET /api/v1/sessions/:sessionId` | `netlify/functions/get-session.ts` → `sessions/get-session.ts` | `getGameSessionState` (`openapi.yaml:684-686`) | `GetGameSessionStateUseCase` | `BearerAuth` (`tokenRequired: true`, `instructor` or `participant`, `auth.sessionId === sessionId`) | Path: `sessionId*` | `200 { state }` |
| — | `GET /api/v1/sessions/:sessionId/stream` | *(not implemented)* | `streamGameSessionEvents` (`openapi.yaml:721-731`, **`x-implemented: false`**) | *(none)* | *(spec only — no handler)* | Path: `sessionId*` | *(unimplemented SSE endpoint)* |
| 15 | `POST /api/v1/sessions/:sessionId/phase` | `netlify/functions/transition-phase.ts` → `sessions/transition-phase.ts` | `transitionSessionPhase` (`openapi.yaml:744-746`) | `TransitionSessionPhaseUseCase` | `BearerAuth` (`tokenRequired: true`, **`instructor` only**, `auth.sessionId === sessionId`) | Path: `sessionId*`; Body: `{ action*, targetPhase?, seed? }` | `200 { state }` |
| 16 | `POST /api/v1/sessions/:sessionId/phase/extend` | `netlify/functions/extend-phase.ts` → `sessions/extend-phase.ts` | `extendSessionPhase` (`openapi.yaml:800-802`) | `ExtendSessionPhaseUseCase` | `BearerAuth` (`tokenRequired: true`, **`instructor` only**, `auth.sessionId === sessionId`) | Path: `sessionId*`; Body: `{ seconds* }` | `200 { state }` |
| 17 | `POST /api/v1/sessions/:sessionId/end` | `netlify/functions/end-session.ts` → `sessions/end-session.ts` | `endGameSession` (`openapi.yaml:861-863`) | `EndGameSessionUseCase` | `BearerAuth` (`tokenRequired: true`, **`instructor` only**, `auth.sessionId === sessionId`) | Path: `sessionId*` | `200 { state }` |
| 18 | `POST /api/v1/sessions/:sessionId/leave` | `netlify/functions/leave-session.ts` → `sessions/leave-session.ts` | `leaveGameSession` (`openapi.yaml:907-909`) | `LeaveGameSessionUseCase` | `BearerAuth` (`tokenRequired: true`, **`participant` only**, `auth.sessionId === sessionId`) | Path: `sessionId*` | `200 { state }` |
| 19 | `GET /api/v1/sessions/:sessionId/rounds/:roundNumber/chains` | `netlify/functions/list-round-chains.ts` → `sessions/list-round-chains.ts` | `listRoundChains` (`openapi.yaml:959-961`) | `ListRoundChainsUseCase` | `BearerAuth` (`tokenRequired: true`, `instructor` or `participant`, `auth.sessionId === sessionId`; role/phase-filtered visibility) | Path: `sessionId*`, `roundNumber*` (`1` \| `2`) | `200 { roundNumber, chains }` |
| 20 | `POST /api/v1/sessions/:sessionId/rounds/:roundNumber/chains` | `netlify/functions/submit-chain.ts` → `sessions/submit-chain.ts` | `submitConceptChain` (`openapi.yaml:959,1043`) | `SubmitConceptChainUseCase` | `BearerAuth` (`tokenRequired: true`, **`participant` only**, `auth.sessionId === sessionId`) | Path: `sessionId*`, `roundNumber*` (`1` \| `2`); Body: `{ path*, narrativeExplanation*, keywordIds?, stepRationales? }` | `201 { chain }` |
| 21 | `POST /api/v1/sessions/:sessionId/rounds/:roundNumber/chains/:chainId/adjudicate` | `netlify/functions/adjudicate-chain.ts` → `sessions/adjudicate-chain.ts` | `adjudicateConceptChain` (`openapi.yaml:1138-1140`) | `AdjudicateConceptChainUseCase` | `BearerAuth` (`tokenRequired: true`, `auth.sessionId === sessionId`). `peer-approve`/`peer-challenge` → **`participant` only** (cannot vote on own chain); `instructor-approve`/`instructor-reject`/`ai-evaluate` → **`instructor` only** (`adjudicate-concept-chain.use-case.ts:100-145`). | Path: `sessionId*`, `roundNumber*` (`1` \| `2`), `chainId*`; Body (`oneOf` by `action`): `{ action: "peer-approve"\|"peer-challenge", comment? }` \| `{ action: "ai-evaluate" }` \| `{ action: "instructor-approve"\|"instructor-reject", feedback*, qualityScore? }` | `200 { chain }` |
| 22 | `GET /api/v1/sessions/:sessionId/rounds/:roundNumber/standings` | `netlify/functions/get-standings.ts` → `sessions/get-standings.ts` | `getRoundStandings` (`openapi.yaml:1231-1233`) | `GetRoundStandingsUseCase` | `BearerAuth` (`tokenRequired: true`, `instructor` or `participant`, `auth.sessionId === sessionId`) | Path: `sessionId*`, `roundNumber*` (`1` \| `2`) | `200 { roundNumber, isFinalized, standings }` |
| 23 | `POST /api/v1/sessions/:sessionId/assessments/:stage` | `netlify/functions/submit-assessment.ts` → `sessions/submit-assessment.ts` | `submitAssessmentAttempt` (`openapi.yaml:1294-1296`) | `SubmitAssessmentUseCase` | `BearerAuth` (`tokenRequired: true`, **`participant` only**, `auth.sessionId === sessionId`) | Path: `sessionId*`, `stage*` (`"pretest"` \| `"posttest"`); Body: `{ answers* }` (`Record<questionId, index \| "I_DONT_KNOW">`) | `201` pretest `{ stage, participantId, recordedCount, submittedAt }` or posttest `{ stage, participantId, submittedAt, report, answerKeyReview }` |
| 24 | `POST /api/v1/sessions/:sessionId/survey` | `netlify/functions/submit-survey.ts` → `sessions/submit-survey.ts` | `submitPerceptionSurvey` (`openapi.yaml:1356-1358`) | `SubmitPerceptionSurveyUseCase` | `BearerAuth` (`tokenRequired: true`, **`participant` only**, `auth.sessionId === sessionId`) | Path: `sessionId*`; Body: `{ responses*, comments? }` (5-point Likert map) | `201 { participantId, recordedItemCount, submittedAt }` |
| 25 | `GET /api/v1/sessions/:sessionId/analytics` | `netlify/functions/get-session-analytics.ts` → `sessions/get-session-analytics.ts` | `getSessionAnalytics` (`openapi.yaml:1434-1436`) | `GetSessionAnalyticsUseCase` | `BearerAuth` (`tokenRequired: true`, `instructor` → cohort summary, `participant` → own report + cohort summary, `auth.sessionId === sessionId`) | Path: `sessionId*` | `200 { role, participantReport?, cohortSummary }` |

### 1.3 Discrepancies Between `docs/api/openapi.yaml`, Docs, and Implemented Functions

1. **Endpoint count drift in `docs/agents/api-architecture.md`:** Section 9 (`docs/agents/api-architecture.md:250`) says "all 21 implemented endpoints (`GET /api/health` + all 20 `/api/v1/*` routes)", whereas the codebase and `tests/bruno-collection-drift.test.ts:197-206` verify **25 implemented endpoints** (24 `/api/v1/*` routes + `GET /api/health`).
2. **`GET /api/health` is omitted from `docs/api/openapi.yaml`:** It exists only as `netlify/functions/health.ts` and in the Bruno collection (`tests/bruno-collection-drift.test.ts:206-214`).
3. **Unimplemented SSE operation in `docs/api/openapi.yaml`:** `GET /api/v1/sessions/{sessionId}/stream` (`streamGameSessionEvents`, `openapi.yaml:721-731`) is explicitly marked `x-implemented: false` and has no Netlify function or use case.
4. **`ApiKeyAuth` omitted on several `openapi.yaml` operations:** Top-level `security` is not declared in `docs/api/openapi.yaml`, `listCurriculumPacks` and `joinGameSession` declare no `security` array, and the 12 session-scoped operations declare only `[{"BearerAuth": []}]`. In the actual implementation, **all 24 `/api/v1/*` routes** pass `apiKey` and `requireApiKey` to `createApiHandler` (`auth.middleware.ts:136-165`), enforcing `x-api-key` whenever `API_KEY` is configured.
5. **Subtle bearer-header rejection on `list-packs` and `join-session`:**
   - `netlify/functions/packs/list-packs.ts:31-35` uses the default `bearerScheme` (`"BearerAuth"`) with `tokenVerifier: deps.tokenVerifier`, so sending an **Account Token** in `Authorization` to `GET /api/v1/packs` fails closed with `401`.
   - `netlify/functions/sessions/join-session.ts:56-60` uses the default `bearerScheme` (`"BearerAuth"`) with `tokenVerifier: undefined`, so sending **any** `Authorization` header to `POST /api/v1/sessions/join` fails closed with `401` (`auth.middleware.ts:213-217`).
6. **Inconsistent 400 error payload shape in two handlers:** `netlify/functions/sessions/submit-assessment.ts:56-67,81-92` and `netlify/functions/sessions/submit-survey.ts:68-79` return `{ error, message }` directly on inline validation failures instead of throwing `MalformedRequestBodyError` (which `domainErrorMiddleware` formats as `{ code, message, details? }`).

---

## 2. Repo Architecture, Boundary Rules & Deployment Constraints

### 2.1 Hexagonal DDD Layer Rules (`.dependency-cruiser.cjs`)

`npm run lint:boundaries` runs `depcruise src netlify web/src --config .dependency-cruiser.cjs` (`package.json:24`). The enforced rules (`.dependency-cruiser.cjs:3-107`) that directly constrain an MCP adapter are:

| Rule | Constraint | Impact on MCP Implementation |
|---|---|---|
| `domain-stays-pure` | `src/domain/**` may import only `src/domain/**`. | Do not add MCP or Zod imports to `src/domain/`. |
| `application-depends-only-on-domain` | `src/application/**` may import only `src/application/**` and `src/domain/**`. | Do not add MCP or Zod imports to `src/application/`. |
| `no-inbound-to-outbound-adapter-imports` | `src/adapters/inbound/**` must NOT import `src/adapters/outbound/**`. | `src/adapters/inbound/mcp/**` must depend only on `src/application/**` ports/use-cases and `src/domain/**` errors/types — never concrete Mongo, Pino, or HMAC adapters. |
| `no-outbound-to-inbound-adapter-imports` | `src/adapters/outbound/**` must NOT import `src/adapters/inbound/**`. | Outbound adapters stay MCP-unaware. |
| `app-runtime-is-only-composition-root-in-src` | `src/(domain\|application\|adapters)/**` must NOT import `src/app-runtime*`. | `src/adapters/inbound/mcp/**` must receive dependencies via constructor/factory injection; only `netlify/functions/mcp.ts` or a CLI entrypoint (e.g. `scripts/mcp-stdio.ts` or `src/mcp-stdio.ts`) may import `AppRuntime`. |
| `netlify-sdk-isolated-to-composition-root` | `@netlify/functions` may only be imported under `netlify/functions/**`, never `src/**`. | Keep `@netlify/functions` types strictly inside `netlify/functions/mcp.ts`. |
| `no-circular` | Zero circular imports across all rings. | Keep MCP tool modules acyclic. |

*(Verified baseline: running `npm run lint:boundaries` on 2026-12-11 reports 6 pre-existing baseline violations, matching `docs/agents/api-architecture.md:149` — 4 `crypto` imports in `src/domain/game-session/`, 1 `word-count` import in `submit-perception-survey.use-case.ts`, and 1 `@netlify/functions` type import in `lambda-to-v2-wrapper.ts`. New MCP code must introduce **0** new violations.)*

### 2.2 Runtime, Toolchain & Existing Dependencies

From `package.json:1-89`, `tsconfig.json:1-21`, and `netlify.toml:1-29`:
- **Node & Module Format:** `"type": "module"`, Node `24.x` (`package.json:5-8`, `netlify.toml:7`). TypeScript `5.7.3` with `"target": "ES2022"`, `"module": "ESNext"`, `"moduleResolution": "Bundler"`, `"strict": true`, `"noUncheckedIndexedAccess": true` (`tsconfig.json:2-19`). All local ESM imports use `.js` extensions.
- **Bundling (`netlify.toml:9-12`):** `directory = "netlify/functions"`, `node_bundler = "esbuild"`, `external_node_modules = ["mongoose", "mongodb", "@node-rs/argon2"]`.
- **NPM-First Policy (`AGENTS.md`, ADR-0005):** Popular, battle-tested npm packages must be preferred over bespoke implementations (e.g., official MCP SDK and `zod`, rather than custom JSON-RPC framing or hand-written schema validation).
- **Schema & Validation Libraries Already Installed:**
  - `ajv` (`^8.20.0`, JSON Schema 2020-12 via `ajv/dist/2020.js`), `yaml` (`^2.9.1`), `@apidevtools/json-schema-ref-parser` (`^16.0.8` devDep).
  - **`zod` is NOT currently installed** in either root `package.json` or `web/package.json`.
  - `scripts/generate-request-schemas.ts` already compiles `docs/api/openapi.yaml` request bodies into `src/adapters/inbound/http/request-schemas.generated.ts` (keyed by `operationId`, all `$ref`s dereferenced, JSON Schema 2020-12) and `request-body-schema.middleware.ts` validates against it with Ajv.
- **ESLint Constraint (`docs/agents/api-architecture.md:149`):** `no-console` is an error in `src/**` and `netlify/**` — all logging must go through `LoggerPort`.

### 2.3 Critical Runtime Constraints (`AppRuntime`, Logging & Netlify Dev)

1. **`PinoLogger` writes to `stdout` (`fd 1`) by default (`src/adapters/outbound/pino-logger.ts:102-110`):**
   - `PinoLogger.#destination` defaults to `pino.destination({ dest: 1, sync: true })`.
   - `AppRuntime.buildLogger` already accepts `{ destination?: NodeJS.WritableStream }` (`src/app-runtime.ts:31-34,139-147`), but `AppRuntime.buildProductionDependencies` does not pass a destination (`src/app-runtime.ts:193`).
   - **Consequence for MCP `stdio`:** In `stdio` transport, `stdout` carries newline-delimited JSON-RPC messages; any log written to `stdout` corrupts the stream. A `stdio` entrypoint must pass a `stderr` logger (e.g. `pino.destination({ dest: 2, sync: true })` or `process.stderr`) into dependencies.
2. **`netlify dev` worker-thread MongoDB release (`src/adapters/outbound/mongo-dev-worker-release.ts:14-24`):**
   - Under `netlify dev`, each v2 function invocation runs in a `worker_threads` Worker that never terminates if a cached MongoDB pool keeps the event loop open.
   - All existing routes call `AppRuntime.invocationOptions.afterInvocation()` inside `wrapLambdaHandler`'s `finally` block (`src/app-runtime.ts:46-55`, `lambda-to-v2-wrapper.ts:255-257`).
   - A native v2 `netlify/functions/mcp.ts` function **must** call `await AppRuntime.invocationOptions.afterInvocation?.()` in a `finally` block so local dev does not leak worker threads.
3. **Never-log / Redaction Policy (`docs/agents/api-architecture.md:175-180`, `pino-logger.ts:24-50`):**
   - Never log raw tool arguments, raw tool results, tokens, passwords, emails, learner display names, chain narratives, or MongoDB URIs. Log only IDs (`sessionId`, `packId`, `accountId`, `participantId`, `chainId`, `roundNumber`) and outcomes (`toolName`, `isError`, `errorCode`, `durationMs`).

### 2.4 Existing Automated Guards That Scan `netlify/functions/*.ts`

Four test suites in `tests/` directly enumerate `netlify/functions/*.ts` via `readdirSync`:

1. **`tests/adapters/lambda-to-v2-wrapper.test.ts:132-143`:** Asserts every `netlify/functions/*.ts` file except `health.ts` contains `export const config: Config = {` AND `export default wrapLambdaHandler(lambdaHandler, config, AppRuntime.invocationOptions);`.
2. **`tests/adapters/netlify-toml-redirects.test.ts:22-38`:** Extracts a single regex-matched `path: "..."` and `method: "..."` from every `netlify/functions/*.ts` file and asserts neither is missing and all `(method, path)` pairs are unique. (Note: `method: ["GET", "POST"]` array syntax would fail this regex; a single `method: "POST"` or updating the test is required.)
3. **`tests/functions/request-body-schema.test.ts:649-673`:** Asserts every `netlify/functions/*.ts` file except `health.ts` imports `./<area>/<file>.js`, calls `createApiHandler(..., "<operationId>")`, and matches an `openapi.yaml` operation.
4. **`tests/bruno-collection-drift.test.ts:94-113,197-204`:** Asserts `netlify/functions/*.ts` matches the 25 Bruno `.bru` requests 1-to-1 (`expect(bruRequests).toHaveLength(25)` and `expect(bruRouteKeys).toEqual(netlifyRouteKeys)`).

Additionally, `scripts/start-dev-with-mongodb.ts:75-81` scans `netlify/functions/*.ts` to wait until every function has loaded under `netlify dev` (this works automatically for a new `netlify/functions/mcp.ts`).

---

## 3. Official MCP Specification, TypeScript SDK & Netlify Facts

### 3.1 Official MCP Specification (`modelcontextprotocol.io`)

- **Latest Protocol Revision:** **`2026-07-28`** ([MCP Specification Versioning](https://modelcontextprotocol.io/specification/)). Key evolution:
  - **`2025-03-26`:** Introduced **Streamable HTTP** transport and deprecated the legacy dual-endpoint HTTP+SSE transport (formally deprecated under lifecycle policy `SEP-2596`).
  - **`2025-06-18` / `2025-11-25`:** Added `outputSchema`, `structuredContent`, `ToolAnnotations`, and OAuth 2.1 Protected Resource Metadata (RFC 9728).
  - **`2026-07-28`:** Evolved the protocol to be **fully stateless** (removing protocol-level sessions and carrying protocol version / capabilities directly per request), making Streamable HTTP natively compatible with serverless functions and horizontal scaling without sticky sessions.
- **Tools Contract (`tools/list`, `tools/call`):** ([MCP Tools Spec](https://modelcontextprotocol.io/specification/))
  - **`inputSchema` (required):** JSON Schema object with root `type: "object"`.
  - **`outputSchema` (optional):** JSON Schema describing the structured result returned in `structuredContent`.
  - **`structuredContent` (optional in `CallToolResult`):** Machine-readable JSON payload conforming to `outputSchema`. For backwards compatibility with clients that only inspect text blocks, servers returning `structuredContent` are advised to also include the serialized JSON inside a `TextContent` block in `content`.
  - **`isError` (boolean in `CallToolResult`):** Distinguishes domain/tool execution failures (`isError: true`, readable by the LLM for self-correction/retry) from JSON-RPC protocol errors (e.g., unknown tool, malformed JSON-RPC).
  - **`annotations` (`ToolAnnotations`):** Optional hints describing risk profile (defaults assume highest risk when omitted; clients must treat them as untrusted hints):
    - `readOnlyHint` (default `false`): `true` if the tool does not modify environment state.
    - `destructiveHint` (default `true`, meaningful only when `readOnlyHint: false`): `true` if the tool overwrites/destroys/irreversibly alters state rather than purely additive operations.
    - `idempotentHint` (default `false`, meaningful only when `readOnlyHint: false`): `true` if repeated identical calls have no additional effect.
    - `openWorldHint` (default `true`): `false` when operating strictly against a closed domain (like `diabe-teach`'s own database).
- **Transports:** ([MCP Transports Spec](https://modelcontextprotocol.io/specification/))
  - **`stdio`:** Local subprocess communication via newline-delimited JSON-RPC over `stdin`/`stdout` (diagnostic logs must go to `stderr`).
  - **`Streamable HTTP`:** Remote communication over a single HTTP endpoint (e.g., `/mcp`) using HTTP `POST` (with optional SSE or direct `application/json` responses). Legacy HTTP+SSE (`2024-11-05`) is deprecated.
- **Authorization:** ([MCP Authorization Spec](https://modelcontextprotocol.io/specification/))
  - **HTTP transports:** Standardizes **OAuth 2.1** (MCP server as OAuth Resource Server validating `Authorization: Bearer <token>`, returning `401` with RFC 9728 Protected Resource Metadata when unauthenticated). Custom bearer/API-key headers remain common for internal/developer servers.
  - **`stdio` transport:** The spec explicitly states `stdio` implementations **SHOULD NOT** follow the OAuth HTTP authorization flow and should instead obtain credentials from the local environment (env vars).

### 3.2 Official MCP TypeScript SDK (`github.com/modelcontextprotocol/typescript-sdk`)

- **v2 Modular Packages (Current Stable Line) vs v1 Monolith:** ([modelcontextprotocol/typescript-sdk](https://github.com/modelcontextprotocol/typescript-sdk), [Upgrade Guide](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/migration/upgrade-to-v2.md))
  - **v2 (`2.x`, current stable):** Split into `@modelcontextprotocol/server`, `@modelcontextprotocol/client`, `@modelcontextprotocol/core`, plus optional runtime adapters (`@modelcontextprotocol/node`, `@modelcontextprotocol/hono`, `@modelcontextprotocol/express`). Supports the `2026-07-28` stateless revision while remaining backwards-compatible with older clients.
  - **v1 (`@modelcontextprotocol/sdk`, `1.x`):** Maintenance mode (critical bug/security fixes for at least 6 months post-v2 release).
- **Peer Dependency (`zod`):** Requires `zod` (`>= 3.25` or `zod` v4 — SDK internally supports `zod/v4`). Note: keep `zod` aligned with the SDK's peer range to avoid runtime `_parse` / `AnySchema` mismatches; avoid passing raw top-level `z.discriminatedUnion()` directly as `inputSchema` because MCP requires a root `type: "object"` schema (use `z.object(...)` with optional fields or validate complex unions cleanly).
- **Core Server APIs:**
  - `McpServer` + `server.registerTool(name, { description, inputSchema, outputSchema?, annotations? }, handler)` — parses/validates `inputSchema` with Zod before calling `handler(args, extra)`.
  - **Accessing HTTP headers & auth in handlers:** `extra.requestInfo?.headers` exposes incoming HTTP headers (e.g. `authorization`, `x-api-key`) on Streamable HTTP transports; `extra.authInfo` carries pre-verified auth metadata. v2 also offers `createMcpHandler(({ authInfo, requestInfo }) => server)` as a per-request server factory.
  - **`WebStandardStreamableHTTPServerTransport`:** Built on Web Standard `Request`/`Response`/`ReadableStream` (works natively in Node 24 and Netlify Functions v2 without Node `http.IncomingMessage` bridges). Supports:
    - `sessionIdGenerator: undefined` for stateless serverless operation.
    - `enableJsonResponse: true` to return direct `application/json` responses instead of opening SSE streams.
  - **`InMemoryTransport.createLinkedPair()`:** Connects an MCP `Client` (`@modelcontextprotocol/client`) and `McpServer` in-process for fast Vitest integration tests with zero sockets or subprocesses.
- **Official Inspector CLI/UI (`@modelcontextprotocol/inspector`):** ([modelcontextprotocol/inspector](https://github.com/modelcontextprotocol/inspector))
  - Supports both interactive browser UI and scriptable `--cli` mode for CI/local verification over `stdio` and Streamable HTTP (`--transport http --server-url http://localhost:8888/mcp --method tools/list` / `--method tools/call`).

### 3.3 Official Netlify Functions v2 Guidance for MCP Servers

From Netlify's official documentation on Functions v2 and remote MCP servers ([Netlify Docs](https://docs.netlify.com/)):
- **Single v2 Function with `config.path`:** Declare `export const config: Config = { path: "/mcp", method: "POST" }` (or handle method checks in code). When a custom `path` is set, the function is served exclusively at that path.
- **Use `WebStandardStreamableHTTPServerTransport`:** Pass the Netlify v2 Web `Request` directly and return its `Response` — avoid Node-style HTTP bridges.
- **Stateless Mode Only (`sessionIdGenerator: undefined`):** Serverless instances scale dynamically and cold-start; never keep session state in module scope.
- **Reject `GET` Requests (405):** Standard Netlify Functions cannot hold open-ended `GET` SSE streams indefinitely (they time out and return `502 Bad Gateway`). Setting `enableJsonResponse: true` and rejecting `GET` with `405 Method Not Allowed` avoids `502` failures.
- **Execution & Response Timeouts:** Standard synchronous Netlify Functions have a **60-second** execution limit (plan/site dependent, older defaults 10–30s) and a **20-second** initial response header timeout (`502` if exceeded). There is no `timeout` setting in `netlify.toml` or `config` for standard functions. All `diabe-teach` use cases execute well within these bounds.
- **Content Negotiation:** Clients must send `Accept: application/json, text/event-stream` (or `application/json` when `enableJsonResponse: true`); otherwise the transport returns `406 Not Acceptable`.

### 3.4 OpenAPI-to-MCP Generators vs Official SDK

Evaluated primary npm packages:
- **`openapi-mcp-generator`** (npm, MIT): Generates a standalone TypeScript MCP server from OpenAPI 3.x that proxies calls over HTTP using static environment variables for auth.
- **`@ivotoby/openapi-mcp-server`** (npm/GitHub): Runtime OpenAPI proxy server driven by `API_BASE_URL` and `OPENAPI_SPEC_PATH` env vars.
- **`mcp-from-openapi` / `@openapi-mcp/server`**: Programmatic OpenAPI-to-tool mappers proxying HTTP requests.

**Verified limitations for `diabe-teach`:**
1. **Static single-credential model:** OpenAPI proxy generators assume one static API key or bearer token from env vars. In `diabe-teach`, a single workflow alternates between *no token* (`sign-in`, `join-session`, solo `create-session`), an **Account Token** (`register-pack`, classroom `create-session`), an **instructor Capability Token** (`transition-phase`, `adjudicate` rulings), and one or more **participant Capability Tokens** (`submit-chain`, `peer-approve`, `submit-assessment`, `submit-survey`).
2. **Missing/stale OpenAPI metadata:** `docs/api/openapi.yaml` omits `GET /api/health`, includes unimplemented `streamGameSessionEvents` (`x-implemented: false`), omits `ApiKeyAuth` on session routes, and does not express the `solo` vs `classroom` conditional auth rule on `createGameSession`.
3. **Self-call overhead on Netlify:** An HTTP-proxying MCP function deployed on Netlify would incur an extra external HTTP hop (double cold starts, double MongoDB connections, double latency) per tool call, whereas `diabe-teach` already has a clean Hexagonal Application ring ready for a second inbound adapter.

---

## 4. Design Requirements & Gaps for Exposing All `diabe-teach` Endpoints as MCP Tools

### 4.1 Architectural Approaches Compared

| Dimension | Option A: Direct Hexagonal Inbound Adapter (`src/adapters/inbound/mcp/` + `netlify/functions/mcp.ts` & optional `stdio` CLI) | Option B: HTTP-Client MCP Wrapper calling `/api/v1/*` |
|---|---|---|
| **Architecture fit** | First-class Hexagonal inbound adapter alongside `src/adapters/inbound/http/` (`docs/agents/api-architecture.md`), invoking Use Cases directly via injected `ProductionDependencies`. | Separate client process calling Netlify HTTP routes over `fetch`. |
| **Latency & serverless cost** | Single invocation per tool call; shares warm MongoDB connection pool on Netlify; zero self-HTTP loop. | Two Netlify Function invocations per tool call when hosted remotely (extra latency + double function invocations). |
| **Local testing** | Fast, deterministic Vitest integration tests via `InMemoryTransport` + in-memory repositories (no network, no MongoDB, no `netlify dev`). | Requires running HTTP server (`netlify dev` / mock fetch). |
| **Reuse of HTTP security guards** | **Gap to close:** Must replicate `x-api-key` check, fail-closed token verification, `verifiedCapability.sessionId === sessionId` session-binding check, Ajv/Zod input validation, and `DomainError` mapping in a shared MCP execution wrapper (`executeMcpTool`). | Automatically goes through `createApiHandler` middy chain and HTTP handler checks. |
| **Multi-role token ergonomics** | Full control: supports per-call token params, HTTP headers, or optional local `stdio` token keychain. | Same token ergonomics, but must carefully omit `Authorization` on `list-packs` and `join-session` (see §1.3 #5). |
| **Boundary lint & repo tests** | 0 boundary violations if `src/adapters/inbound/mcp/` avoids `outbound/`, `app-runtime`, and `@netlify/functions`. Requires updating the 4 `netlify/functions/*.ts` scan tests if hosting `/mcp` on Netlify. | If kept outside `netlify/functions/` (local-only `stdio` CLI), requires 0 changes to existing Netlify tests, but cannot be deployed as a remote Netlify MCP server without adding a function anyway. |

### 4.2 Security & Multi-Role Auth Workflow Design

This is the single most important design area for `diabe-teach`.

1. **Closing the Session-Binding Security Gap (Critical):**
   - Verified in `src/application/use-cases/get-game-session-state.use-case.ts:20-33` and `src/application/use-cases/transition-session-phase.use-case.ts:47-70`: the use cases do **not** verify `verifiedCapability.sessionId === command.sessionId`; that check is currently duplicated across the 12 session-scoped HTTP handlers.
   - **Requirement:** Either (a) move `verifiedCapability.sessionId !== command.sessionId` into the shared MCP capability-auth guard **and** consider promoting it into the application use cases for defense-in-depth, so no inbound adapter can ever accidentally omit it.

2. **How Callers Pass Credentials Across Roles:**
   An AI agent driving a full `diabe-teach` workflow (e.g., sign up → register pack → create classroom session → join as 2 learners → transition phases → submit chains → peer vote → instructor adjudicate → assessments → survey → analytics) must switch identities **within a single conversation** (`Account Token` vs `instructor Capability Token` vs `participant A/B Capability Tokens`).

   There are two complementary mechanisms to support cleanly:
   - **Mechanism 1 — Explicit per-tool credential arguments (`accountToken` / `capabilityToken` / `token`):**
     - Works identically across **both** `stdio` and stateless `Streamable HTTP` (Netlify Functions).
     - Allows one agent to act as instructor AND multiple learners in the same session without reconfiguring MCP client headers.
     - **Tradeoff:** JWT strings enter the LLM's tool-call arguments and conversation transcript (acceptable for dev/QA/classroom-agent PoC where tokens are 12h or session-scoped, provided `PinoLogger` never logs raw tool args).
   - **Mechanism 2 — Transport-level credentials (`Authorization` + `x-api-key` HTTP headers on Streamable HTTP; `DIABE_TEACH_API_KEY` / `DIABE_TEACH_ACCOUNT_TOKEN` / `DIABE_TEACH_CAPABILITY_TOKEN` env vars on `stdio`):**
     - Standard MCP practice (`extra.requestInfo?.headers` on Streamable HTTP; `process.env` on `stdio`), keeps credentials out of LLM prompts when a client represents **one fixed role** (e.g., a teacher's Claude Desktop connected with their Account Token).
   - **Recommended Precedence:**
     - **`x-api-key` (platform gate):** Always validated at the transport boundary (HTTP `x-api-key` header on `/mcp`, or trusted local `stdio` process); never passed as an LLM tool argument.
     - **Bearer tokens (`accountToken` / `capabilityToken`):** Accept optional per-call tool input **falling back** to HTTP `Authorization: Bearer ...` header (via `extra.requestInfo.headers`) or `stdio` env var. Always apply the exact same fail-closed verification rules as `auth.middleware.ts:168-238` (never accept a Capability Token as an Account Token or vice versa).
   - **Important Redaction Note:**
     - `sign_up_instructor`, `sign_in_instructor`, `create_game_session`, and `join_game_session` return JWT tokens in their payloads. If an agent should never see raw JWTs (optional hardening for local `stdio`), a `stdio`-only stateful token handle store (returning opaque aliases like `"instructor:sess_1"` instead of raw JWTs) is possible, but **incompatible with stateless Netlify Functions** without external persistence. Keep raw-token return for API parity unless the user explicitly asks for opaque handles.

3. **Input Validation Parity:**
   - Every mutation tool should validate inputs with **Zod** (`inputSchema` on `McpServer.registerTool`) so LLMs receive accurate JSON Schema via `tools/list`, AND optionally run the generated Ajv schema (`requestBodySchemas[operationId]` from `src/adapters/inbound/http/request-schemas.generated.ts`) as a parity check so MCP and HTTP can never drift on OpenAPI 3.1 constraints (including `adjudicateConceptChain`'s discriminated union on `action` and `CurriculumPackInput`'s nested constraints).
   - Fix the two inline-400 handlers' inconsistency in MCP by always throwing/mapping `MalformedRequestBodyError` / `DomainError` to MCP `{ isError: true, content: [{ type: "text", text: JSON.stringify({ code, message, details }) }] }` (never leaking stack traces or MongoDB credentials).

### 4.3 Complete Endpoint-to-MCP-Tool Mapping Table (All 25 Implemented Endpoints)

Naming convention: `snake_case` verb-noun names aligned with OpenAPI `operationId`s (easy for LLMs to discover and select). All tools operate on `diabe-teach`'s closed MongoDB domain, so `openWorldHint: false` on all 25 tools.

| # | Proposed MCP Tool Name | Corresponding HTTP Endpoint (`operationId`) | Auth Required | `readOnlyHint` | `destructiveHint` | `idempotentHint` | Key Inputs / Output Notes |
|---|---|---|---|---|---|---|---|
| 1 | `check_api_health` | `GET /api/health` *(none)* | None | `true` | `false` | `true` | Inputs: `{}`. Output: `{ status: "ok" }`. |
| 2 | `sign_up_instructor` | `POST /api/v1/accounts/sign-up` (`signUpInstructor`) | None (`x-api-key` at transport) | `false` | `false` | `false` | Inputs: `email`, `password` (≥10 chars). Output: `{ accountId, email, accountToken, expiresAt }`. |
| 3 | `sign_in_instructor` | `POST /api/v1/accounts/sign-in` (`signInInstructor`) | None (`x-api-key` at transport) | `false`* | `false` | `false` | Inputs: `email`, `password`. *(Mutates failed-attempt counter / lockout state on wrong password, so `readOnlyHint: false`.)* Output: `{ accountId, email, accountToken, expiresAt }`. |
| 4 | `get_current_instructor_account` | `GET /api/v1/accounts/me` (`getCurrentInstructorAccount`) | `AccountAuth` (required) | `true` | `false` | `true` | Inputs: `accountToken?` (fallback header/env). Output: `{ accountId, email, createdAt }`. |
| 5 | `list_curriculum_packs` | `GET /api/v1/packs` (`listCurriculumPacks`) | None (optional) | `true` | `false` | `true` | Inputs: `includeArchived?` (boolean, default `false`). Output: `{ packs }`. |
| 6 | `validate_curriculum_pack` | `POST /api/v1/packs/validate` (`validateCurriculumPack`) | `AccountAuth` (required) | `true` | `false` | `true` | Inputs: `accountToken?`, `pack` (`CurriculumPackInput`). Pure validation, no DB write. Output: `{ valid, errors, warnings }`. |
| 7 | `register_curriculum_pack` | `POST /api/v1/packs` (`registerCurriculumPack`) | `AccountAuth` (required) | `false` | `false` | `false` | Inputs: `accountToken?`, `pack` (`CurriculumPackInput`). Additive pack/version release. Output: `{ packId, version, warnings }`. |
| 8 | `get_curriculum_pack` | `GET /api/v1/packs/:packId` (`getCurriculumPackById`) | Optional `BearerOrAccountAuth` | `true` | `false` | `true` | Inputs: `packId`, `token?` (Account or Capability Token; answer keys included only for instructor/Account). Output: `{ pack }`. |
| 9 | `get_curriculum_pack_version` | `GET /api/v1/packs/:packId/versions/:version` (`getCurriculumPackVersion`) | Optional `BearerOrAccountAuth` | `true` | `false` | `true` | Inputs: `packId`, `version`, `token?`. Role-aware answer-key redaction. Output: `{ pack }`. |
| 10 | `archive_curriculum_pack` | `POST /api/v1/packs/:packId/archive` (`archiveCurriculumPack`) | `AccountAuth` (required) | `false` | `true` | `false` | Inputs: `packId`, `accountToken?`. Hides non-system pack from default listing (returns 409 if already archived). Output: `{ packId, isArchived, archivedAt, archivedBy }`. |
| 11 | `unarchive_curriculum_pack` | `POST /api/v1/packs/:packId/unarchive` (`unarchiveCurriculumPack`) | `AccountAuth` (required) | `false` | `false` | `false` | Inputs: `packId`, `accountToken?`. Restores archived pack (returns 409 if not archived). Output: `{ packId, isArchived, unarchivedAt, unarchivedBy }`. |
| 12 | `create_game_session` | `POST /api/v1/sessions` (`createGameSession`) | `AccountAuth` required for `classroom`/`study`; none for `solo` | `false` | `false` | `false` | Inputs: `packId`, `mode`, `adjudicationMode`, `timerConfig?`, `seed?`, `creatorDisplayName?`, `includeSurvey?`, `accountToken?`. Output: `{ sessionId, roomCode, instructorToken, participantId, participantToken, state }`. |
| 13 | `join_game_session` | `POST /api/v1/sessions/join` (`joinGameSession`) | None (anonymous) | `false` | `false` | `false` | Inputs: `roomCode`, `displayName?`. Output: `{ sessionId, participantId, participantToken, state }`. |
| 14 | `get_game_session_state` | `GET /api/v1/sessions/:sessionId` (`getGameSessionState`) | `BearerAuth` (instructor or participant, same session) | `true` | `false` | `true` | Inputs: `sessionId`, `capabilityToken?`. Output: `{ state }`. |
| 15 | `transition_session_phase` | `POST /api/v1/sessions/:sessionId/phase` (`transitionSessionPhase`) | `BearerAuth` (**instructor**, same session) | `false` | `false` | `false` | Inputs: `sessionId`, `action` (`"advance"` \| `"jump"`), `targetPhase?`, `seed?`, `capabilityToken?`. Deals fresh boards on Round 1/2 entry. Output: `{ state }`. |
| 16 | `extend_session_phase` | `POST /api/v1/sessions/:sessionId/phase/extend` (`extendSessionPhase`) | `BearerAuth` (**instructor**, same session) | `false` | `false` | `false` | Inputs: `sessionId`, `seconds`, `capabilityToken?`. Extends active timer. Output: `{ state }`. |
| 17 | `end_game_session` | `POST /api/v1/sessions/:sessionId/end` (`endGameSession`) | `BearerAuth` (**instructor**, same session) | `false` | `true` | `false` | Inputs: `sessionId`, `capabilityToken?`. Irreversibly ends session early (`completed`). Output: `{ state }`. |
| 18 | `leave_game_session` | `POST /api/v1/sessions/:sessionId/leave` (`leaveGameSession`) | `BearerAuth` (**participant**, same session) | `false` | `true` | `false` | Inputs: `sessionId`, `capabilityToken?`. Marks participant as left (blocks future submissions/votes). Output: `{ state }`. |
| 19 | `list_round_chains` | `GET /api/v1/sessions/:sessionId/rounds/:roundNumber/chains` (`listRoundChains`) | `BearerAuth` (instructor or participant, same session) | `true` | `false` | `true` | Inputs: `sessionId`, `roundNumber` (`1` \| `2`), `capabilityToken?`. Role/phase-filtered visibility. Output: `{ roundNumber, chains }`. |
| 20 | `submit_concept_chain` | `POST /api/v1/sessions/:sessionId/rounds/:roundNumber/chains` (`submitConceptChain`) | `BearerAuth` (**participant**, same session) | `false` | `false` | `false` | Inputs: `sessionId`, `roundNumber`, `path`, `narrativeExplanation`, `keywordIds?`, `stepRationales?`, `capabilityToken?`. Output: `{ chain }`. |
| 21 | `adjudicate_concept_chain` | `POST /api/v1/sessions/:sessionId/rounds/:roundNumber/chains/:chainId/adjudicate` (`adjudicateConceptChain`) | `BearerAuth` (**participant** for peer votes; **instructor** for rulings/AI eval; same session) | `false` | `false` | `false` | Inputs: `sessionId`, `roundNumber`, `chainId`, `action`, `comment?`, `feedback?`, `qualityScore?`, `capabilityToken?`. Note: `instructor-approve`/`instructor-reject` locks the verdict (`AdjudicationLockedError` on repeat). Output: `{ chain }`. |
| 22 | `get_round_standings` | `GET /api/v1/sessions/:sessionId/rounds/:roundNumber/standings` (`getRoundStandings`) | `BearerAuth` (instructor or participant, same session) | `true` | `false` | `true` | Inputs: `sessionId`, `roundNumber` (`1` \| `2`), `capabilityToken?`. Output: `{ roundNumber, isFinalized, standings }`. |
| 23 | `submit_assessment_attempt` | `POST /api/v1/sessions/:sessionId/assessments/:stage` (`submitAssessmentAttempt`) | `BearerAuth` (**participant**, same session) | `false` | `false` | `false` | Inputs: `sessionId`, `stage` (`"pretest"` \| `"posttest"`), `answers`, `capabilityToken?`. One-shot submission (409 on repeat). Output: pretest summary or posttest report + answer key review. |
| 24 | `submit_perception_survey` | `POST /api/v1/sessions/:sessionId/survey` (`submitPerceptionSurvey`) | `BearerAuth` (**participant**, same session) | `false` | `false` | `false` | Inputs: `sessionId`, `responses`, `comments?`, `capabilityToken?`. One-shot 5-point Likert submission. Output: `{ participantId, recordedItemCount, submittedAt }`. |
| 25 | `get_session_analytics` | `GET /api/v1/sessions/:sessionId/analytics` (`getSessionAnalytics`) | `BearerAuth` (instructor or participant, same session) | `true` | `false` | `true` | Inputs: `sessionId`, `capabilityToken?`. Output: `{ role, participantReport?, cohortSummary }`. |

*Disposition of unimplemented operation:* **`GET /api/v1/sessions/{sessionId}/stream` (`streamGameSessionEvents`, `x-implemented: false`)** should **not** be exposed as an MCP tool — it has no backend implementation, and continuous SSE streams do not fit request-response MCP tool calls or synchronous Netlify Functions. Callers poll via `get_game_session_state` and `list_round_chains` (just as `web/` does).

### 4.4 Testing & Verification Requirements

1. **In-process Vitest MCP Integration Suite (`tests/mcp/*.test.ts`):**
   - Use `InMemoryTransport.createLinkedPair()` + `Client` from `@modelcontextprotocol/client` connected to `createDiabeTeachMcpServer(inMemoryDeps)`.
   - Verify:
     - `tools/list` returns all 25 tools with valid JSON Schema `inputSchema` and expected `ToolAnnotations`.
     - End-to-end gameplay lifecycle across all 25 tools (health → sign-up/sign-in/me → validate/register/list/get/version/archive/unarchive pack → create classroom & solo sessions → join → pretest → transition/extend phases → submit chains → list chains → peer vote → instructor adjudicate → standings → posttest → survey → analytics → leave/end).
     - Security & fail-closed checks: cross-session capability token refused (`ForbiddenRoleError`), cross-kind JWT refused (`AccountAuth` on `BearerAuth` and vice versa), role enforcement (`participant` cannot transition/extend/end; `instructor` cannot submit chain/assessment/survey/leave), `x-api-key` enforcement on HTTP transport, and zero sensitive data in `PinoLogger` output (using an in-memory writable sink).
     - Contract parity test: assert that every implemented `operationId` in `docs/api/openapi.yaml` (all 24) plus `health` has a registered MCP tool (preventing future drift when new API endpoints are added).
2. **Netlify v2 HTTP Handler Tests (`tests/functions/mcp.test.ts`):**
   - Call the `netlify/functions/mcp.ts` default export directly with Web `Request` objects (`POST /mcp` JSON-RPC `initialize`, `tools/list`, `tools/call`; `GET /mcp` → `405`; missing/wrong `x-api-key` → `401`), verifying `afterInvocation` cleanup runs even on errors.
3. **Existing Repo Checks to Keep Green:**
   - `npm run lint:boundaries` (must remain at ≤ 6 baseline violations — 0 new violations).
   - `npm run typecheck` and `npm run lint` (no `console.*` in `src/**` or `netlify/**`).
   - Update the 4 `netlify/functions/*.ts` scan tests (§2.4) to recognize `mcp.ts` as a non-REST MCP endpoint (excluded alongside `health.ts` where appropriate, with its own dedicated contract tests).
4. **Live Smoke Verification with Official `@modelcontextprotocol/inspector`:**
   - Local `stdio`: `npx --yes @modelcontextprotocol/inspector --cli node --import tsx scripts/mcp-stdio.ts --method tools/list`
   - Local Streamable HTTP against `npm run dev:local` / `npm run dev:prototype`: `npx --yes @modelcontextprotocol/inspector --cli --transport http --server-url http://localhost:8888/mcp --method tools/list`

---

## 5. Recommendation & Implementation Checklist

> Everything below is an engineering recommendation built on the sourced facts in Sections 1–4. Confirm the open decisions in §5.3 before coding.

### 5.1 Recommended Architecture

Adopt **Option A (Direct Hexagonal Inbound Adapter)** with **both** transports sharing one server factory:

```text
src/adapters/inbound/mcp/
├── create-mcp-server.ts           # Builds McpServer, registers all 25 tools via domain modules
├── mcp-server.types.ts            # McpServerDependencies (ports only — never AppRuntime)
├── mcp-tool-executor.ts           # Shared wrapper: auth resolution, fail-closed JWT verification,
│                                  # session-binding check, Ajv schema parity check, DomainError → isError: true,
│                                  # structuredContent + JSON text block, safe ID-only logging
├── mcp-auth.ts                    # Extracts & verifies AccountAuth / BearerAuth / BearerOrAccountAuth
│                                  # from tool args, extra.requestInfo.headers, or env defaults
└── tools/
    ├── health.tools.ts            # 1 tool: check_api_health
    ├── account.tools.ts           # 3 tools: sign_up/sign_in/get_current_instructor_account
    ├── pack.tools.ts              # 7 tools: list/validate/register/get/get_version/archive/unarchive
    ├── session.tools.ts           # 7 tools: create/join/get_state/transition/extend/end/leave
    ├── chain.tools.ts             # 4 tools: list_round_chains/submit/adjudicate/get_standings
    └── assessment-analytics.tools.ts # 3 tools: submit_assessment/submit_survey/get_analytics

netlify/functions/mcp.ts           # Stateless Streamable HTTP v2 function (POST /mcp)
                                   # WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
                                   # Enforces x-api-key, passes AppRuntime.getProductionDependencies(),
                                   # calls MongoDevWorkerRelease.afterInvocation in finally block

scripts/mcp-stdio.ts               # Local stdio CLI entrypoint for Claude Desktop / Cursor / IDE agents
                                   # Uses StdioServerTransport + stderr PinoLogger destination
```

**Why this fits `diabe-teach` best:**
- Respects every `.dependency-cruiser.cjs` ring rule (zero outbound/runtime imports inside `src/adapters/inbound/mcp/`).
- Follows ADR-0005 (NPM-first): uses official `@modelcontextprotocol/server` + `zod` (and existing `ajv` + `request-schemas.generated.ts`), zero hand-rolled JSON-RPC or HTTP bridges.
- Works identically as a remote serverless Netlify MCP server (`POST /mcp`) AND a local developer `stdio` MCP server (`npm run mcp:stdio`).
- Prevents double serverless invocations and enables fast, zero-network Vitest integration tests via `InMemoryTransport`.

### 5.2 Concrete Implementation Checklist

1. **Install packages (`package.json`):**
   - Production: `npm install @modelcontextprotocol/server zod` (pin `zod` to the peer range declared by the installed `@modelcontextprotocol/server` 2.x version, e.g. `^4.x` or `^3.25.x`).
   - Dev: `npm install -D @modelcontextprotocol/client` (for `InMemoryTransport` client-side tests).
   - Add npm script `"mcp:stdio": "node --import tsx scripts/mcp-stdio.ts"`.
2. **Defense-in-depth hardening (optional but strongly recommended):**
   - Verify whether `verifiedCapability.sessionId !== command.sessionId` should be moved into (or duplicated inside) the 12 session-scoped Application Use Cases in addition to `mcp-tool-executor.ts`, so no future inbound adapter can bypass session isolation.
3. **Implement `src/adapters/inbound/mcp/`:**
   - `mcp-server.types.ts`, `mcp-auth.ts`, `mcp-tool-executor.ts`.
   - 6 grouped tool registration files covering all 25 endpoints from §4.3 with Zod `inputSchema`, `ToolAnnotations`, `structuredContent` + JSON `text` content block, and `isError: true` error mapping for all `DomainError` subclasses.
   - `create-mcp-server.ts` wiring all 25 tools onto `McpServer`.
4. **Implement transport entrypoints:**
   - `scripts/mcp-stdio.ts`: loads `AppRuntime.loadEnvConfig()`, builds a `stderr`-bound `PinoLogger` (`AppRuntime.buildLogger(config, { destination: process.stderr })`) so `stdout` stays pure JSON-RPC, constructs `ProductionDependencies`, and connects `StdioServerTransport`.
   - `netlify/functions/mcp.ts`: exports `config: Config = { path: "/mcp", method: "POST" }` (or handles non-POST with 405), verifies `x-api-key` using `timingSafeEqual` when `API_KEY` is configured, instantiates a fresh per-request `McpServer` + `WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })`, delegates `request`, and calls `MongoDevWorkerRelease.afterInvocation` in `finally`.
5. **Update existing `netlify/functions/*.ts` scan tests:**
   - Update `tests/adapters/lambda-to-v2-wrapper.test.ts`, `tests/adapters/netlify-toml-redirects.test.ts`, `tests/functions/request-body-schema.test.ts`, and `tests/bruno-collection-drift.test.ts` to account for `netlify/functions/mcp.ts` cleanly.
6. **Add MCP test & drift suites:**
   - `tests/mcp/mcp-server.test.ts` (full `InMemoryTransport` lifecycle, role/token/cross-session security, error sanitization, `PinoLogger` redaction).
   - `tests/mcp/mcp-openapi-parity.test.ts` (asserts 1-to-1 coverage of all 24 implemented `openapi.yaml` operations + `health`).
   - `tests/functions/mcp.test.ts` (Netlify v2 `Request`/`Response`, `x-api-key`, 405 on GET, `afterInvocation` release).
7. **Update documentation:**
   - Document the MCP adapter in `docs/agents/api-architecture.md` (and fix the stale "21 endpoints" count in Section 9 to 25), and add an ADR (e.g. `docs/adr/0009-mcp-inbound-adapter.md`) recording the transport, auth, and tool-contract decisions.
8. **Verify end-to-end:**
   - Run `npm run typecheck`, `npm run lint`, `npm run lint:boundaries`, `npx vitest run --no-file-parallelism`.
   - Smoke-test both `stdio` and `POST http://localhost:8888/mcp` (under `npm run dev:local`) using `npx --yes @modelcontextprotocol/inspector --cli`.

### 5.3 Open Decisions for User Confirmation Before Implementation

1. **Transports to ship first:** Do we want **both** remote Streamable HTTP (`netlify/functions/mcp.ts` at `POST /mcp`) **and** local `stdio` (`scripts/mcp-stdio.ts`), or start with one of them?
2. **Token passing strategy:** Confirm whether per-tool optional `accountToken` / `capabilityToken` arguments (with HTTP `Authorization` header / `stdio` env var fallback) is desired so a single AI agent can play both instructor and multiple learners in one conversation, or whether the MCP server should be strictly single-identity via transport headers/env only.
3. **Auth model for remote `/mcp`:** For the PoC on Netlify, is `x-api-key` + existing `AccountToken`/`CapabilityToken` JWTs sufficient, or do we need full MCP OAuth 2.1 Protected Resource Metadata (`/.well-known/oauth-protected-resource`) for consumer MCP hosts (like Claude.ai web remote connectors)?
4. **SDK version pin:** Confirm using the official TypeScript SDK **v2** (`@modelcontextprotocol/server` + `@modelcontextprotocol/client` + `zod`) rather than maintenance-mode v1 (`@modelcontextprotocol/sdk`).
5. **Tool granularity:** Confirm exposing a **1-to-1 mapping of all 25 endpoints** (as requested) vs also adding higher-level workflow tools or MCP Resources (e.g., `pack://{packId}`, `session://{sessionId}`) later.

---

## Sources

### Repository Primary Sources
- `docs/api/openapi.yaml` (lines 33–1436, OpenAPI 3.1.0 contract)
- `netlify/functions/*.ts` (all 25 top-level Netlify Functions v2 route entrypoints)
- `netlify/functions/{accounts,packs,sessions}/*.ts` and `netlify/functions/health.ts`
- `src/adapters/inbound/http/middy/api-handler.ts`, `auth.middleware.ts`, `domain-error.middleware.ts`, `request-body-schema.middleware.ts`
- `src/adapters/inbound/http/lambda-to-v2-wrapper.ts`
- `src/adapters/outbound/pino-logger.ts`, `mongo-dev-worker-release.ts`, `token-kinds.ts`
- `src/application/use-cases/*.use-case.ts` (including `create-game-session.use-case.ts`, `adjudicate-concept-chain.use-case.ts`, `get-game-session-state.use-case.ts`, `transition-session-phase.use-case.ts`)
- `src/app-runtime.ts`, `src/app-runtime.types.ts`
- `scripts/generate-request-schemas.ts`, `scripts/start-dev-with-mongodb.ts`
- `.dependency-cruiser.cjs`, `netlify.toml`, `package.json`, `tsconfig.json`
- `docs/agents/api-architecture.md`, `docs/adr/0004-openapi-security-handlers-and-jwt-verification.md`, `docs/adr/0005-npm-first-dependency-policy-and-middy-middleware-selection.md`, `docs/adr/0007-instructor-accounts-and-shared-pack-library.md`
- `tests/adapters/lambda-to-v2-wrapper.test.ts`, `tests/adapters/netlify-toml-redirects.test.ts`, `tests/functions/request-body-schema.test.ts`, `tests/bruno-collection-drift.test.ts`

### External Primary Sources
- Model Context Protocol Specification (tools, transports, authorization, versioning `2026-07-28`): [modelcontextprotocol.io](https://modelcontextprotocol.io/specification/)
- Official MCP TypeScript SDK (`@modelcontextprotocol/server`, `@modelcontextprotocol/client`, `@modelcontextprotocol/sdk`): [github.com/modelcontextprotocol/typescript-sdk](https://github.com/modelcontextprotocol/typescript-sdk), [docs/migration/upgrade-to-v2.md](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/migration/upgrade-to-v2.md), [docs/migration/support-2026-07-28.md](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/migration/support-2026-07-28.md)
- Official MCP Inspector (`@modelcontextprotocol/inspector`): [github.com/modelcontextprotocol/inspector](https://github.com/modelcontextprotocol/inspector)
- Netlify Functions v2 & Remote MCP Server Documentation: [docs.netlify.com](https://docs.netlify.com/)
- OpenAPI-to-MCP npm packages evaluated: `openapi-mcp-generator` ([npmjs.com](https://www.npmjs.com/package/openapi-mcp-generator)), `@ivotoby/openapi-mcp-server` ([npmjs.com](https://www.npmjs.com/package/@ivotoby/openapi-mcp-server))
