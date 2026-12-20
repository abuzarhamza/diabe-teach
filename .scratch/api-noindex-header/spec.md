# Spec: noindex header on API and MCP responses

**Status:** ready-for-agent

**Scope:** the API only (Netlify Functions). The React web app side is `../crawler-agent-guidance/spec.md`.

## Problem Statement

If a link to an API URL leaks (for example in a forum post), a search engine can index the JSON it returns. `robots.txt` asks crawlers not to fetch `/api/` and `/mcp`, but a URL blocked there can still be listed, and `robots.txt` is advice only.

## Solution

Every response from an API route or the MCP endpoint carries `X-Robots-Tag: noindex`, so search engines never list API JSON.

## User Stories

1. As the site owner, I want every API response marked `noindex`, so that JSON never shows up in search results.
2. As the site owner, I want the MCP endpoint's responses marked the same way, so that no endpoint is missed.
3. As the site owner, I want error responses (4xx, 5xx, the JSON 404 for unknown routes) marked too, so that nothing leaks through an error path.
4. As a developer, I want the header added in one shared place, so that a new route gets it without extra work.

## Implementation Decisions

- The header is set **in code**. Netlify does not apply `netlify.toml` header rules to URLs handled by a function ([Netlify custom headers](https://docs.netlify.com/manage/routing/headers/)).
- The shared response wrapper of the inbound HTTP adapter adds `X-Robots-Tag: noindex` to every response it returns, success or error. The health route and the MCP route build their own responses and add it too.
- The static JSON 404 for unknown `/api/*` paths is a file, so `netlify.toml` can set the header for its path.

## Testing Decisions

- Handler tests check the header on a JSON success response, a domain error response, the generic 500, the health route and the MCP route (prior art: `tests/functions/`, `tests/middy-middlewares.test.ts`).
- On a deploy preview: `curl -I` on `/api/health`, `/api/v1/packs`, `/api/v1/no-such-route` and `POST /mcp` shows the header.

## Out of Scope

- `robots.txt`, `llms.txt`, `security.txt` and `noindex` on private screens (`../crawler-agent-guidance/spec.md`).

## Further Notes

- Source: [Google: robots meta tag and X-Robots-Tag](https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag) (X-Robots-Tag works for any content type, including JSON).
- Ticket: `issues/01-noindex-header-on-every-function-response.md`.
