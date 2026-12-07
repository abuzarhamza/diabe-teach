# 02: A teacher saves a new version of a pack with a quiz

**What to build:** "Edit → save as new version" works for a pack that has an Assessment Instrument (Pretest/Posttest questions), because the teacher's own pack read now includes the answer keys. Supersedes teacher-login 09.
- **API.** In the pack-read use case, a verified **Account Token** is entitled to the answer keys (`correctIndex`, `explanation`) on both pack reads, exactly as an instructor **Capability Token** is. Participant Capability Tokens and anonymous callers stay redacted. An Account Token that fails verification is a 401, as for any bad bearer token today. The pack list is unchanged. Keep the change inside the application layer (`lint:boundaries` stays at 6).
- **Contract.** OpenAPI's summaries/descriptions of both reads say who sees the answer keys (instructor Capability Token or Account Token; never participants or anonymous). Regenerate request schemas if descriptions flow in; update Bruno and api-docs.
- **Web.** No editor logic change is expected: the new-version body already copies the base pack's assessment instrument. A screen test proves the request body now carries the answer keys.

**Blocked by:** None (can start immediately; run after 01, which edits the same contract)

**Status:** done

**Spec:** `../spec.md`

- [x] Handler test: Account Token → `correctIndex` and `explanation` on both reads.
- [x] Handler test: participant Capability Token and anonymous → no answer keys; invalid Account Token → 401.
- [x] Handler test: a new version built from the teacher's read of a pack with a quiz, version bumped, registers (201) and keeps the answer keys.
- [x] Screen test: Pack Editor "save as new version" on a pack with a quiz sends each question's `correctIndex` and `explanation`.
- [x] BDD: the teacher-account / pack journey that reads packs passes alone on `dev:local`.
- [x] Mark `.scratch/teacher-login/issues/09-new-version-of-pack-with-quiz.md` done, pointing here.
- [x] All checks no worse (as in 01).

## Comments

**Built (2026-12-07).**
- **The spec's assumption didn't hold.** It said the pack reads' auth "already accepts either token". It didn't: each route took one scheme, the two reads were `BearerAuth` only, so an Account Token got 401 there. And the web sent no token on pack reads at all. So the change is in three places, not only the use case:
  - **Auth middleware** gains `bearerScheme: "BearerOrAccountAuth"`, used only by the two pack reads. It tries the Capability Token verifier, then the Account Token one, and sets whichever verified (`event.auth` or `event.account`). A token that is neither is 401 `UNAUTHORIZED_TOKEN` ("…capability or account token."), logged with scheme `BearerOrAccountAuth`. Never the anonymous view.
  - **Use case** (the decision, application layer): `GetCurriculumPackByIdQuery.verifiedAccount`; a verified account is the `teacher` caller role, which gets answer keys like `instructor`. Participants and anonymous stay redacted. List unchanged. `lint:boundaries` stays at 6.
  - **Web**: `getPackById(packId, auth?)`. `usePack` (Pack Detail and the new-version editor) and `useFetchPack` ("Copy its words") send `accountAuth()`. These screens are teacher-only. `usePinnedPack` (game screens, learners) still sends no token, so a learner never gets keys, and `getPackVersion` is unchanged. The editor logic is unchanged. A 401 on these reads now signs the teacher out (the Account-Token rule in `http-client.ts`).
- **Contract.** OpenAPI: both reads list `AccountAuth` as a third security alternative, and their summaries and descriptions say who sees `correctIndex`/`explanation`. `PublicAssessmentQuestion` field descriptions match. Request schemas regenerated (descriptions only). Bruno `02-get-pack-by-id.bru` and `07-get-pack-version.bru` docs are rewritten (the old text named a non-existent `correctOptionIndex`). `api-docs.html` regenerated. `docs/agents/api-architecture.md` lists the new scheme. No route or operation count changed.
- **Changed existing tests (deliberately).**
  - `pack-detail.test.tsx` pinned "without sending the Account Token". It now expects the Account Token.
  - `instructor-accounts.test.ts` used the pack read as its example of a Capability-Token-only route. It now uses `GET /sessions/{id}` for the cross-kind 401 and the Capability Token acceptance (404 for an unknown session). A third case shows the pack read accepts the Account Token.
- `.scratch/teacher-login/issues/09-…` marked done, pointing here.

**Red → green cycles** (`tests/functions/pack-read-answer-keys.test.ts` unless named):
1. "show a signed-in teacher (Account Token) … on the latest read". Red: `expected 401 to be 200`. Green: the `BearerOrAccountAuth` scheme on both reads, plus the use case's `teacher` role.
2. "… on the exact Pack Version read too". Cycle 1 had wired both handlers, so I proved red by removing the version handler's scheme: `expected 401 to be 200`. Then I restored it.
3. "never show a learner … or an anonymous caller the answer keys". This pins existing behaviour. I proved it by forcing `includeAnswerKeys` to `callerRole !== "anonymous"`, then to `true`. Each time it failed with `to not have property "correctIndex"`. Then I restored the code.
4. "refuse an invalid or expired Account Token with 401 … never falling back". This pins behaviour. I proved it by disabling the neither-verified throw: `[[200, undefined], …]` vs `[[401, 'UNAUTHORIZED_TOKEN'], …]`. Then I restored it.
5. "let a teacher register a new version built from their read …". Proved by restoring the old `instructor`-only rule. It failed on the keys: the register still answered 201, but the new version had lost the keys. That is the silent loss the ticket describes.
6. `web/tests/features/packs/pack-editor.test.tsx` "reads the pack with the Account Token and sends each question's correctIndex and explanation". The fake server serves the keys only with the Account Token. Red: the body's keys were `undefined`. Green: `usePack`/`useFetchPack` send `accountAuth()`.
7. `tests/bruno-collection-drift.test.ts` "both pack read docs say an Account Token sees the answer keys…". Red: missing `**Account Token**`. Green: the Bruno docs.

**Checks.**
- typecheck, typecheck:web, build:web: pass.
- vitest `--no-file-parallelism`: 109 files, 1610 tests, all pass.
- lint: 29 (baseline). lint:web: clean. lint:boundaries: 6 (baseline).
- BDD `teacher-account-journey` alone on `dev:local`: 16 scenarios, 199 steps passed.
- Manual check `verify-bb02-quiz-version` on dev:prototype, without `VITE_API_KEY`:
  1. Set up through `vapi`: signed up a teacher and registered `quiz-pack` 1.0.0 with Diabe-teach's 10-question quiz. The teacher's API read had `correctIndex`; the anonymous read had none.
  2. In Chrome: signed in, opened Pack Detail, then "Edit → save as new version" (heading "… → save as v1.1.0"), then Publish: `POST /api/v1/packs -> 201`, landing on `/packs/quiz-pack`.
  3. API read of 1.1.0 with the Account Token: all 10 questions keep `correctIndex` and `explanation`. Anonymous read of 1.1.0: questions without keys.
