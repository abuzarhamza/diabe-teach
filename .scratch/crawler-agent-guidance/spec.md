# Spec: robots.txt, agents.md and noindex on the API

**Status:** ready-for-agent

**Related specs:** `../teacher-bot-check/spec.md`, `../transactional-email/spec.md`, `../teacher-email-verification/spec.md` (split from one spec on 2026-12-18).

## Problem Statement

Crawlers and AI agents get no guidance about the live site. There is no `robots.txt`, so search engines may try to index game pages and API paths, and there is no agent-facing description of what the site is or what an agent must not do on it. API JSON could show up in search results.

## Solution

The site serves `/robots.txt` (index the sign-in page; never `/api/`, `/sessions/`, `/setup`, `/packs/new`) and `/agents.md` (a short, plain description of the site for AI agents: what it is, that every write needs a token, that agents must not create accounts, sessions or packs or submit forms for people, and where the public API contract is). Every `/api/*` response carries `X-Robots-Tag: noindex`.

## User Stories

1. As a search engine, I want `/robots.txt`, so that I index the sign-in page and skip private and API paths.
2. As a search engine, I want game pages (`/sessions/…`) excluded, so that private classroom games never appear in results.
3. As an AI agent, I want `/agents.md` at the site root, so that I know what the site is before I act on it.
4. As an AI agent, I want explicit rules (no account creation, no sessions, no form submission on a person's behalf), so that I do not misuse the site.
5. As a developer building an integration, I want `/agents.md` to point at the API contract, so that I use the documented routes.
6. As the site owner, I want API responses marked `noindex`, so that JSON never shows up in search results.
7. As the site owner, I want these files served as static files, so that the SPA fallback never replaces them with `index.html`.

## Implementation Decisions

- `robots.txt` and `agents.md` are static files in `web/public/`, so they land at the site root through `web/dist`. Real files win over the SPA fallback (it is not forced).
- `netlify.toml` gets a `[[headers]]` rule: `for = "/api/*"`, `X-Robots-Tag = "noindex"`.
- `agents.md` is written in plain English, links `docs/api/openapi.yaml` on GitHub, and repeats that writes need Capability Tokens or Account Tokens (ADR-0007).
- The repo's own `AGENTS.md` (instructions for coding agents) is a different file and does not change.

## Testing Decisions

- A test reads `web/public/robots.txt` (disallows `/api/` and `/sessions/`), checks `web/public/agents.md` exists and names the forbidden actions, and parses `netlify.toml` for the `X-Robots-Tag` rule (prior art: `tests/adapters/netlify-spa-hosting.test.ts`).
- Checked under `npm run dev:local:web`: both files answer 200 with `text/plain` / `text/markdown`, and `/api/health` carries the header.

## Out of Scope

- Blocking specific AI crawlers by user agent, or legal terms of use.
- A sitemap.

## Further Notes

- One ticket: `issues/01-robots-txt-and-agents-md.md`.
