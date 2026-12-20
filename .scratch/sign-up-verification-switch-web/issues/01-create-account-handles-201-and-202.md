# 01: Create account signs in on 201 and asks for the code on 202

**What to build:** the Create account button stores the Account Token and opens Game Setup when sign-up answers 201 (verification off). It opens "Enter your code" with the email when sign-up answers 202 (verification on).

**Blocked by:** API `../../sign-up-verification-switch/issues/02` (contract), though it can be built against the fake fetch first

**Status:** done

**Spec:** `../spec.md`

- [x] Screen test: 201 stores the token and lands on Game Setup.
- [x] Screen test: 202 opens `/verify-email` with the email (existing test kept).
- [x] Refusal tests unchanged; web lint 0 errors; web typecheck clean.

## Comments

- 2026-12-19: Done. `signUpInstructor` now returns `SignUpResult` (`code-sent` or `signed-in`), told apart by the body (`status: "code-sent"`), since `apiRequest` does not expose the status; on 201 it saves the Account Token like `verifySignUp`. `useCreateAccount` passes the result to `LoginPage`, which opens `/setup` or `/verify-email`. New screen test for 201 in `web/tests/features/accounts/create-account.test.tsx`; the 202 and refusal tests are unchanged.
