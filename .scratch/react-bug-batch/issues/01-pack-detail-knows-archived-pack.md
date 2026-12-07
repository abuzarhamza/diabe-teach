# 01: Pack Detail knows an archived pack

**What to build:** A teacher who opens an archived pack's Pack Detail is no longer offered "Start Game with Pack".
- **API.** Both pack reads (the pack by id, and the exact Pack Version) return a required `isArchived: boolean`, computed exactly as the pack list computes it today. True after archive, false after unarchive, and false for a pack never archived.
- **Contract.** OpenAPI documents `isArchived` on both reads. Regenerate the request-schema module if it changes; update the Bruno collection and api-docs to match (react-results 01's checklist).
- **Web.** The pack type gains `isArchived`. On an archived pack, Pack Detail hides "Start Game with Pack" and shows a status line saying the pack is archived and can't start a game, pointing to Unarchive in the Pack Library or saving a new version. "Edit → save as new version" (unless System Pack) and "Back to the Pack Library" stay. An unarchived pack's detail and a System Pack's detail are unchanged. Every fixture that serves a pack read gains the field.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Handler test: both reads return `isArchived` false, then true after archive, then false after unarchive.
- [ ] Screen test: archived pack → no "Start Game with Pack" link, the archived status line, "Edit → save as new version" and "Back to the Pack Library" present.
- [ ] Screen test: unarchived pack and System Pack → as today.
- [ ] BDD: the pack feature(s) touching pack reads pass alone on `dev:local`.
- [ ] Contract, generated-schema, Bruno-drift tests green; typecheck, typecheck:web, vitest, lint (29), lint:web, boundaries (6), build:web no worse.
