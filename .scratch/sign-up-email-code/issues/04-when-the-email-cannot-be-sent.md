# 04: When the email cannot be sent

**What to build:** If the email service refuses or does not answer during sign-up or resend, the API answers 503 `EMAIL_NOT_SENT`, keeps the Pending Sign-up so resend can retry, and logs only "sign-up code not sent". On success the provider's message id and the send time are saved on the Pending Sign-up. Both stores.

**Blocked by:** 01

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Handler tests with a failing fake email sender: 503, Pending Sign-up still stored, resend works after the service recovers.
- [ ] Message id and last send time saved; contract suite checks the fields on in-memory, MongoDB, PostgreSQL.
- [ ] Log lines carry no email, code or password (test with a capturing logger).
