# Spec: robots.txt, llms.txt, security.txt and noindex for private pages and the API

**Status:** ready-for-agent

**Related specs:** `../teacher-bot-check/spec.md`, `../transactional-email/spec.md`, `../teacher-email-verification/spec.md` (split from one spec on 2026-12-18; revised the same day against primary sources, see Further Notes).

## Problem Statement

Crawlers and AI agents get no guidance about the live site. There is no `robots.txt`, nothing keeps private app pages (`/sessions/<id>`, `/setup`, `/packs`) or API JSON out of search results, there is no agent-facing description of the site, and security researchers have no published way to report a problem.

## Solution

Follow the standards, and use text files only for advice (they are not access control: tokens and the bot check enforce access).

1. **`/robots.txt` (RFC 9309)** disallows only `/api/` and `/mcp`. Private pages are *not* disallowed, because a crawler that may not fetch a page never sees its `noindex`, and a blocked URL can still appear in results as a bare link.
2. **`noindex` where pages must stay out of results:**
   - API and MCP responses carry `X-Robots-Tag: noindex`, set **in code** (Netlify does not apply `netlify.toml` header rules to function responses).
   - The private app routes (`/sessions/*`, `/setup`, `/packs`, `/packs/*`, `/verify-email`) get `X-Robots-Tag: noindex` through a `netlify.toml` `[[headers]]` rule, and the router adds `<meta name="robots" content="noindex">` on those routes as a backstop (Google documents that adding it with JavaScript works; it must never be in the shared `index.html`, or `/login` would be hidden too).
   - `/login` stays indexable.
3. **`/llms.txt`** (llmstxt.org format) replaces the planned `/agents.md`: what the site is, that every write needs a token, actions agents must not take (create accounts, Game Sessions or packs; submit forms for a person), marked as advice, and a link to the API contract. `AGENTS.md` is a repository file for coding agents, not a website convention, and the repo's own `AGENTS.md` does not change.
4. **`/.well-known/security.txt` (RFC 9116)** with `Contact`, `Expires` (under a year ahead) and `Canonical`.

## User Stories

1. As a search engine, I want `/robots.txt`, so that I skip API and MCP paths.
2. As a search engine, I want private pages to tell me `noindex`, so that live classroom games, setup and pack screens never appear in results.
3. As the site owner, I want private pages crawlable but marked `noindex`, so that the `noindex` is actually seen and honoured.
4. As the site owner, I want API and MCP responses marked `noindex`, so that JSON never shows up in results even if a link to it leaks.
5. As the site owner, I want `/login` to stay indexable, so that teachers can find the site.
6. As an AI agent, I want `/llms.txt`, so that I know what the site is and how to use its public contract.
7. As an AI agent, I want clear advice on what not to do, so that I do not create accounts, games or packs for a person.
8. As the site owner, I want access still enforced by tokens and the bot check, so that a crawler or agent that ignores text files gains nothing.
9. As a security researcher, I want `/.well-known/security.txt`, so that I know where to report a vulnerability.
10. As the site owner, I want these files served as real files, so that the SPA fallback never replaces them with `index.html`.
11. As the site owner, I want AI crawlers (training, search and user-triggered) allowed on public pages, so that the site can be found and used through AI tools.

## Implementation Decisions

- **robots.txt** (static, `web/public/robots.txt`):

  ```
  User-agent: *
  Disallow: /api/
  Disallow: /mcp
  ```

  No `Crawl-delay` (Google ignores it), no `noindex` lines (not part of the standard), no sitemap.
