# Spec: Crawler and agent guidance in the React web app

**Status:** ready-for-agent

**Scope:** the React web app only (`web/`). The API side (the `X-Robots-Tag: noindex` header on function responses) is its own spec: `../api-noindex-header/spec.md`.

**Research:** `.scratch/research/crawler-and-agent-guidance-standards.md` (local note, primary sources opened 2026-12-18).

## Problem Statement

The React web app gives crawlers and AI agents no guidance. There is no `robots.txt`, so crawlers may fetch API paths. Private screens (`/sessions/<id>`, `/setup`, `/packs`, the Pack Editor) are served from the same `index.html` as `/login`, and nothing tells a search engine to keep them out of results. There is no file that tells AI agents what the site is, and no published way to report a security problem.

## Solution

1. The web app ships three static files at the site root:
   - `/robots.txt` that asks crawlers to skip `/api/` and `/mcp`, and nothing else;
   - `/llms.txt` that describes the site for AI agents;
   - `/.well-known/security.txt` that says how to report a security problem.
2. Every private screen tells search engines `noindex`; `/login` stays findable.
3. AI crawlers are not blocked (owner decision, 2026-12-18).

## User Stories

1. As a search engine, I want `/robots.txt`, so that I skip the API and MCP paths.
2. As a search engine, I want private screens to say `noindex`, so that live classroom games, Game Setup and pack screens never appear in results.
3. As the site owner, I want private screens crawlable but marked `noindex`, so that search engines actually see the `noindex` (a page blocked in robots.txt can still appear as a bare link).
4. As a teacher, I want `/login` to stay in search results, so that I can find the site.
5. As the site owner, I want a new private screen covered automatically, so that nobody has to remember to add `noindex`.
6. As the site owner, I want `noindex` removed when the browser moves from a private screen to `/login`, so that `/login` is never hidden by mistake.
7. As an AI agent, I want `/llms.txt`, so that I know what the site is and where its API contract is.
8. As an AI agent, I want plain advice on what not to do, so that I do not create accounts, Game Sessions or packs for a person.
9. As an AI crawler, I want to read the public pages, so that the site can be found through AI tools.
10. As a security researcher, I want `/.well-known/security.txt`, so that I know where to report a vulnerability.
11. As the site owner, I want these files served as real files, so that the SPA fallback never answers them with `index.html`.

## Implementation Decisions

- **Static files.** `robots.txt`, `llms.txt` and `.well-known/security.txt` go in the web app's public folder. Vite copies that folder, including `.well-known`, into the build output (checked 2026-12-19), and Netlify serves real files before the non-forced SPA fallback.
- **robots.txt content:**

  ```
  User-agent: *
  Disallow: /api/
  Disallow: /mcp
  ```

  No AI user-agent groups and never `Disallow: /`. No `Crawl-delay` (Google ignores it), no `noindex` lines (not part of RFC 9309), no sitemap.
- **llms.txt content** (llmstxt.org format): an H1 with the site name, a one-line summary in a blockquote, then short sections: what Concept Chain is, that every write needs a Capability Token or an Account Token, a "Please don't" list (create Instructor Accounts, Game Sessions or Curriculum Packs, or submit forms for a person) marked as advice, and a link to the API contract on GitHub.
- **security.txt content** (RFC 9116): `Contact:` the GitHub private vulnerability report page of the repo (`https://github.com/abuzarhamza/diabe-teach/security/advisories/new`; the owner can switch to an email address), `Expires:` an ISO 8601 date under a year ahead (renewed every year), `Canonical:` the production URL of the file.
- **`noindex` on private screens, in React.** React 19 renders a `<meta>` element written inside a component into `<head>`, and removes it when the component unmounts. A small shared component, `NoIndex`, renders `<meta name="robots" content="noindex" />` and nothing else: no `useEffect`, no DOM calls (ADR-0008).
- **One place covers every private screen.** The route table gets one pathless layout route, "private pages", whose element renders `NoIndex` above the child routes (`Outlet`). `/sessions/:sessionId`, the teacher-only group (`/setup`, `/packs`, `/packs/new`, `/packs/:packId`, `/packs/:packId/new-version`) and the planned `/verify-email` sit under it. `/login` and the catch-all redirect stay outside it. A new private screen is covered by placing it under that route.
- **Header backstop.** `netlify.toml` adds `X-Robots-Tag: noindex` for the private paths, as a second signal for crawlers that do not run JavaScript. Google documents that a `noindex` added by JavaScript works, so the meta tag alone is enough for Google. Whether Netlify applies a header rule when the path is answered by the SPA fallback is checked on a deploy preview.
- **Never in `index.html`.** The shared `index.html` must not contain a robots meta tag, or `/login` would be hidden too.

## Testing Decisions

- Good tests check what a crawler sees, not how the component is built.
- **Screen tests** with the existing `renderApp(path)` helper (real routes, jsdom):
  - each private path has `<meta name="robots" content="noindex">` in `document.head`;
  - `/login` has none;
  - after navigating from a private path to `/login`, the tag is gone.
- **Static file tests:**
  - `robots.txt` has exactly the two disallows, no AI user-agent group, no `Disallow: /`;
  - `llms.txt` names the advice and links the contract;
  - `security.txt` has `Contact`, an `Expires` date in the future, and `Canonical`;
  - `index.html` has no robots meta tag;
  - `netlify.toml` has the private-path header rules.
- **Local check:** under `npm run dev:local:web`, the three files answer 200 as files, not as `index.html`.
- **Deploy preview check:** `curl -I` on `/robots.txt`, `/llms.txt`, `/.well-known/security.txt`, `/sessions/x` and `/login`. After release, the Google Search Console robots.txt report and URL Inspection.

## Out of Scope

- The `X-Robots-Tag` header on API and MCP responses (`../api-noindex-header/spec.md`).
- Blocking or opting out of AI training crawlers (decided against).
- The IETF AIPREF signals (still drafts), a sitemap, `humans.txt`, `ai.txt`.
- Page titles per screen (React 19 can render `<title>` the same way; a later change).

## Further Notes

- Sources: [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309.html), [Google: block indexing with noindex](https://developers.google.com/search/docs/crawling-indexing/block-indexing), [Google: JavaScript SEO basics](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics), [llms.txt proposal](https://llmstxt.org/), [RFC 9116](https://www.rfc-editor.org/rfc/rfc9116.html), [Netlify custom headers](https://docs.netlify.com/manage/routing/headers/), [React `<meta>`](https://react.dev/reference/react-dom/components/meta).
- Tickets: `issues/01-static-files.md`, `issues/02-noindex-on-private-screens.md`.
