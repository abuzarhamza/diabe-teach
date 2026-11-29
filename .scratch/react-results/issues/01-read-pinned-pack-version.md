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

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Route/use-case test: after a newer version is registered, the route returns the older version's exact content.
- [ ] Route test: with no token the answer key is withheld, exactly as in the pack-by-id read.
- [ ] Route test: an unknown version gets 404 `PACK_NOT_FOUND` with `{ packId, version }`; an unknown pack gets 404 too.
- [ ] Route test: `GET /packs/{packId}` is unchanged, and the two paths don't shadow each other.
- [ ] Hook test: `usePinnedPack` requests `…/versions/{packVersion}`, and falls back to the latest-version read only when `packVersion` is missing.
- [ ] Contract and generated-schema tests stay green; `typecheck:web` passes.
