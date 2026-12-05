# 03: Learners answer the feedback survey

**What to build:** In `feedback-survey`, a learner sees the survey form in place of "coming soon".

**The form:**
- **The statements** come from the pinned pack's `perceptionSurvey.items` (`usePinnedPack`), in pack order.
- **Each statement** is a `fieldset` whose `legend` is the prompt, with five radio choices: "Highly disagree", "Disagree", "Neutral", "Agree" and "Highly agree". They send 1–5, kept as named constants.
- **Comments** are optional, in a `textarea` with a live word count against 1,000 words. The count uses the same `word-count` npm package as the server.
- **"Send my answers"** stays disabled until every statement is rated. A polite hint says "N statements left".
- **The request.** `POST …/survey` uses the participant's token. The body is `{ responses: { [itemId]: 1..5 }, comments? }`, with `comments` trimmed and sent only when it isn't blank.

**After sending:**
- "Thanks, your answers are in." replaces the form.
- The same message shows when the state's own participant has `surveySubmitted: true` (after a reload), or when a 409 `SURVEY_ALREADY_SUBMITTED` comes back. A 409 is never shown as an error.

**Refusals,** with the ratings kept:

| Refusal | Sentence |
|---|---|
| 409 `PHASE_CLOSED_FOR_SUBMISSIONS` | "The survey has closed." |
| 403 `PARTICIPANT_HAS_LEFT` | "You've left this game." |
| 422 `SURVEY_COMMENTS_TOO_LONG` | "Keep comments to 1,000 words or fewer.", with focus on the comments |
| 409 `CONCURRENT_UPDATE_CONFLICT` | "Try again." |
| 400 | "We couldn't send that. Try again." |
| network failure | the network sentence |

A 403 `FORBIDDEN_ROLE` shows the no-seat screen.

**No survey.** A pack whose `perceptionSurvey` is null or has no items shows "This game has no feedback survey." and no form, so it never submits.

**What the screen says about privacy.** It never says "anonymous". It may say the teacher sees only who has answered.

**Supporting code:**
- `submitSurvey` and `useSubmitSurvey`, which invalidates the state.
- A pure survey domain module: all rated, how many are left, the body, the word count and the refusal sentences.
- `sessionScreenReplies` serves the pinned pack for `feedback-survey`.
- The pack fixtures gain a multi-statement survey.

