# Spec: Bot check on the Login and "Enter your code" screens (web)

**Status:** ready-for-agent

**Scope:** the React app only (`web/`). The server side is `../teacher-bot-check/spec.md`.

## Problem Statement

The API can now refuse `Teacher sign in`, `Create account` and `Send the code again` without a Cloudflare Turnstile token, but the screens neither show the widget nor send a token, and have no words for the two new refusals.

## Solution

When the build has `VITE_TURNSTILE_SITE_KEY`, the Login screen and the "Enter your code" screen show a Cloudflare Turnstile widget, which is usually invisible. Its token is sent with sign-in, Create account and Send the code again, and the widget is reset after each send because a token works once. Without the site key nothing is shown and nothing is sent, exactly as today.

## User Stories

1. As a teacher, I want the check invisible most of the time, so that signing in stays quick.
2. As a teacher Cloudflare is unsure about, I want the small "verify you are human" box to appear in the form, so that I can tick it and carry on.
3. As a teacher who presses Sign in before the check has finished, I want to be told to wait a moment, so that I do not get a confusing refusal.
4. As a teacher whose check fails, I want "We couldn't confirm you're a person. Try again.", so that I know what to do.
5. As a teacher when Cloudflare is down, I want "The check that you're a person isn't working right now. Try again in a few minutes.", so that I know it is not my fault.
6. As a teacher who gets a wrong password, I want to try again without reloading, so that the used token is replaced for me.
7. As a teacher on "Enter your code", I want Send the code again to work the same way, and Create my account (the code) to need no check.
8. As a learner, I want Join and Solo Practice on the Login screen untouched.
9. As a developer, I want no widget and no script without a site key, so that `dev:local`, tests and the BDD runs work as today.
10. As the site owner, I want the site key to be a public build value (unlike `VITE_API_KEY`), so that putting it in the bundle is safe.

## Implementation Decisions

- `web/src/api/turnstile.ts` (the only place that touches `window` and loads the script, ADR-0008): loads `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit` once, and offers `renderTurnstile(element, { siteKey, onToken, onExpire, onError }) → { reset, remove }`.
- `web/src/features/shared/HumanCheck.tsx` with a hook `useHumanCheck()`: reads `VITE_TURNSTILE_SITE_KEY`; returns `{ enabled, token, reset, widget }`, where `widget` is the element to place in the form (null when disabled). Widget options: `appearance: "interaction-only"`, `size: "flexible"`, `theme: "auto"`.
- `accounts-api.ts`: `signInInstructor`, `signUpInstructor` and `resendSignUpCode` take an optional `humanCheckToken` and send it as `cf-turnstile-response` only when given.
- `LoginPage`: places the widget above the buttons; Sign in and Create account send the token; with the check on and no token yet, the local problem "Finishing the check that you're a person. Try again in a moment." is shown and nothing is sent; the widget resets after every send that comes back with an error.
- `VerifyEmailPage`: the same for Send the code again only.
- `login-errors.ts`: `HUMAN_CHECK_FAILED` and `HUMAN_CHECK_UNAVAILABLE` sentences, also used by the sign-up-code view.
- `vite-env.d.ts` declares `VITE_TURNSTILE_SITE_KEY`.

## Testing Decisions

- Screen tests with `renderTurnstile` replaced by a stub (the script is never loaded in tests): without a site key no widget and no field are sent; with one, the token is sent as `cf-turnstile-response` on sign-in, Create account and resend, not on verify; pressing before a token sends nothing and says to wait; a refusal resets the widget; both refusal sentences show.
- Domain tests for the two sentences.

## Out of Scope

- The server check, Join, Solo Practice, MCP.

## Further Notes

- [Turnstile client-side rendering](https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/): explicit rendering, `reset`, `appearance`.
- Cloudflare's test site key `1x00000000000000000000AA` always passes; `3x00000000000000000000FF` always forces the interactive box.
- Tickets: `issues/01`.
