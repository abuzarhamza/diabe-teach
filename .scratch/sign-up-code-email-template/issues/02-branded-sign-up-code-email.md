# 02: A clear, branded sign-up code email with an "Enter your code" button

**What to build:** the default template becomes the designed email from the spec. It has the site name, a preview line, the code large in a monospace box, "It works for 30 days, until you use it.", an **Enter your code** button to this site's `/verify-email`, and the ignore sentence. It's one 480 px column of tables with inline styles, readable in light and dark mode, with a matching plain-text version: no images, no tracking, no query string. The button's address comes from `SITE_URL`, else Netlify's `URL`, else `http://localhost:8888` under `netlify dev`. With none, the email has no button rather than a broken link.

**Blocked by:** 01

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Template tests:
  - the subject;
  - the code unsplit in the text and the HTML;
  - "30 days" and the ignore sentence;
  - the button links to the site's `/verify-email` with no query string;
  - no `<img>`, no `<style>` block, no other remote URL;
  - `lang` and `<title>` present;
  - a site name with `<` and `&` is escaped;
  - no site address means no button.
- [ ] AppRuntime tests: the address comes from `URL`, `SITE_URL` wins, `netlify dev` defaults to localhost, and no address gives no button.
- [ ] The plain text keeps "sign-up code is XXXXXXXX"; the BDD `teacher-account-journey` passes on both stores.
- [ ] Under `netlify dev`, the outbox line's HTML opens in a browser and looks like the spec.
- [ ] `.env.dev.yaml.example` lists `SITE_URL` (optional).
