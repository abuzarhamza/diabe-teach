# 01: Pack Detail knows an archived pack

**What to build:** A teacher who opens an archived pack's Pack Detail is no longer offered "Start Game with Pack".
- **API.** Both pack reads (the pack by id, and the exact Pack Version) return a required `isArchived: boolean`, computed exactly as the pack list computes it today. True after archive, false after unarchive, and false for a pack never archived.
- **Contract.** OpenAPI documents `isArchived` on both reads. Regenerate the request-schema module if it changes; update the Bruno collection and api-docs to match (react-results 01's checklist).
- **Web.** The pack type gains `isArchived`. On an archived pack, Pack Detail hides "Start Game with Pack" and shows a status line saying the pack is archived and can't start a game, pointing to Unarchive in the Pack Library or saving a new version. "Edit → save as new version" (unless System Pack) and "Back to the Pack Library" stay. An unarchived pack's detail and a System Pack's detail are unchanged. Every fixture that serves a pack read gains the field.

**Blocked by:** None (can start immediately)

**Status:** done

**Spec:** `../spec.md`

- [x] Handler test: both reads return `isArchived` false, then true after archive, then false after unarchive.
- [x] Screen test: archived pack → no "Start Game with Pack" link, the archived status line, "Edit → save as new version" and "Back to the Pack Library" present.
- [x] Screen test: unarchived pack and System Pack → as today.
- [x] BDD: the pack feature(s) touching pack reads pass alone on `dev:local`.
- [x] Contract, generated-schema, Bruno-drift tests green; typecheck, typecheck:web, vitest, lint (29), lint:web, boundaries (6), build:web no worse.

## Comments

**Built (2026-12-07).**
- **API.** `PublicCurriculumPackDto` (and OpenAPI `CurriculumPackDetail`) gain required `isArchived`. `GetCurriculumPackByIdUseCase` passes it to `CurriculumPackProjector.toPublicDto` as a new projection option. Archiving marks only the latest Pack Version's document, so the exact-version read takes the flag from the latest version (`findById`), which is exactly what the list reports. An older version of an archived pack therefore reads `true`. The latest read uses its own pack (no extra lookup).
- **Contract.** OpenAPI documents `isArchived` on `CurriculumPackDetail`, which both reads share. The request-schema module didn't change (the detail is not a request body; regenerated anyway). Bruno `02-get-pack-by-id.bru` and `07-get-pack-version.bru` docs and tests name it, and `api-docs.html` is regenerated. No route or operation count changed.
- **Web.** `CurriculumPackDetail.isArchived` in `api/packs-api.ts`. On an archived pack, `PackDetailPage` hides `Start Game with Pack` and shows a plain `p.note`: "This pack is archived, so it can't start a game. Unarchive it in the Pack Library, or save a new version." It has no `role="status"`, because the page's ErrorBanner already owns a status region and the spec asks for plain text in the flow. Edit and Back are unchanged. `packDetail()` in `web/tests/support/pack-fixtures.ts` defaults `isArchived: false`, so every pack-read fixture built from it (pinned-pack replies included) carries it. The pack editor's register fixture serves `isArchived: false` back. The editor's body is built field by field (`packVersionInput`), so `isArchived` is never sent.
- **Verify skill.** `features/pack-library.md` gains `detail-archived` and drops the "archived detail still shows Start" gotcha.

**Red → green cycles.**
1. `tests/functions/pack-read-archived.test.ts` "report isArchived false, then true after archive, then false after unarchive": red `expected [undefined, undefined, undefined] to deeply equal [false, false, false]`. Green: DTO field, projector option, and the use case reading the latest version's flag.
2. `tests/bruno-collection-drift.test.ts` "both pack read docs name isArchived…": red `expected '# GET /api/v1/packs/:packId…' to contain '`isArchived`'`. Green: OpenAPI and Bruno docs.
3. `web/tests/features/packs/pack-detail.test.tsx` "on an archived pack, offers no game start and says why…": red `expected <a class="btn primary" …> to be null`. Green: the PackDetailPage branch and the type field.
4. Same file, "leaves an unarchived pack and a System Pack as before…": this pins existing behaviour, so it could not go red first. I proved it by temporarily forcing the archived branch on: it failed (no `Start Game with Pack Thyroid basics`), then I restored the code.

**Checks.** typecheck, typecheck:web, vitest (108 files, 1602 tests), lint (29, baseline), lint:web, lint:boundaries (6, baseline), build:web: all pass. BDD `teacher-account-journey` (the only feature reading a pack) passed alone on `dev:local`: 16 scenarios. Manual check: run `verify-bb01-archived-detail` on dev:prototype. The archived detail had no Start, the archived note, Edit and Back. After Unarchive in the library, Start was back and the note gone. The System Pack detail was unchanged. Both API reads said `isArchived: true` while archived.
