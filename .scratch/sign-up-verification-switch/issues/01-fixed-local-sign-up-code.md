# 01: Every local sign-up code is 88888888

**What to build:** under `netlify dev` (`NETLIFY_DEV=true`), sign-up always emails the code `88888888` (to the local outbox as today), so a developer types it straight away. A deployed site always uses the secure random code.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] AppRuntime uses a fixed code source with an exported `DEV_ONLY_SIGN_UP_CODE = "88888888"` only when `NETLIFY_DEV=true`; otherwise the crypto source.
- [ ] AppRuntime tests for both cases.
- [ ] A BDD scenario signs up and verifies with `88888888` typed directly; `teacher-account-journey` passes on `dev:local` and `dev:local:postgres`.
- [ ] ADR-0011 dated line; local-dev docs mention the code.
