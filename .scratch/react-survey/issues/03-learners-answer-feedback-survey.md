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

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Domain test: all rated and how many are left; the exact body, with comments trimmed and left out when blank; the word count at the 1,000 boundary; each refusal sentence.
- [ ] Screen test: rows come from the pinned pack in order (the request goes to `…/versions/{packVersion}`); Send is disabled until all rows are rated; the recorded body is exact.
- [ ] Screen test: thanks after the 201; thanks for a state with `surveySubmitted: true`; thanks for a 409 "already submitted".
- [ ] Screen test: each refusal shows its sentence with the ratings kept; the 422 moves focus to the comments.
- [ ] Screen test: a pack with no survey shows the notice and records no survey request.
- [ ] Manual check: a learner rates every statement of the built-in pack, sends, reloads, and still sees the thanks.
