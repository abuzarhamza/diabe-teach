# 02: Wrong-try limit, 30-day expiry and signing up again

**What to build:** The fifth wrong code ends the Pending Sign-up (the next verify answers 404 `SIGN_UP_NOT_FOUND`); a code older than 30 days no longer works (404); signing up again with the same email while a Pending Sign-up exists keeps the same code and the 30-day expiry, replaces the password and re-sends the code when allowed; an account created for the email in the meantime makes verify answer 409 and deletes the Pending Sign-up. Both stores.

**Blocked by:** 01

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Domain tests with the fixed Clock: tries left 4 → 1, fifth wrong ends it, expiry at exactly 30 days, restart keeps code and expiry and replaces the password hash.
- [ ] Repository version guard covers two verifies racing; contract suite on in-memory, MongoDB, PostgreSQL.
- [ ] Handler tests for each answer; BDD scenario for a wrong code and for signing up again.
