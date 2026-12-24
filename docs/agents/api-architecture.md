# API Architecture: Hexagonal DDD on Netlify Functions v2

How the backend is built **today**. Read this before designing, implementing or reviewing API routes, domain logic, ports/adapters or deployment.

Checked against the code at commit `b8ef47c` (2026-11-19; the last code change is `bcab708`, api-hardening 01). Source and tests win over this page: if they disagree, trust the code and fix this page.

Decision records: ADR-0001 (subject-agnostic packs), ADR-0002 (hexagonal layers, Netlify, MongoDB), ADR-0004 (fail-closed bearer tokens, JWT), ADR-0005 (npm-first, middy), ADR-0006 (pack lifecycle), ADR-0007 (Instructor Accounts, Account Token, Pack Version pinning), ADR-0008 (Simple 3-layer DDD React + Vite frontend under `web/src/{domain,api,features}`), ADR-0009 (MCP inbound adapter), ADR-0010 (PostgreSQL adapter beside MongoDB, `DATABASE_PROVIDER`), ADR-0011 (Instructor Accounts created only after an emailed code). ADR-0002 and ADR-0004 also describe an `OpenApiHttpApp` router and a single `api.ts` entrypoint that commit `3c5f131` removed; see the "Superseded in part" note at the top of each.

**There is no central router.** There is no `OpenApiHttpApp`, no `openapi-backend`, no `src/adapters/inbound/http/create-app.ts`, no `netlify/functions/api.ts`, no `BaseHttpHandler`, and no SSE stream route. `docs/api/openapi.yaml` is the API contract, but nothing reads it at runtime.

## 1. Layout

```
src/
├── app-runtime.ts            AppRuntime: env config + warm-cached production wiring (composition root)
├── app-runtime.types.ts      RuntimeEnvConfig, ProductionDependencies
├── domain/                   Aggregates, value objects, DomainError subclasses (pure)
│   ├── curriculum-pack/      CurriculumPack, PackId, DIABE_TEACH_PACK
│   ├── game-session/         GameSession, ConceptChain, BoardDealer, RoomCode, SessionId
│   ├── instructor-account/   InstructorAccount, AccountEmail, AccountPasswordPolicy
│   ├── pending-sign-up/      PendingSignUp, SignUpCode (ADR-0011)
│   └── errors/               domain-errors.ts (+ .types.ts)
├── application/
│   ├── ports/
│   │   ├── inbound/*.port.ts            use-case command/result contracts; HTTP routes and MCP tools call these
│   │   └── outbound/*.port.ts           what outbound adapters implement (clock, tokens, logger, ...)
│   │       └── persistence/*.port.ts    the four repositories (a mongo/ and a postgres/ implementation each)
│   ├── use-cases/*.use-case.ts
│   ├── services/             SessionPackLoader, GameSessionUpdateRetrier, pack validator
│   └── dtos/                 *.dto.ts contracts + projector classes (role-aware redaction)
├── adapters/
│   ├── inbound/http/
│   │   ├── middy/            createApiHandler (api-handler.ts) + its four middlewares
│   │   ├── lambda-to-v2-wrapper.ts   wrapLambdaHandler(handler, config): Netlify v2 Request <-> Lambda event/result
│   │   ├── request-logger.ts         requestLoggerOf(event): per-invocation child logger (defaults to SilentLogger)
│   │   └── json-object-body.ts       readJsonObjectBody / readOptionalJsonObjectBody
│   └── outbound/             Mongo (mongoose) + in-memory repositories, token adapters,
│       │                     clock, id/seed generators, argon2 hasher, YAML env loader,
│       │                     PinoLogger + MongoCredentialStripper
│       ├── email/            EmailSenderPort adapters: ResendEmailSender, OutboxEmailSender,
│       │                     FakeEmailSender, UnconfiguredEmailSender (transactional-email);
│       │                     ConceptChainSignUpCodeEmailTemplate (SignUpCodeEmailTemplatePort)
│       └── postgres/         Drizzle schema.ts, Postgres*Repository, PostgresConnectionManager,
│                             PostgresSystemPackSeeder, PostgresCredentialStripper (ADR-0010)
drizzle/migrations/           SQL migrations generated from schema.ts (`npm run db:generate`), committed
netlify/functions/
├── <route>.ts                One per route: declares `config` (path + method), default-exports wrapLambdaHandler(lambdaHandler, config)
├── packs/<route>.ts          Handler implementations for pack routes
├── sessions/<route>.ts       Handler implementations for session routes
├── accounts/<route>.ts       Handler implementations for account routes
├── delete-expired-sign-ups.ts  Scheduled function (`config.schedule: "@daily"`, no path or method, so no HTTP route)
└── health.ts                 GET /api/health (no middleware)
```

### Dependency rule (enforced by `npm run lint:boundaries`, `.dependency-cruiser.cjs`)

- `src/domain/` imports only `src/domain/` (no npm packages, no `node:*`). Time and randomness come in as values or ports.
- `src/application/` imports only `src/application/` and `src/domain/`.
- `src/adapters/inbound/` and `src/adapters/outbound/` never import each other.
- `src/adapters/outbound/` and `src/application/ports/outbound/` never import `src/application/ports/inbound/` (rules `outbound-adapters-never-import-inbound-ports`, `outbound-ports-never-import-inbound-ports`): the dependency runs inbound → outbound only. Inbound ports may import outbound ports (their `…Dependencies` interfaces list the repositories, clock and tokens a use case needs).
- `mongodb` / `mongoose` and `mongo-client-singleton` only inside `src/adapters/outbound/mongo/` (rule `mongodb-isolated-to-mongo-adapter`).
- `drizzle-orm`, `drizzle-kit`, `pg`, `pg-pool`, `@neondatabase/serverless`, `@electric-sql/pglite`, `@netlify/database` and `@netlify/database-dev` only inside `src/adapters/outbound/postgres/` (rule `postgres-isolated-to-postgres-adapter`). `tests/`, `scripts/` and `drizzle.config.ts` are not cruised.
- Nothing under `src/domain|application|adapters` imports `src/app-runtime*`.
- `@netlify/functions` only under `netlify/functions/`, never `src/`.
- No circular imports.

The composition roots are `src/app-runtime.ts`, the handler files under `netlify/functions/`, and test harnesses. They are the only places that wire inbound and outbound adapters together.

### Classes and contract files

