# 05: Daily cleanup of expired sign-ups

**What to build:** A Netlify scheduled function runs once a day and deletes Pending Sign-ups older than 30 days, so teacher emails are not kept longer than needed. MongoDB's TTL index also removes them by itself; PostgreSQL relies on the function.

**Blocked by:** 01

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] `DeleteExpiredSignUps(now)` use case and `deleteExpired` on the repository; contract suite on in-memory, MongoDB, PostgreSQL (expired rows go, others stay).
- [ ] Scheduled function (daily) with a handler test; logs only the number deleted.
- [ ] `docs/agents/api-architecture.md` notes the schedule and the TTL index.
