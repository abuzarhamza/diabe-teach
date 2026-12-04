# 01: Read the exact Pack Version a game was played with

**What to build:** `GET /api/v1/packs/{packId}/versions/{version}` returns that exact Pack Version.
- **Shape and redaction.** The response has the same `CurriculumPackDetail` shape as `GET /packs/{packId}`, with the same redaction: without a token, the assessment answer key is withheld.
- **Unknown version.** A version that was never registered gets 404 `PACK_NOT_FOUND` with `details { packId, version }`.
- **Route.** One new route file with its own `config.path` and method, under the packs implementation folder. It is wrapped in `createApiHandler` with the same auth as the pack-by-id read, and calls the repository's existing `findByIdAndVersion`. No `netlify.toml` redirect is involved.
- **OpenAPI.** A new operation, `getCurriculumPackVersion`, with path parameters `packId` and `version`.

In the web:
- **API call.** The packs API module gains `getPackVersion(packId, version)`, which sends no token.
- **Hook.** `usePinnedPack(packId, packVersion)` fetches the pack once and caches it by id and version. When the state has no `packVersion` (sessions from before versions were pinned), it falls back to the latest-version read.

**Blocked by:** None (can start immediately)

**Status:** done

**Spec:** `../spec.md`

- [x] Route/use-case test: after a newer version is registered, the route returns the older version's exact content.
- [x] Route test: with no token the answer key is withheld, exactly as in the pack-by-id read.
- [x] Route test: an unknown version gets 404 `PACK_NOT_FOUND` with `{ packId, version }`; an unknown pack gets 404 too.
- [x] Route test: `GET /packs/{packId}` is unchanged, and the two paths don't shadow each other.
- [x] Hook test: `usePinnedPack` requests `…/versions/{packVersion}`, and falls back to the latest-version read only when `packVersion` is missing.
- [x] Contract and generated-schema tests stay green; `typecheck:web` passes.

## Comments

**Built (2026-11-28).**
- `GET /api/v1/packs/{packId}/versions/{version}`: `netlify/functions/get-pack-version.ts` (`config.path` `/api/v1/packs/:packId/versions/:version`, GET), implemented in `netlify/functions/packs/get-pack-version.ts`, which is wrapped in `createApiHandler` with the pack-by-id auth.
- **No new use case.** `GetCurriculumPackByIdUseCase` takes an optional `version` in its query. With a version it calls `findByIdAndVersion`, and it redacts and resolves roles exactly as the latest read does.
- `PackNotFoundError(packId, version?)` puts `{ packId, version }` in `details`. A malformed pack id with a version gets the same 404 and details.
- **OpenAPI.** Added `getCurriculumPackVersion` and regenerated the request schemas. Added Bruno `03-Curriculum-Packs/07-get-pack-version.bru` with a new `packVersion` env var, regenerated `api-docs.html`, and bumped the operation and route counts in `bruno-collection-drift` and `openapi-response-schemas` (which also checks the 200 and 404 shapes). The verify-diabe-teach-api route table lists the new route.
- **Web.** `getPackVersion(packId, version)` in `api/packs-api.ts` sends no token. `usePinnedPack(packId, packVersion)` in `pack-hooks.ts` uses key `packKeys.version(id, v)` and `staleTime: Infinity`, because a registered version never changes. With no `packVersion`, it falls back to `getPackById` under `packKeys.detail(id)`, the same cache as Pack Detail.

**For later tickets (02-04, 06, 11).**
- **Fake-fetch replies.** Screen tests must serve `GET /api/v1/packs/{id}/versions/{v}`, or the latest-read path if the state fixture has no `packVersion`. Check which one the fixture triggers.
- **Hook tests.** `web/tests/features/packs/pinned-pack.test.tsx` is the first `renderHook` test. Screen tests should still assert on visible text.

**Live check.** On `dev:local` against real Netlify routing:
- `/versions/1.0.0` returned 200 with the key withheld.
- `/versions/9.9.9` and `nope/versions/1.0.0` returned 404 `PACK_NOT_FOUND` with `{ packId, version }`.
- `/packs/diabe-teach` still returned 200.

**Not done.** No web manual check, because no screen uses the hook yet. Ticket 03 is the first.