- Domain aggregates/value objects, use cases, projectors, application services and outbound adapters are classes (`CurriculumPack`, `GameSession`, `InstructorAccount`, `*UseCase`, `Mongo*Repository`, `Postgres*Repository`, `InMemory*Repository`, `Hmac*TokenAdapter`, `AppRuntime`, ...).
- The HTTP side is **not** class-based: route handlers are factory functions (`create<Route>Handler(deps?)`) and middlewares are functions returning middy `MiddlewareObj`s.
- Keep `interface`/`type` contracts in their own files in domain, application and outbound: `*.types.ts`, `application/ports/{inbound,outbound,outbound/persistence}/*.port.ts`, `application/dtos/*.dto.ts`, `adapters/outbound/*.types.ts`. Known exceptions: middleware option types live in the middleware file (`auth.middleware.ts`), and some handlers declare their `*HandlerDependencies` interface inline.

## 2. Domain and application

- **Aggregates**: `GameSession` (participants, rounds, chains, verdicts, assessments, survey, phase state machine, pinned `packVersion`), `CurriculumPack` (identified by `PackId` + `version`; system/archived flags, `createdBy`), `InstructorAccount` (email, password hash, sign-in lock), `PendingSignUp` (a sign-up waiting for its emailed 8-character code; ADR-0011).
- Domain code returns values or throws `DomainError` subclasses (`src/domain/errors/domain-errors.ts`), never HTTP status codes.
- **Outbound ports** (`src/application/ports/outbound/`; the three repositories in `outbound/persistence/`): `CurriculumPackRepositoryPort`, `GameSessionRepositoryPort`, `InstructorAccountRepositoryPort`, `PendingSignUpRepositoryPort`, `SignUpCodeSourcePort` / `SignUpCodeCipherPort`, `EmailSenderPort`, `SignUpCodeEmailTemplatePort`, `CapabilityTokenPort` / `CapabilityTokenSignerPort`, `AccountTokenSignerPort` / `AccountTokenVerifierPort`, `PasswordHasherPort`, `ClockPort`, `WriteConflictBackoffPort`, `IdGeneratorPort`, `SeededRandomPort` / `BoardSeedGeneratorPort`, `LoggerPort`. There is no narrative-adjudicator or event-publisher port.
- **Role-aware projection**: `curriculum-pack-projector.ts` and `public-session-state-projector.ts` strip answers (`correctIndex`, `explanation`) and private state unless the caller's token allows it. Never mutate the aggregate to hide fields.
- **Pack Version pinning** (ADR-0007): sessions store `packVersion`; `SessionPackLoader` loads the pinned version and falls back to the latest one for old sessions.

## 3. HTTP: one Netlify function per route, one shared middy chain

### Routing

- Every route has its own Netlify Functions v2 file at `netlify/functions/<route>.ts`. It re-exports `lambdaHandler` and `create<Route>Handler` from `packs/`, `sessions/` or `accounts/`, declares `export const config: Config = { path, method }` once, and ends with `export default wrapLambdaHandler(lambdaHandler, config);`.
- **Route parameters** come from one place: `wrapLambdaHandler` matches the request URL against `config.path` with `path-to-regexp` and fills `event.pathParameters`; `context.params` is only a cross-check and fallback. This matters because `netlify dev` retries any 403 or 404 response as `<path>.html`, `<path>.htm`, `<path>/index.html` and `<path>/index.htm`, and the retry reaches the same function with empty or suffixed `context.params` (api-hardening 03). The wrapper strips those suffixes from `/api/` paths, so a retry gets the same parameters and the same answer.
- **No route depends on a `netlify.toml` redirect.** Every `/api/v1` route (packs, sessions, accounts) routes only by its own `config.path` + `method`. A forced `[[redirects]]` entry matches every method and sends all of them to one function, so it broke shared paths twice: the pack redirects were removed in teacher-login ticket 05 (`8a1e968`), the chains-path one in list-round-chains ticket 01 (`def5537`), and the remaining session and account redirects in api-completion ticket 10. `tests/adapters/netlify-toml-redirects.test.ts` fails if an `/api/v1` redirect is added back, and checks that no two route files declare the same method + path. Literal segments and parameters coexist (`POST /api/v1/sessions/join` vs `GET /api/v1/sessions/:sessionId`), and so do two methods on one path (`GET`/`POST /api/v1/packs`, `GET`/`POST .../rounds/:roundNumber/chains`). An undocumented path or method, such as `/api/v1/packs/register`, gets 404 or 405 from Netlify.
- `docs/api/openapi.yaml` is the contract that clients and the `claudPoc` drift tests check against. Keep it in step by hand when you add or change a route.

### Handler shape

Each implementation file (`netlify/functions/<area>/<route>.ts`) follows the same pattern:

1. `create<Route>Handler(dependencies?)` merges `AppRuntime.getProductionDependencies()` with the overrides (or uses the overrides as they are), and builds the use case from those ports.
2. A `rawHandler(event: AuthenticatedEvent)` reads `event.pathParameters`, `event.queryStringParameters`, the already-parsed `event.body`, and `event.auth` (Capability Token) or `event.account` (Account Token). It calls the use case and returns an `APIGatewayProxyResult`.
3. It returns `createApiHandler(rawHandler, authOptions)`.
4. The file ends with `export const lambdaHandler = create<Route>Handler();`. The route file (`netlify/functions/<route>.ts`) wraps it with `wrapLambdaHandler(lambdaHandler, config)`, which turns the Netlify v2 `Request` into a Lambda-style event (route parameters matched from the URL against `config.path`) and turns the result back into a `Response`.

### `createApiHandler` (`src/adapters/inbound/http/middy/api-handler.ts`)

Every `/api/v1` route uses this one middy chain. `before` steps run in this order; `onError` steps run in reverse:

1. **`authMiddleware`** (`auth.middleware.ts`): checks `x-api-key` with a timing-safe compare when `apiKey` / `requireApiKey` is set. Then it checks the bearer token for the route's `bearerScheme`:
   - `BearerAuth` (the default) takes a **Capability Token** and sets `event.auth`;
   - `AccountAuth` takes an **Account Token** and sets `event.account`;
   - `BearerOrAccountAuth` (only the two pack reads) takes either kind, sets whichever verified, and refuses a token that verifies as neither; the use case decides what each caller sees (answer keys for an instructor or an Account Token);
   - `none` (sign-up, sign-up verify, sign-up resend, sign-in) ignores the `Authorization` header.

   A token that is present but malformed, invalid, expired or of the wrong kind is a 401 (fail closed). With `tokenRequired: true`, a missing token is a 401 **before the body is read**.
