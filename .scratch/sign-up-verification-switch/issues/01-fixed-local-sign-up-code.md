# 01: Every local sign-up code is 88888888

**What to build:** under `netlify dev` (`NETLIFY_DEV=true`), sign-up always emails the code `88888888` (to the local outbox as today), so a developer types it straight away. A deployed site always uses the secure random code.

**Blocked by:** None (can start immediately)

**Status:** done

**Spec:** `../spec.md`

- [x] AppRuntime uses a fixed code source with an exported `DEV_ONLY_SIGN_UP_CODE = "88888888"` only when `NETLIFY_DEV=true`; otherwise the crypto source.
- [x] AppRuntime tests for both cases.
- [x] A BDD scenario signs up and verifies with `88888888` typed directly; `teacher-account-journey` passes on `dev:local` and `dev:local:postgres`.
- [x] ADR-0011 dated line; local-dev docs mention the code.

## Comments

- 2026-12-19: Done. `AppRuntime` exports `DEV_ONLY_SIGN_UP_CODE = "88888888"` and uses `FixedSignUpCodeSource` with it only when `NETLIFY_DEV=true`, else `CryptoSignUpCodeSource` (`tests/app-runtime-dev-sign-up-code.test.ts`). New BDD scenario types `8888-8888`; no existing scenario relied on differing codes (wrong-code examples are `wxyz-2345`, `AAAA-AAAA`..`EEEE-EEEE`). `teacher-account-journey` passes on `dev:local` and `dev:local:postgres` (23 scenarios). ADR-0011 dated line; `docs/agents/api-architecture.md` and the Bruno sign-up/verify docs mention the code, and the Bruno Local Dev environment sets `signUpCode: 88888888`.
