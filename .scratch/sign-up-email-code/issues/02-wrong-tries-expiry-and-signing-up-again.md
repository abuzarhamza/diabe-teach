# 02: Wrong-try limit, 30-day expiry and signing up again

**What to build:** The fifth wrong code ends the Pending Sign-up (the next verify answers 404 `SIGN_UP_NOT_FOUND`); a code older than 30 days no longer works (404); signing up again with the same email while a Pending Sign-up exists keeps the same code and the 30-day expiry, replaces the password and re-sends the code when allowed; an account created for the email in the meantime makes verify answer 409 and deletes the Pending Sign-up. Both stores.

**Blocked by:** 01

**Status:** done

**Spec:** `../spec.md`

- [x] Domain tests with the fixed Clock: tries left 4 → 1, fifth wrong ends it, expiry at exactly 30 days, restart keeps code and expiry and replaces the password hash.
- [x] Repository version guard covers two verifies racing; contract suite on in-memory, MongoDB, PostgreSQL.
- [x] Handler tests for each answer; BDD scenario for a wrong code and for signing up again.

## Comments

**2026-12-19:** Built on `feat/sign-up-email-code`. Domain: `verify(codeMatches, now)` answers `verified` / `wrong-code` (tries left 4 → 1) / `ended` (fifth wrong, and any later check) / `expired` (from exactly createdAt + 30 days; no try counted); `restart(passwordHash, now)` replaces the hash and keeps the code, expiry **and wrong tries** (so signing up again never buys more guesses), refusing an expired or ended one; `isExpired`, `isEnded`, `isOver`, `codeCiphertext`. `VerifySignUp`: expired → delete + 404; every answer that reveals whether the code was right (wrong, fifth wrong, right) is first saved under the version guard, so of two racing verifies the loser gets 409 `CONCURRENT_UPDATE_CONFLICT`, counts nothing and learns nothing (documented in `openapi.yaml`); fifth wrong → delete + 404; account created meanwhile → 409 and delete (unchanged from 01). `StartSignUp`: a working Pending Sign-up is restarted and saved before emailing, then the same code is decrypted (`reveal`) and re-sent; an expired or ended one is replaced by a new code. Ticket 03 seam: a comment marks where `canSend` gates the send (for now every sign-up sends). No migration needed. Contract suite gained "two verifies racing" and "restart" cases (in-memory, Mongo, Postgres, real Postgres). BDD: two new scenarios, pass on `dev:local` and `dev:local:postgres`. Note: the use case rebuilds the restarted aggregate at `version + 1` after `update` (the port's documented contract) so its send-recording update passes the guard.