2. **`requestSizeLimitMiddleware`** (`request-size-limit.middleware.ts`): a raw body over 256 KB (`MAX_REQUEST_BODY_BYTES`, counted in bytes, not characters) is a 413 `PAYLOAD_TOO_LARGE`, before anything parses it. Auth runs first, so a caller without a required token still gets 401.
3. **`jsonObjectBodyMiddleware`**: `@middy/http-json-body-parser`, then "must be a JSON object". Malformed JSON, a missing JSON content type, or an array/string/number/null body is a 400 `INVALID_REQUEST_BODY`. An empty body is left as `undefined`.
4. **`domainErrorMiddleware`** (onError): maps each `DomainError` subclass to its status (400/401/403/404/409/413/422/423/429/503; `EmailDeliveryFailedError` and its `EmailNotConfiguredError` → 503 `EMAIL_NOT_SENT`) with body `{ code, message, details? }` (`ApiErrorResponse`). **When you add a new `DomainError`, add it here**, or it falls through to 500.
5. **`unexpectedErrorMiddleware`** (onError, last): any other error is a 500 `{ code: "INTERNAL_ERROR", message: "An unexpected error occurred." }`. The stack is only logged, never sent.

### Two token kinds (ADR-0007)

- **Capability Token**: per Game Session (`role`, `sessionId`, `participantId`). Issued by create/join session. Used for everything inside a running game.
- **Account Token**: an Instructor Account, valid 12 hours. Issued by sign-up verify (`POST /api/v1/accounts/sign-up/verify`, ADR-0011) and sign-in; sign-up itself only emails a code. Needed to start a classroom or study Game Session and for every pack write (validate, register, archive, unarchive).
- Both are HS256 JWTs signed with `jose` (`HmacCapabilityTokenAdapter`, `HmacAccountTokenAdapter`). They use separate secrets (`CAPABILITY_TOKEN_SECRET`, `ACCOUNT_TOKEN_SECRET`) and carry a `kind` claim (`src/adapters/outbound/token-kinds.ts`), so one kind is never accepted as the other. Without a secret, `AppRuntime` falls back to in-memory fake token adapters (local development only).

## 4. Composition root and persistence

- `AppRuntime` (`src/app-runtime.ts`) is a static class:
  - `loadEnvConfig` reads env vars, falling back to `.env.dev.yaml` through `EnvYamlConfigLoader`: `DATABASE_PROVIDER` (`database.provider`; `mongo` or `postgres`, default `mongo`), `DATABASE_URL` then `NETLIFY_DB_URL` (`postgres.url`; read only for `postgres`, required then), `MONGODB_URI`, `MONGODB_DB_NAME`, `CAPABILITY_TOKEN_SECRET`, `ACCOUNT_TOKEN_SECRET`, `SIGN_UP_CODE_SECRET` (`auth.sign_up_code_secret`; under `netlify dev` a public dev-only value when unset, see §8), `API_KEY`, `LOG_LEVEL` (`logging.level`), `LOG_PRETTY` (`logging.pretty`), `EMAIL_PROVIDER`, `RESEND_API_KEY`, `EMAIL_FROM`, `SIGN_UP_EMAIL_VERIFICATION` (env only, no YAML key), `TURNSTILE_SECRET_KEY` (env only);
  - `buildProductionDependencies` wires the Mongo or the Postgres repositories (by `DATABASE_PROVIDER`), the sign-up code source (`CryptoSignUpCodeSource`) and cipher (`HmacAesSignUpCodeCipher`, or `UnconfiguredSignUpCodeCipher` without a secret), token adapters, clock, write-conflict backoff (`TimerWriteConflictBackoff`), seed/random, argon2 hasher, id generator, `PinoLogger` (`buildLogger`) and the `emailSender` (by `EMAIL_PROVIDER`, see below);
  - `getProductionDependencies` caches that wiring per warm container;
  - `setProductionDependencies` lets tests swap it.