**Blocked by:** 01 (The session knows whether there's a survey and who has answered)

**Status:** done

**Spec:** `../spec.md`

- [x] Domain test: all rated and how many are left; the exact body, with comments trimmed and left out when blank; the word count at the 1,000 boundary; each refusal sentence.
- [x] Screen test: rows come from the pinned pack in order (the request goes to `…/versions/{packVersion}`); Send is disabled until all rows are rated; the recorded body is exact.
- [x] Screen test: thanks after the 201; thanks for a state with `surveySubmitted: true`; thanks for a 409 "already submitted".
- [x] Screen test: each refusal shows its sentence with the ratings kept; the 422 moves focus to the comments.
- [x] Screen test: a pack with no survey shows the notice and records no survey request.
- [x] Manual check: a learner rates every statement of the built-in pack, sends, reloads, and still sees the thanks.

## Comments

**Built (2026-12-05).**
- **Domain (`web/src/domain/feedback-survey.ts`).** Named Likert constants `LIKERT_HIGHLY_DISAGREE` (1) through `LIKERT_HIGHLY_AGREE` (5) and `SURVEY_SCALE` with the paper's exact labels; `remainingStatements`, `allStatementsRated` (false when a pack has no statements), `remainingHint` (singular/plural), `surveySubmission` (pack order, trimmed comments omitted when blank), `MAX_SURVEY_COMMENT_WORDS` (1,000) + `commentWordCount` / `commentsTooLong` using the `word-count` (`^0.3.1`) npm package added to `web/package.json` (matching the server), `surveyItems`, `surveyRefusalSentence`, `isSurveyAlreadySubmitted`, and `isCommentsTooLongError`. Documented in `web/src/domain/README.md`.
- **API & hooks.** `submitSurvey` + `SurveySubmissionReceipt` in `web/src/api/sessions-api.ts` (`POST /api/v1/sessions/{sessionId}/survey` with participant Capability Token). `useSubmitSurvey` in `web/src/features/game-session/session-hooks.ts` invalidates session state on 201 and on 409 `SURVEY_ALREADY_SUBMITTED`, and clears the seat on 403 `FORBIDDEN_ROLE` (`isSeatRefused`).
- **Learner screen (`web/src/features/game-session/views/LearnerSurveyView.tsx`).** Routed for `screen.view === "survey"` when `seat.role === "participant"` in `SessionShellPage.tsx` (instructor stays on `ComingSoonView` for Ticket 04). Reads statements from `usePinnedPack(state.packId, state.packVersion)` in pack order, each rendered as a `fieldset`/`legend` with 5 labelled radio inputs; optional comments `textarea` with live `N / 1,000 words` counter; `"Send my answers"` disabled until every statement is rated with polite `"N statements left"` hint; honest privacy note ("Your teacher sees only who has answered, not your answers.", never "anonymous"). Shows `"Thanks, your answers are in."` on 201, reload (`me.surveySubmitted === true`), or 409 `SURVEY_ALREADY_SUBMITTED` (never shown as an error). Refusals show their learner sentence in `ErrorBanner` (`role="alert"`) while keeping ratings and comments; 422 `SURVEY_COMMENTS_TOO_LONG` moves focus to the comments textarea; 403 `FORBIDDEN_ROLE` drops the seat to the no-seat screen; packs with `perceptionSurvey: null` or `items: []` show `"This game has no feedback survey."` with no form. Added `.survey-form`/`.survey-item`/`.survey-scale`/`.survey-choice` styles in `web/src/styles.css`.
- **Test support.** `packDetail()` in `web/tests/support/pack-fixtures.ts` now carries 3 survey statements (`s1`–`s3`); `session-fixtures.ts` gained `surveyReceiptReply`; `sessionScreenReplies` in `web/tests/support/session-replies.ts` (and `session-replies.test.tsx`) serves `pinnedPackReplies()` for `feedback-survey` when `role === "participant"`.

**For later tickets.** Ticket 04 (teacher view in `feedback-survey`) should replace the instructor branch of `case "survey"` in `SessionShellPage.tsx` (currently `ComingSoonView`), widen `needsPinnedPack` in `web/tests/support/session-replies.ts` from `phase === "feedback-survey" && role === "participant"` to `phase === "feedback-survey"` once the teacher view calls `usePinnedPack`, and update the `feedback-survey` / `instructor` row in `session-replies.test.tsx` to include `PINNED_PACK`.

**Red → green cycles.**
1. `feedback-survey.test.ts` (scale constants 1–5, `remainingStatements`, `allStatementsRated`, `remainingHint`, empty survey = never ready) → red (module did not exist). Green: scale constants and completion helpers in `web/src/domain/feedback-survey.ts`.
2. `feedback-survey.test.ts` (`surveySubmission` with blank/trimmed comments, `commentWordCount` / `commentsTooLong` at 1,000 / 1,001 words via `word-count`) → red (`surveySubmission is not a function`, `MAX_SURVEY_COMMENT_WORDS` undefined). Green: body builder and `word-count` integration.
3. `feedback-survey.test.ts` (`surveyItems`, `surveyRefusalSentence` for all 6 refusals + fallback, `isSurveyAlreadySubmitted`, `isCommentsTooLongError`) → red (functions not defined). Green: refusal helpers in `feedback-survey.ts`.
4. `learner-survey.test.tsx` (pinned pack URL & statement order, 5 radios per fieldset, Send disabled + `"N statements left"`, live word count, exact POST body with/without comments, thanks on 201 + state invalidation) + `session-replies.test.tsx` (`feedback-survey` participant) → red (`ComingSoonView` still rendered, no pinned pack request). Green: `submitSurvey`, `useSubmitSurvey`, `LearnerSurveyView`, `SessionShellPage` routing, and styles.
5. `learner-survey.test.tsx` remaining screen tests (reload `surveySubmitted: true` vs classmate submitted, 409 `SURVEY_ALREADY_SUBMITTED`, all 5 error refusals keeping ratings, 422 moving focus to comments, 403 `FORBIDDEN_ROLE` no-seat screen, null & empty `perceptionSurvey` notice with zero POSTs) — added after slice 4 and passed directly against the implemented view.

**Checks.** `typecheck` ok; `typecheck:web` ok; `vitest --no-file-parallelism` 106 files / 1,589 tests pass (+2 files, +30 tests); `lint` 29 (baseline); `lint:web` clean; `lint:boundaries` 6 (baseline, 0 in `web/src`); `build:web` ok (Vite bundles `word-count` cleanly, 166 modules, 472.11 kB JS).

**Manual check** (verify-diabe-teach-web, `dev:prototype`, no `VITE_API_KEY`, run `sv03-20261205T2045`, evidence in `.verification/sv03-20261205T2045/learner-survey/`). `vweb doctor` healthy. Teacher created a `diabe-teach` 1.0.0 session via `vapi`; learner `Asha` joined by room code in real headless Chrome (CDP) and followed the game into `Feedback survey`. Verified all 9 built-in statements rendered in order, `"Send my answers"` disabled with `"9 statements left"`, `"0 / 1,000 words"`, honest privacy note (no `"anonymous"`). Rated all 9 statements and entered a 7-word comment (`"7 / 1,000 words"`, Send enabled), clicked `"Send my answers"` (`POST …/survey -> 201`, state refetched), and saw `"Thanks, your answers are in."` with the form removed. Reloaded the page and confirmed `"Thanks, your answers are in."` still showed with no form and no error alert. Confirmed from the instructor view via `vapi` `GET /api/v1/sessions/:id` that `state.participants[0].surveySubmitted === true`. Inspected all 4 PNG screenshots (`13-survey-empty.png` through `16-survey-thanks-reloaded.png`); no tokens shown. Cleaned up via `cleanup.sh` (ports 8888 and 5173 free, `vars.json` deleted).
