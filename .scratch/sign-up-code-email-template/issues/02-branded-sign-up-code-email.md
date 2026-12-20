# 02: A clear, branded sign-up code email with an "Enter your code" button

**What to build:** the default template becomes the designed email from the spec. It has the site name, a preview line, the code large in a monospace box, "It works for 30 days, until you use it.", an **Enter your code** button to this site's `/verify-email`, and the ignore sentence. It's one 480 px column of tables with inline styles, readable in light and dark mode, with a matching plain-text version: no images, no tracking, no query string. The button's address comes from `SITE_URL`, else Netlify's `URL`, else `http://localhost:8888` under `netlify dev`. With none, the email has no button rather than a broken link.

**Blocked by:** 01

**Status:** done

**Spec:** `../spec.md`

- [x] Template tests:
  - the subject;
  - the code unsplit in the text and the HTML;
  - "30 days" and the ignore sentence;
  - the button links to the site's `/verify-email` with no query string;
  - no `<img>`, no `<style>` block, no other remote URL;
  - `lang` and `<title>` present;
  - a site name with `<` and `&` is escaped;
  - no site address means no button.
- [x] AppRuntime tests: the address comes from `URL`, `SITE_URL` wins, `netlify dev` defaults to localhost, and no address gives no button.
- [x] The plain text keeps "sign-up code is XXXXXXXX"; the BDD `teacher-account-journey` passes on both stores.
- [x] Under `netlify dev`, the outbox line's HTML opens in a browser and looks like the spec.
- [x] `.env.dev.yaml.example` lists `SITE_URL` (optional).

## Comments

**2026-12-19:** Built in `13f9e05`. `ConceptChainSignUpCodeEmailTemplate` (`src/adapters/outbound/email/concept-chain-sign-up-code-email-template.ts`, options in `.types.ts`: `siteName` default "Concept Chain", optional `siteUrl`) is now the default. HTML: hidden preheader "Your code is ready. It works for N days.", one 480 px table column with inline styles, `lang="en"`, `<title>` (the subject), `color-scheme: light dark` (meta and body style), site name as text, "Your sign-up code", the code unsplit in a large monospace box, "It works for N days, until you use it." (from `validForDays`), an "Enter your code" button to `siteUrl` + `/verify-email` (trailing slash trimmed, no query string), then the small ignore sentence. With no `siteUrl` there is no button and no link. The plain text has the same sentences, the code on its own line and "Enter your code: <link>", and keeps "Your Concept Chain sign-up code is XXXXXXXX.". Every interpolated value goes through a small local HTML escape (no escape package was a dependency). `AppRuntime` resolves `siteUrl` = `SITE_URL`, else Netlify's `URL`, else `http://localhost:8888` under `NETLIFY_DEV=true`, else none (`RuntimeEnvConfig.siteUrl`). `PlainSignUpCodeEmailTemplate` is deleted (nothing needed it; the MCP test harness now uses the new template). Tests: `tests/adapters/concept-chain-sign-up-code-email-template.test.ts` (12) and `tests/app-runtime-sign-up-code-email-template.test.ts` (5). Checked by eye: the `netlify dev` outbox HTML renders as the spec describes. Deviation: `SITE_URL` is read only from the environment, like the other email settings (`EMAIL_PROVIDER`, `RESEND_API_KEY`, `EMAIL_FROM`); `.env.dev.yaml.example` lists it as a comment rather than a YAML key. Checks: typecheck clean, vitest 2003 passed (23 skipped), lint 27 (baseline), boundaries 6 (baseline), BDD `teacher-account-journey` 22/22 on `dev:local` and `dev:local:postgres`.