- Many `ProductionDependencies` fields are optional, and handlers force them with `!`. A missing dependency therefore fails at runtime, not at compile time (environment backlog, 2026-11-19).
- Each store's adapter has its own folder: `src/adapters/outbound/mongo/` and `src/adapters/outbound/postgres/`. Store-neutral adapters (clock, tokens, logger, YAML config loader, in-memory repositories, `pack-version-order`) stay in `src/adapters/outbound/`.
- MongoDB goes through mongoose (`src/adapters/outbound/mongo/*.schema.ts`), with `MongoConnectionManager` in `mongo/mongo-client-singleton.ts` caching the connection.
- `DATABASE_PROVIDER` (`mongo` by default, or `postgres` with `DATABASE_URL` / `NETLIFY_DB_URL`) picks the store behind the four repositories (packs, sessions, accounts, Pending Sign-ups); nothing else differs. With `postgres`, `AppRuntime` builds `Postgres*Repository` (one of each per runtime; no MongoDB connection) over `PostgresConnectionManager` (`src/adapters/outbound/postgres/`), which caches one Drizzle database and `pg` Pool per URL and is the one place the driver is chosen. Repositories take a function returning the current database, so they survive a pool being ended and reopened. Under `netlify dev` the pool has one connection, and `PostgresDevWorkerRelease` ends it after each invocation, like the Mongo release. `PostgresCredentialStripper` cleans logged errors, and `postgresUrl`, `databaseUrl` and `url` are redacted keys.
- Email: `EmailSenderPort.send({ to, subject, text, html })` (`src/application/ports/outbound/email-sender.port.ts`) returns `{ messageId }`; every failure rejects with `EmailDeliveryFailedError` (code `EMAIL_NOT_SENT`, `src/application/errors/email-errors.ts`). `AppRuntime` picks the sender: under `netlify dev` always `OutboxEmailSender`, which appends one JSON line per message to `.netlify/dev-outbox.jsonl` (git-ignored) and sends nothing (and there every sign-up code is `88888888`, `DEV_ONLY_SIGN_UP_CODE`, so a developer types it without opening the outbox; a deployed site always uses `CryptoSignUpCodeSource`); otherwise `EMAIL_PROVIDER=resend` builds `ResendEmailSender` (the `resend` package, 10 s timeout, logs only `messageId`, `outcome` and Resend's error name) and needs `RESEND_API_KEY` and `EMAIL_FROM`; no `EMAIL_PROVIDER` gives `UnconfiguredEmailSender`, whose sends reject with `EmailNotConfiguredError` (fail closed); sign-up and resend then answer 503 `EMAIL_NOT_SENT`, the same as a refused or timed-out send. An unknown provider, or `resend` without its settings, is a startup error. Tests use `FakeEmailSender` (in memory, `failing` toggle).
- Pending Sign-ups (ADR-0011): `PendingSignUpRepositoryPort` (`findByEmail`, `create`, version-guarded `update`, `delete`, `deleteExpired(now)` returning the count) on in-memory, Mongo (`pending_sign_ups` collection, unique `email`, TTL index on `expiresAt` with `expireAfterSeconds: 0`) and Postgres (`pending_sign_ups` table, `email` primary key, `sent_at timestamptz[]`, index on `expires_at`). The code is stored only as an HMAC-SHA-256 (`SIGN_UP_CODE_SECRET`, constant-time compare) and an AES-256-GCM ciphertext (key from the same secret via HKDF).
- **Daily cleanup of expired sign-ups**: `netlify/functions/delete-expired-sign-ups.ts` is a Netlify scheduled function (`config = { schedule: "@daily" }`, midnight UTC; Netlify posts it a `{ next_run }` body it ignores). It has no `path`, so it is never an HTTP route, and it is not wrapped by `wrapLambdaHandler` (no middy chain, no API key); `tests/adapters/netlify-toml-redirects.test.ts` names it as the only scheduled function and checks it declares no path or method. It runs `DeleteExpiredSignUpsUseCase` through `AppRuntime` (so on the store `DATABASE_PROVIDER` picks), which calls `deleteExpired(clock.now())` to delete every Pending Sign-up whose `expiresAt` (30 days after it started) has passed, then runs `AppRuntime.invocationOptions.afterInvocation` to release dev connections. It logs only `"expired sign-ups deleted"` with `count`, never an email. On MongoDB the TTL index also deletes expired documents by itself (MongoDB's TTL monitor runs about once a minute), so the function mostly finds nothing there; PostgreSQL has no TTL and relies on the function. Code paths treat an expired Pending Sign-up as gone either way (`isOver(now)`), so a sign-up between expiry and the next cleanup sees "not found". The in-memory test MongoDB runs with `ttlMonitorEnabled=false`, because tests pin time with fixed clocks. Under `netlify dev` the function is not run on its schedule; invoke it with `netlify functions:invoke delete-expired-sign-ups`.
- Postgres schema (ADR-0010): `src/adapters/outbound/postgres/schema.ts`, 23 tables, plain columns (no JSONB), `text` ids, `timestamptz`, enums for closed unions, a `position` column wherever list order is observable, `text[]` for short plain-string lists, `has_*` flags or a nullable count (`pack_versions.calibration_board_row_count`) for absent vs empty. Name every column explicitly in `snake_case`. Child tables cascade to their own aggregate's parent only; there are no foreign keys between sessions, packs and accounts. Lookups by a value containing a NUL byte return "not found" without querying (Postgres `text` rejects `\u0000`). Drizzle is pinned at `1.0.0-rc.6`; adapters take the generic `PostgresDatabase` type and use the query builder.
- Changing the Postgres schema: edit `schema.ts`, run `npm run db:generate -- --name <what>` (needs no database), and commit the new folder in `drizzle/migrations/`. `npm run db:migrate` (`scripts/migrate-postgres.ts`) applies that folder and adds the System Pack to the Postgres at `DATABASE_URL_UNPOOLED` or `DATABASE_URL` (read from `.env.local` when present); it is idempotent and never prints the connection string. `npm run db:reset` (`scripts/reset-postgres.ts`) wipes that database instead (drops every table, view, sequence and enum type in `public`, and the `drizzle` schema with its migration record, but keeps the `public` schema so its grants and default privileges survive), then runs the same migrate-and-seed step; it changes nothing unless `--confirm <host>` names the exact host of the connection string (run it once without to see the host), and a `DATABASE_URL_UNPOOLED` set in the shell wins over `.env.local`, which is how it targets production. Run it as the role that owns the tables (on Neon `neondb_owner`), not a limited app role such as production's `diabe_app_prod`, which may not drop them. There is no undo.
- Neon: the repo is linked to a Neon project (`neon.ts`, `@neon/config`, `@neon/env`; `.neon` and `.env.local` are git-ignored). `neon checkout <branch>` swaps `.env.local` to that branch's credentials; new branches expire after 7 days (`neon.ts`). To run the app on Neon locally: `npm run db:migrate`, then `netlify dev` with `.env.local` loaded and `DATABASE_PROVIDER=postgres`. Tests and `dev:local:postgres` apply the folder with Drizzle's migrator. The deployed build step (`drizzle-kit migrate` only when `DATABASE_PROVIDER=postgres`) and the deployed driver are postgres-adapter tickets 08 and 01, not built yet: until then Postgres runs locally and in tests only.
- Postgres sessions save in one transaction whose first statement is the version-guarded header `UPDATE`, then write only the rows that changed since load. The baseline is a per-repository-instance `WeakMap`, which is why `AppRuntime` builds one repository of each kind per runtime; a session with no baseline is rewritten whole.
- The System Pack on Postgres comes from `PostgresSystemPackSeeder` (idempotent `INSERT ... ON CONFLICT DO NOTHING`, never overwrites a stored version), run after the migrations.
- Game Sessions use optimistic concurrency: a `version` field, and a conditional update on `{ _id, version }` that stores `version + 1`. A conflict throws `ConcurrentUpdateConflictError`, which `GameSessionUpdateRetrier` retries up to `MAX_ATTEMPTS` (10) attempts in total, waiting an exponential, fully jittered backoff (base 20 ms, cap 500 ms) through `WriteConflictBackoffPort` before each retry. Handlers built with test dependencies and no backoff retry at once; tests inject `FakeWriteConflictBackoff`.
- Pack versions are stored under `_id` `<packId>@<version>`; the latest version is picked with `semver`.
- `netlify.toml`: functions directory `netlify/functions`, esbuild, `external_node_modules = ["mongoose", "mongodb", "@node-rs/argon2"]`; `[dev]` port 8888.

## 5. How to add a route

1. **Domain**: add the behaviour to the aggregate. Add any new error as a `DomainError` subclass in `domain-errors.ts`.
2. **Application**: add the command/result contract in `src/application/ports/inbound/<name>.port.ts`, and the use case class in `src/application/use-cases/<name>.use-case.ts`. It depends only on ports.
3. **Outbound**: if the use case needs a new port method, implement it in **all three** adapters (in-memory, Mongo and Postgres), and extend the matching repository contract suite in `tests/adapters/`, which runs against all three (ADR-0010). If the method needs new data on Postgres, change `schema.ts` and generate a migration (`npm run db:generate`).
4. **Handler**: create `netlify/functions/<area>/<route>.ts` following the handler shape above. Choose `bearerScheme` (`BearerAuth` / `AccountAuth` / `BearerOrAccountAuth` / `none`) and set `tokenRequired: true` if the route must refuse anonymous callers.
5. **Entrypoint**: create `netlify/functions/<route>.ts` that re-exports `lambdaHandler` and `create<Route>Handler`, declares `config = { path, method }`, and ends with `export default wrapLambdaHandler(lambdaHandler, config);` (a test checks every route file does this). **Do not add a `netlify.toml` redirect** (a test refuses any `/api/v1` redirect).
6. **Errors**: map any new `DomainError` in `domainErrorMiddleware`.
7. **Contract**: add the operation, schemas and error codes to `docs/api/openapi.yaml`.
8. **Wiring**: if you add a new adapter, wire it in `AppRuntime.buildProductionDependencies` (and its type in `app-runtime.types.ts`).
9. **Tests**: write handler tests and, if the feature is user-visible, a BDD scenario (see below). Run `npx eslint --fix` on the files you changed.

## 6. Test seams

- **Handler tests** (`tests/functions/*.test.ts`, vitest): import `create<Route>Handler` from `netlify/functions/<area>/<route>.js`, pass in-memory repositories and token adapters, and call `handler(event, {})` with a Lambda-style event (`pathParameters`, `headers`, `body` as a string). They need no network and no Netlify CLI. `tests/functions/support/signed-in-teacher.ts` gives you an Account Token. `tests/middy-middlewares.test.ts` and `tests/functions/bad-request-body.test.ts` cover the shared chain.
- **Repository contract suites** (`tests/adapters/*.contract.test.ts`): one suite runs against the in-memory, the Mongo and the Postgres adapter (in-memory MongoDB via `tests/integration/support/mongo-test-server.ts`; in-memory Postgres via `tests/integration/support/postgres-test-server.ts`, migrations applied, tables truncated between tests). Postgres-only behaviour (unique-violation mapping, rows written by a diff save, System Pack seeding) is tested through the repository in `tests/adapters/postgres-*.test.ts`. They cover curriculum packs, game sessions, instructor accounts and Pending Sign-ups.
- **Real Postgres (opt-in)**: the Postgres registrations above run on Netlify's in-memory Postgres (`tests/integration/support/postgres-test-server.ts`), which is one session shared by every connection, so concurrent writers never contend for a row lock there. `npm run test:postgres:real` (sets `POSTGRES_REAL_TEST=1`; needs Docker running) reruns the instructor account and Pending Sign-up contracts and the classroom stampede (`tests/chaos/real-postgres-stampede.test.ts`) against a throwaway `postgres` container started by `@testcontainers/postgresql` on a random port with a per-run random password, then removes it. Without the flag those cases are skipped. Details in `tests/integration/support/real-postgres-test-server.ts`.
- **Domain tests** (`tests/domain/`): pure aggregate behaviour.
- **BDD** (`tests/integration/features/*.feature`, cucumber): real HTTP against a running dev server (`http://localhost:8888`, or `NETLIFY_DEV_URL`).

## 7. Commands

- `npm run dev:local`: Netlify dev with an in-memory MongoDB. **Wait for the line `DEV READY http://localhost:8888`** before sending requests or running BDD; port 8888 can answer 404 before the functions have loaded. Everything the server and functions print also goes to `.netlify/dev-local.log` (emptied at each start). Every route passes `AppRuntime.invocationOptions` to `wrapLambdaHandler`: under `netlify dev` each invocation runs in a worker thread that netlify-cli never terminates, so the Mongo connections are closed after each invocation to let it exit (otherwise every request leaked a thread and its connections until the server stalled).
- `npm run test:bdd`: runs the features one at a time, each in its own cucumber process, against the running dev server. It waits up to 60s for the server, checks `GET /api/health` before each feature (stopping the run if it fails), and kills a feature that runs past 5 minutes (`BDD_FEATURE_TIMEOUT_MS`), pointing at `.netlify/dev-local.log`. Run a single feature with `npm run test:bdd -- tests/integration/features/<name>.feature`. `npm run test:bdd:mongodb` is the same with `BDD_USE_MONGODB=true`.
- `npm run dev:prototype`: the same server with the x-api-key check off (`DEV_DISABLE_API_KEY=true`, honoured by `AppRuntime.loadEnvConfig` only when `NETLIFY_DEV=true`). It serves the Concept Chain prototype from the repo root on the same origin: http://localhost:8888/claudPoc/concept-chain/login.html. Its pages call the account and pack routes and never hold the API key. Don't run BDD against it; stop it with `npm run dev:local:stop`.
- `npm run dev:local:postgres`: the same server on Postgres (postgres-adapter 07). It starts Netlify's in-memory Postgres (`@netlify/database-dev`), applies `drizzle/migrations/`, adds the System Pack, and runs `netlify dev` with `DATABASE_PROVIDER=postgres`. That Postgres is one PGlite session shared by every connection, so `DATABASE_URL` points at a relay in the script that admits one client connection at a time (each invocation holds one connection and closes it when done). Same `DEV READY` line and log file. "test:bdd:postgres" is just `npm run test:bdd` against it. Stop it with `npm run dev:local:stop`.
- `npm run dev:local:web`: builds `web/` and runs `dev:local` with `--dir web/dist` and the API key check off, so http://localhost:8888 serves the React app and the API on one origin with the production redirects from `netlify.toml` (react-web-ui 14): unknown `/api/*` paths answer the JSON 404 `ROUTE_NOT_FOUND` (`web/public/_errors/api-not-found.json`), other paths fall back to `index.html`. Deployed builds run `npm run typecheck && npm ci --prefix web && npm run build:web` and publish `web/dist`. Stop it with `npm run dev:local:stop`.
- `npm run test:postgres:real`: the opt-in real-Postgres run (Docker) described in §6.
- `npm run db:generate`: generates a migration in `drizzle/migrations/` from `schema.ts` (`drizzle-kit generate`); commit its output.
- `npm run dev:local:stop`: stops the whole dev process tree and checks that port 8888 is free. Always run it when you are done; `pkill -f "netlify dev"` leaves processes behind.
- `npx vitest run --no-file-parallelism`: unit, handler and contract tests, one file at a time (parallel runs have exhausted memory on dev machines).
- `npm run typecheck`, `npm run lint` (baseline ≤ 29 errors; ESLint `no-console` is an error in `src/**` and `netlify/**`), `npm run lint:boundaries` (baseline ≤ 6).

## 8. Logging

See `.scratch/structured-logging/spec.md` and the research note `.scratch/research/netlify-logging-and-log-services.md`.

### Port and adapters

- **`LoggerPort`** (`src/application/ports/outbound/logger.port.ts`): outbound port with `debug`, `info`, `warn` and `error` taking `(fields: LogFields, msg: string)`, plus `child(fields)` returning a logger that attaches those fields to every line. Domain code (`src/domain/`) never imports a logger; application use cases and services depend only on `LoggerPort`.
- **`PinoLogger`** (`src/adapters/outbound/pino-logger.ts`): production adapter backed by `pino`, writing one JSON object per line synchronously to stdout (`pino.destination({ dest: 1, sync: true })`), with no worker-thread transports. Every line carries `level` (as a string label: `"debug"`, `"info"`, `"warn"`, `"error"`), `time`, `msg`, and `service: "diabe-teach-api"` (`pid` and `hostname` are omitted). Under `NETLIFY_DEV=true` with pretty mode enabled, it loads `pino-pretty` dynamically via `createRequire` as an in-process synchronous stream (`pretty({ sync: true, colorize })`) and falls back to JSON if `pino-pretty` is absent.
- **`SilentLogger`** (`src/application/services/silent-logger.ts`): no-op implementation used as the default in `wrapLambdaHandler`, middlewares, use cases and application services so existing unit and handler tests require no logger setup.
- **`requestLoggerOf(event)`** (`src/adapters/inbound/http/request-logger.ts`): reads the per-invocation child logger from `event.logger` (falling back to `SilentLogger` when a handler is called directly in tests) so route handlers can pass it into use cases and services.

### Request correlation and summary line

- `wrapLambdaHandler(handler, config, AppRuntime.invocationOptions)` creates one child logger per invocation with `{ requestId: context.requestId, route: config.path, method: request.method }` and attaches it to `event.logger`. Every log line written during the request carries those three fields.
- When the invocation finishes, `wrapLambdaHandler` logs one `"request completed"` summary line with `{ status, durationMs }` and, when `domainErrorMiddleware` mapped a `DomainError`, `{ errorCode }`.
- Status `>= 500` logs `"request completed"` at `error` (alongside `unexpectedErrorMiddleware`'s `"unhandled error in API handler"` line with `{ err }` class, message and stack); `2xx` and `4xx` responses log `"request completed"` at `info` because a `4xx` is an expected domain/auth refusal, not a server incident.

### Environment variables and defaults

| Variable | YAML key (`.env.dev.yaml`) | Allowed values | Defaults | Notes |
|---|---|---|---|---|
| `LOG_LEVEL` | `logging.level` | `trace`, `debug`, `info`, `warn`, `error`, `fatal`, `silent` | Deployed: `info`<br>`netlify dev` (`NETLIFY_DEV=true`): `debug`<br>Vitest (`tests/support/vitest-setup.ts`) & BDD runner (`scripts/run-bdd-sequential.ts`): `silent` | Env var wins over `.env.dev.yaml`. Any unknown value falls back to `info` and writes one `warn` line (`"LOG_LEVEL is not a known level; using info"` with `{ invalidLogLevel, logLevel: "info" }`). `netlify.toml` sets no `LOG_LEVEL`, keeping the deployed default at `info`. |
| `EMAIL_PROVIDER` | none | `resend` | Deployed: unset, so sends fail closed with `EmailNotConfiguredError`<br>`netlify dev`: ignored, the outbox `.netlify/dev-outbox.jsonl` is always used | Any other value is a startup error. A new provider is one adapter in `src/adapters/outbound/email/` plus one case in `AppRuntime`. |
| `RESEND_API_KEY` | none | Resend API key (secret) | none | Required when `EMAIL_PROVIDER=resend`. Set it in Netlify's environment, never in the repo. |
| `EMAIL_FROM` | none | e.g. `Concept Chain <no-reply@your-domain>` | none | Required when `EMAIL_PROVIDER=resend`; the domain must be verified in Resend. |
| `SIGN_UP_CODE_SECRET` | `auth.sign_up_code_secret` | any non-empty string (secret; `openssl rand -base64 48`) | Deployed: unset, so sign-up and verify answer 500 (fail closed)<br>`netlify dev`: a public dev-only value (`DEV_ONLY_SIGN_UP_CODE_SECRET`) when unset | Scrambles sign-up codes (ADR-0011). Losing or changing it only invalidates unfinished sign-ups. Set it in Netlify's environment, never in the repo. |
| `SIGN_UP_EMAIL_VERIFICATION` | none | `on`, `off` | `off` (deployed and plain `netlify dev`; `npm run dev:local` sets `on`) | `on`: sign-up emails a code and answers 202 (ADR-0011). `off`: sign-up creates the Instructor Account at once and answers 201 with the Account Token; no email, no Pending Sign-up, verify and resend answer 404, and neither `SIGN_UP_CODE_SECRET` nor `EMAIL_PROVIDER` is needed. Trimmed, any case; any other value is a startup error. Accounts made while it is `off` are not email-verified. |
| `SITE_URL` | none | e.g. `https://your-domain` | Netlify's `URL`; `netlify dev`: `http://localhost:8888` | The sign-up email's "Enter your code" button links to its `/verify-email`; with no address the email has no button. |
| `TURNSTILE_SECRET_KEY` | none | Cloudflare Turnstile secret key | unset (the bot check is off) | Set: `sign-up`, `sign-in` and `sign-up/resend` need a `cf-turnstile-response` token, checked with Cloudflare Siteverify before the use case (400 `HUMAN_CHECK_FAILED`, 503 `HUMAN_CHECK_UNAVAILABLE`). Set it together with the web build's `VITE_TURNSTILE_SITE_KEY`, or teachers cannot sign in. Deploy previews and local tries use Cloudflare's test secret `1x0000000000000000000000000000000AA`. |
| `LOG_PRETTY` | `logging.pretty` | `true`, `false` | `netlify dev` (`NETLIFY_DEV=true`): `true`<br>Everywhere else: `false` | Guarded by `NETLIFY_DEV === "true"` (same pattern as `DEV_DISABLE_API_KEY`). Outside `netlify dev`, `LOG_PRETTY` and `logging.pretty` are ignored so deployed functions always emit single-line JSON. Use `LOG_PRETTY=false npm run dev:local` to emit raw JSON locally, or `LOG_LEVEL=silent npm run dev:local` for quiet server logs during BDD runs. |

### Test the sign-up email with Resend

- `RESEND_API_KEY=... EMAIL_FROM="Concept Chain <onboarding@resend.dev>" npm run email:test-sign-up-code -- --to you@example.com` renders the default sign-up code email with a sample code and sends it through `ResendEmailSender` (`scripts/send-test-sign-up-code-email.ts`). It reads `RESEND_API_KEY`, `EMAIL_FROM` and the optional `SITE_URL` from the shell only (no env file) and prints the recipient and the message id, never the key.
- Without `--to` it sends to `delivered@resend.dev`, Resend's test address, which accepts the message and discards it.
- Before the domain is verified, `EMAIL_FROM` can be `Concept Chain <onboarding@resend.dev>`. That shared sender only delivers to the Resend account owner's own address. Production needs a verified domain (`.scratch/transactional-email/issues/02`).

### Never-log rule and redaction safety net

- **Call-site rule:** log identifiers (`sessionId`, `packId`, `accountId`, `participantId`, `chainId`, `roundNumber`) and outcomes (`status`, `errorCode`, `durationMs`, `mode`, `from`, `to`, `approved`, `decision`) only. **Never** pass `event`, `headers`, request or response `body`, whole domain objects, Capability Tokens, Account Tokens, `Authorization` headers, passwords, password hashes, teacher emails, learner display names, chain narratives, or MongoDB or Postgres connection strings.
- **Pino `redact` backstop:** `PinoLogger` configures `redact: { paths: REDACT_PATHS, remove: true }` across 16 sensitive key names (`authorization`, `token`, `accountToken`, `instructorToken`, `participantToken`, `password`, `passwordHash`, `email`, `body`, `mongodbUri`, `uri`, `postgresUrl`, `databaseUrl`, `url`, `text`, `html`) at depths 0, 1 and 2 (`key`, `*.key`, `*.*.key`, including `headers.authorization` and `req.headers.authorization`), plus an email message's `to` at depths 1 and 2 only (`*.to`, `*.*.to`; a top-level `to` is the target phase of `"session phase changed"`) — 50 paths total. This is a safety net for accidental nesting up to two objects deep, not permission to log raw objects.
- **MongoDB credential stripping:** `MongoCredentialStripper.strip(text)` (`src/adapters/outbound/mongo/mongo-credential-stripper.ts`) replaces `mongodb(+srv)://<userinfo>@` with `mongodb(+srv)://<redacted>@` in error messages and stacks inside `PinoLogger`'s `err` serializer before any error is written. `PostgresCredentialStripper` (`src/adapters/outbound/postgres/`) then removes `postgres(ql)://user[:password]@` the same way, keeping the host.

### Event catalogue (Ticket 06)

Every line below is emitted through the request's child logger, so it also carries `service`, `requestId`, `route` and `method`:

**`info` — business events and request summary**

| Area | `msg` | Fields |
|---|---|---|
| HTTP wrapper | `"request completed"` | `status`, `durationMs`, optional `errorCode` (`5xx` logs at `error`) |
| Accounts | `"sign-up code sent"` | `messageId` |
| Accounts | `"sign-up verified"` | `accountId` |
| Accounts | `"instructor account created"` | `accountId`, `verification` (`"email-code"` or `"off"`) |
| Accounts | `"instructor signed in"` | `accountId` |
| Accounts | `"sign-in wrong password"` | `accountId`, `failedCount` |
| Accounts | `"instructor account locked"` | `accountId`, `lockedUntil` |
| Accounts | `"expired sign-ups deleted"` (daily scheduled function) | `count` |
| Packs | `"pack registered"` | `packId`, `version`, `accountId` |
| Packs | `"pack archived"` / `"pack unarchived"` | `packId`, `accountId` |
| Sessions | `"session created"` | `sessionId`, `mode`, `packId`, `packVersion` |
| Sessions | `"learner joined"` / `"learner left"` | `sessionId`, `participantId` |
| Sessions | `"session phase changed"` | `sessionId`, `from`, `to` |
| Sessions | `"session phase extended"` | `sessionId`, `phase`, `newEndsAt` |
| Sessions | `"session ended"` | `sessionId`, `fromPhase` |
| Chains | `"chain submitted"` | `sessionId`, `roundNumber`, `chainId`, `length` |
| Chains | `"chain peer vote"` | `sessionId`, `chainId`, `decision` |
| Chains | `"chain instructor ruling"` | `sessionId`, `chainId`, `approved` |
| Assessments | `"assessment submitted"` | `sessionId`, `participantId`, `stage` |
| Survey | `"survey submitted"` | `sessionId`, `participantId` |
| Email | `"email sent"` (`ResendEmailSender`) | `messageId`, `outcome` |

**`debug` — diagnostics (on in `netlify dev`, off by default when deployed)**

| Area | `msg` | Fields |
|---|---|---|
| Board deal | `"board dealt"` | `sessionId`, `roundNumber`, `seed`, `rows`, `cols` |
| Concurrency | `"session write conflict; retrying"` | `sessionId`, `attempt`, `delayMs` |
| Pack loader | `"session pack loaded"` | `packId`, `packVersion`, `fellBackToLatest` |
| Pack validator | `"pack validated"` | `packId`, `errorCount` |
| Request schema | `"request body rejected"` | `field`, `reason` |
| Chain visibility | `"chain visibility applied"` | `sessionId`, `roundNumber`, `viewer`, `count` |
| Mongo lifecycle | `"mongo connection opened"` / `"mongo connection reused"` / `"mongo connection closed"` | `dbName` (never the URI) |
| Postgres lifecycle | `"postgres pool opened"` / `"postgres pool closed"` (a dropped idle connection logs `warn` `"postgres idle connection failed"`) | `maxConnections` (never the URL) |

**`warn` — recoverable anomalies and suspicious refusals**

| Area | `msg` | Fields |
|---|---|---|
| Auth middleware | `"bearer token refused"` | `scheme`, `claimedKind` (cross-kind token attempt) |
| Accounts | `"sign-in refused: account locked"` | `accountId`, `lockedUntil` |
| URL vs params | `"route parameters from URL and context.params disagree; using the URL"` | `pathname` |
| Config | `"LOG_LEVEL is not a known level; using info"` | `invalidLogLevel`, `logLevel` |
| Accounts | `"sign-up code not sent"` | `errorCode` (`EMAIL_NOT_SENT`); sign-up and resend then answer 503 |
| Email | `"email not sent"` (`ResendEmailSender`) | `outcome`, `providerError` (Resend's error name, `timeout` or `request_failed`) |

### Querying JSON logs with `netlify logs` and `jq`

Locally with `LOG_PRETTY=false npm run dev:local` (reading `.netlify/dev-local.log`) or against a deployed site with `netlify logs --json`:

```bash
# Follow all lines for one request ID
netlify logs --json | jq -c 'select(.requestId == "01M7Y2KMQKYKSZEDNWNZEE0P5Z")'

# Filter refused requests by domain errorCode
netlify logs --json | jq -c 'select(.errorCode == "PACK_IS_SYSTEM_PACK")'

# Filter by log level (warn and error only)
netlify logs --json | jq -c 'select(.level == "warn" or .level == "error")'
```

## 9. Manual Testing & Interactive API Documentation (Bruno)

A Git-tracked **Bruno** collection lives under `docs/api/bruno/` (with standalone interactive HTML documentation generated at `docs/api/api-docs.html`):

- **Collection structure (`docs/api/bruno/`):**
  - `bruno.json` and `collection.bru` (sets shared `x-api-key: {{apiKey}}` and `Accept: application/json` headers and overview docs).
  - `environments/Local Dev.bru` (`baseUrl: http://localhost:8888`, `apiKey: dev-local-api-key`) and `environments/Netlify Production.bru` (`baseUrl: https://diabe-teach.netlify.app` with sensitive keys in `vars:secret`).
  - Numbered domain folders `01-Health` through `06-Assessments-Survey-and-Lifecycle` covering all 26 implemented REST endpoints (`GET /api/health` + all 25 `/api/v1/*` routes). Sign-up's code comes by email: under `netlify dev` every code is `88888888` (`DEV_ONLY_SIGN_UP_CODE`, still written to `.netlify/dev-outbox.jsonl`), the Local Dev default for `{{signUpCode}}` before **Verify Sign-up**.
  - `script:post-response` hooks automatically save `accountToken`, `accountId`, `sessionId`, `roomCode`, `instructorToken`, `participantId`, `participantToken`, and `chainId` into environment variables so requests chain top-to-bottom without copy-pasting.
- **Generating standalone HTML documentation:**
  ```bash
  npm run generate:api-docs
  ```
  Runs `bru docs generate --all-envs --output docs/api/api-docs.html` (`scripts/generate-bruno-api-docs.ts`) to produce the single-file interactive Bruno API Docs playground.
- **Drift & schema guard (`tests/bruno-collection-drift.test.ts`):**
  - Parses every `.bru` file via `@usebruno/lang`, asserts a 1-to-1 match with `netlify/functions/*.ts` and `docs/api/openapi.yaml`, validates every JSON request body against `src/adapters/inbound/http/request-schemas.generated.ts`, and checks that `docs/api/api-docs.html` is up to date. When adding or changing a route, update `docs/api/bruno/` and re-run `npm run generate:api-docs`.

## 10. Model Context Protocol (MCP) Inbound Adapter (ADR-0009)

All 26 implemented endpoints (the 25 implemented `/api/v1/*` OpenAPI operations plus `GET /api/health`) are also exposed as MCP tools via a second Hexagonal inbound adapter (`src/adapters/inbound/mcp/`), using the official TypeScript SDK v2 (`@modelcontextprotocol/server`) and `zod`:

- **Hexagonal placement (`src/adapters/inbound/mcp/`):**
  - `create-mcp-server.ts` wires 6 domain tool modules (`health`, `account`, `pack`, `session`, `chain`, `assessment-analytics`) onto `McpServer`.
  - `mcp-server.types.ts` defines a port-only `McpServerDependencies` contract (never importing `AppRuntime`, outbound adapters, or `@netlify/functions`).
  - `mcp-auth.ts` resolves tokens with precedence `tool arg → HTTP Authorization header → stdio env default` and verifies `AccountToken` / `CapabilityToken` fail-closed.
  - `mcp-tool-executor.ts` runs OpenAPI-generated Ajv request-body parity validation, normalizes `structuredContent` + JSON `text`, maps `DomainError` to `{ isError: true }`, and logs safe IDs only.
  - All 12 session-scoped Application Use Cases enforce `CapabilitySessionGuard.assertMatchesSession` directly for defense-in-depth.
- **Dual transport entrypoints:**
  - **Remote stateless Streamable HTTP (`netlify/functions/mcp.ts` at `POST /mcp`):** Uses `WebStandardStreamableHTTPServerTransport` (`sessionIdGenerator: undefined`, `enableJsonResponse: true`), enforces `x-api-key`, rejects non-`POST` requests with `405`, and releases `netlify dev` MongoDB worker threads in `finally`.
  - **Local `stdio` CLI (`scripts/mcp-stdio.ts` / `npm run mcp:stdio`):** Connects `StdioServerTransport` with `AppRuntime.buildProductionDependencies(env, { loggerDestination: process.stderr })` so Pino logs never corrupt JSON-RPC framing on `stdout`.
- **Parity & verification:** `tests/contracts/mcp-openapi-parity.test.ts` guards 1-to-1 coverage against `docs/api/openapi.yaml` (all 26 implemented operations + `check_api_health`, excluding the `x-implemented: false` operation `streamGameSessionEvents`), and `tests/adapters/mcp-server-*.test.ts` + `tests/functions/mcp.test.ts` verify all 27 tools (sign-up is `sign_up_instructor`, optionally `resend_sign_up_code`, then `verify_sign_up`) via `InMemoryTransport` and Web `Request`/`Response`.