- **AI crawlers are not blocked (owner decision, 2026-12-18).** No groups for `GPTBot`, `ClaudeBot`, `Google-Extended`, `Applebot-Extended`, `CCBot`, `meta-externalagent` or other AI user agents: they follow the same `User-agent: *` rules as every crawler. A test fails if robots.txt names an AI user agent or disallows `/`, so the decision is changed on purpose, not by accident.
- **API and MCP `noindex`:** the shared response builder in the inbound HTTP adapter adds `X-Robots-Tag: noindex` to every function response; `health` and `mcp`, which build their own `Response`, add it too.
- **Private app pages:** a `netlify.toml` `[[headers]]` rule per private path sets `X-Robots-Tag: noindex`; whether Netlify applies it when the path is served through the SPA fallback is checked on a deploy preview. The web router sets the robots meta tag on private routes and removes it on `/login` (ADR-0008: a small effect-free helper called from the route components or the router's route data, no `useEffect`).
- **llms.txt** (static, `web/public/llms.txt`): H1 site name, a one-line summary in a blockquote, short sections (What this is, Access, Please don't, API contract link). Plain English, advice only.
- **security.txt** (static, `web/public/.well-known/security.txt`, served as `text/plain; charset=utf-8`): `Contact:` (the owner chooses the address or a GitHub security advisory URL), `Expires:` (ISO 8601, under a year ahead; renewing it is a yearly task), `Canonical:` the production URL. The build must copy `web/public/.well-known/` into `web/dist`.

## Testing Decisions

- Handler tests assert `X-Robots-Tag: noindex` on a JSON route response, on `health` and on `mcp` (a real function response, not a `netlify.toml` parse).
- A test reads `web/public/robots.txt` (exactly the two disallows), `llms.txt` (exists, names the forbidden actions, links the contract) and `.well-known/security.txt` (has `Contact`, an `Expires` in the future, `Canonical`), and checks the `netlify.toml` private-path header rules.
- Web screen test: private routes set the robots meta tag; `/login` does not.
- Under `npm run dev:local:web`: the three files answer 200 as files (not `index.html`), and the function headers are present. Netlify Dev header handling is not authoritative, so the private-path header is confirmed on a deploy preview with curl, plus the Google Search Console robots.txt report and URL Inspection after release.

## Out of Scope

- A sitemap, `humans.txt`, `ai.txt` (not standards).
- Blocking or opting out of AI training crawlers: decided against (Implementation Decisions).
- The IETF AIPREF `Content-Usage` signals and the shared `__usage_ai-training` robots token: still drafts; no opt-out signal is published.
- Blocking user-triggered agents (they may ignore robots.txt by design); access control stays with tokens and the bot check.

## Further Notes

- Research note (local, not committed): `.scratch/research/crawler-and-agent-guidance-standards.md`. Key primary sources, opened 2026-12-18:
  - [RFC 9309, Robots Exclusion Protocol](https://www.rfc-editor.org/rfc/rfc9309.html); [Google: how robots.txt is interpreted](https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt)
  - [Google: block indexing with noindex](https://developers.google.com/search/docs/crawling-indexing/block-indexing) (do not also disallow the page); [robots meta tag and X-Robots-Tag](https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag); [JavaScript SEO basics](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics)
  - [Netlify custom headers](https://docs.netlify.com/manage/routing/headers/): not applied to URLs handled by a function
  - [llms.txt proposal](https://llmstxt.org/); [AGENTS.md](https://agents.md/) (repository file for coding agents)
  - [RFC 9116, security.txt](https://www.rfc-editor.org/rfc/rfc9116.html)
  - AI crawler tokens: [OpenAI](https://developers.openai.com/api/docs/bots), [Anthropic](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler), [Google-Extended](https://developers.google.com/crawling/docs/google-extended), [Applebot](https://support.apple.com/en-us/119829), [Perplexity](https://docs.perplexity.ai/guides/bots), [CCBot](https://commoncrawl.org/ccbot), [Meta](https://developers.facebook.com/docs/sharing/webmasters/web-crawlers/); [IETF AIPREF drafts](https://datatracker.ietf.org/wg/aipref/documents/)
- Tickets: `issues/01-robots-llms-security-and-noindex.md`.
