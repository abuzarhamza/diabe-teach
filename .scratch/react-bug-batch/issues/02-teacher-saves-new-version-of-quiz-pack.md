# 02: A teacher saves a new version of a pack with a quiz

**What to build:** "Edit → save as new version" works for a pack that has an Assessment Instrument (Pretest/Posttest questions), because the teacher's own pack read now includes the answer keys. Supersedes teacher-login 09.
- **API.** In the pack-read use case, a verified **Account Token** is entitled to the answer keys (`correctIndex`, `explanation`) on both pack reads, exactly as an instructor **Capability Token** is. Participant Capability Tokens and anonymous callers stay redacted. An Account Token that fails verification is a 401, as for any bad bearer token today. The pack list is unchanged. Keep the change inside the application layer (`lint:boundaries` stays at 6).
- **Contract.** OpenAPI's summaries/descriptions of both reads say who sees the answer keys (instructor Capability Token or Account Token; never participants or anonymous). Regenerate request schemas if descriptions flow in; update Bruno and api-docs.
- **Web.** No editor logic change is expected: the new-version body already copies the base pack's assessment instrument. A screen test proves the request body now carries the answer keys.

**Blocked by:** None (can start immediately; run after 01, which edits the same contract)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Handler test: Account Token → `correctIndex` and `explanation` on both reads.
- [ ] Handler test: participant Capability Token and anonymous → no answer keys; invalid Account Token → 401.
- [ ] Handler test: a new version built from the teacher's read of a pack with a quiz, version bumped, registers (201) and keeps the answer keys.
- [ ] Screen test: Pack Editor "save as new version" on a pack with a quiz sends each question's `correctIndex` and `explanation`.
- [ ] BDD: the teacher-account / pack journey that reads packs passes alone on `dev:local`.
- [ ] Mark `.scratch/teacher-login/issues/09-new-version-of-pack-with-quiz.md` done, pointing here.
- [ ] All checks no worse (as in 01).
