# 01: Create account signs in on 201 and asks for the code on 202

**What to build:** the Create account button stores the Account Token and opens Game Setup when sign-up answers 201 (verification off). It opens "Enter your code" with the email when sign-up answers 202 (verification on).

**Blocked by:** API `../../sign-up-verification-switch/issues/02` (contract), though it can be built against the fake fetch first

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Screen test: 201 stores the token and lands on Game Setup.
- [ ] Screen test: 202 opens `/verify-email` with the email (existing test kept).
- [ ] Refusal tests unchanged; web lint 0 errors; web typecheck clean.
