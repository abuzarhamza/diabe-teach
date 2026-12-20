# Spec: Create account handles both sign-up answers (React web app)

**Status:** ready-for-agent

**Scope:** the React web app only. The API is `../sign-up-verification-switch/spec.md`.

## Problem Statement

With email verification off, `POST /api/v1/accounts/sign-up` answers 201 with the account and Account Token instead of 202 `code-sent`. The Create account button only handles 202, so it would open "Enter your code" for a code that was never sent.

## Solution

Create account looks at the answer. On 201 it stores the Account Token and opens Game Setup (signed in). On 202 it opens "Enter your code" with the email, as today.

## User Stories

1. As a teacher on a site with verification off, I want Create account to sign me in and open Game Setup, so that I can start at once.
2. As a teacher on a site with verification on, I want Create account to open "Enter your code", so that I can type the emailed code.
3. As a teacher, I want the same error sentences in both modes, so that a refused sign-up reads the same.
4. As a developer, I want the local hint that the code is 88888888 kept out of the web app, so that production never shows it.

## Implementation Decisions

- The sign-up API call returns either the stored account (201, token saved) or `code-sent` (202). The Create account hook passes the result to the screen, which navigates to `/setup` or `/verify-email`.
- The "Already have a code? Enter it" link stays; on a site with verification off, the code screen answers "no sign-up is waiting", which is accurate.
- No mode flag in the web build: the API's answer decides.

## Testing Decisions

- Screen tests with `renderApp` and the fake fetch (prior art: `web/tests/features/accounts/create-account.test.tsx`): 201 stores the token and lands on Game Setup; 202 opens `/verify-email` with the email; refusals unchanged.

## Out of Scope

- Showing which mode the site runs in.
- API changes.

## Further Notes

- Tickets: `issues/01`.
