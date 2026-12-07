# Spec: Feedback Survey in the React web app

**Status:** ready-for-agent
**Supersedes:** the "What to build" and acceptance criteria of `.scratch/react-web-ui/issues/11-survey-view.md` (that ticket now points here).
**Depends on:**
- react-web-ui 05, Game Setup (done, in `main`)
- the pinned Pack Version read, `usePinnedPack` (react-results 01, in `main`)
- `sessionScreenReplies` (react-orientation, `aac4e4a`, in open PR #16; this branch stacks on it)

**Research:** `.scratch/research/survey-api-contract.md`, as of `cbb1f2e`.

**Decided by the user on 2026-12-05:**
- **Who has answered.** A small server change gives each learner in the session state a "survey submitted" flag. With it, the teacher can see who has answered, and a learner who reloads sees that their answers are in.
- **The teacher decides whether there is a survey.** The choice is made at Game Setup ("Include a feedback survey") and stored on the session.
- **No phase change on the server.** The web passes through the Post-test phase on the way to the survey, and "skip" ends the game into Results.
- **The paper's five labels** for the 1–5 scale.
- **Every statement must be rated** before Submit.
- **The same test seam** as before: rendered screens over the fake fetch, pure domain tests, and backend tests for the server change, test-first.

## Problem Statement

After Round 2's summary the teacher presses "Start the post-test →" and the class sees "Post-test … coming soon". The Pre-test and Post-test screens were dropped on 2026-11-30. Pressing Next again reaches "Feedback survey … coming soon".

The perception survey can't be taken. In the source paper, it is how learners say whether the game helped them: 9 statements, each rated from highly disagree to highly agree. The built-in pack already carries those 9 statements word for word, but nothing in the web app shows them.

The teacher also has no say in whether a survey happens. Some classes won't want one, and a pack may have no survey at all, yet the game always walks through both phases.

Once a survey does run, three gaps get in the way:
- **The teacher is blind.** No API tells them who has answered.
- **A reload looks like a mistake.** A learner who reloads after submitting can only find out by trying again and getting "already submitted", which reads like an error.
- **An empty submission locks a learner out.** The server accepts a survey with no ratings, then refuses that learner's real answers.

## Solution

### Server: a small change, with the contract updated in the same commit
- **Game Setup's choice.** `CreateSessionRequest` gains an optional `includeSurvey: boolean`, defaulting to `true`. It is stored on the session.
- **The state reports it.** `PublicSessionState` gains `includeSurvey: boolean`. Each participant in `participants` gains `surveySubmitted: boolean`, which is true once that learner's survey is recorded.
- **What doesn't change.** No ratings or comments become readable. The phase order is untouched (`posttest → feedback-survey → completed`). The server doesn't enforce `includeSurvey`: it is the teacher's choice, and the web follows it.

### Game Setup
- Setup gains **"Include a feedback survey"**, a checkbox that is on by default. When the chosen pack has no survey (`hasPerceptionSurvey: false`), it is off and disabled, with "This pack has no survey."
- The summary line mentions the choice.
- The create request sends `includeSurvey`.

### End of Round 2 (`round-2:round-summary`)
The teacher's Next button follows the setting:
- **With a survey:** "Start the feedback survey →". It advances twice, into `posttest` and then `feedback-survey`, so the class never sees a Post-test screen.
- **Without a survey:** "Show results →". It ends the game into Results, using the existing end call. No confirm is needed here, because the game is genuinely over.

### Post-test (`posttest`)
The phase stays on the server, so it needs a screen. This happens only if the second advance fails, or the game was moved there through the API.
- **Learners** see a plain waiting card: "Round play is over. Your teacher will start the feedback survey next."
- **The teacher's** Next button reads "Start the feedback survey →", or "Show results →" when the survey is off.

### Feedback survey (`feedback-survey`)

**The learner sees:**
- **Each statement as a row,** in pack order, from the pinned Pack Version. Each row has five choices: Highly disagree, Disagree, Neutral, Agree and Highly agree, sent as 1–5. The rows work as a labelled radio group.
- **Comments,** optional, with a live word count against the 1,000-word limit.
- **"Send my answers",** disabled until every statement is rated. A hint says how many are left.
- **After sending:** "Thanks, your answers are in." with the form gone. The same message shows after a reload, because the learner's `surveySubmitted` flag is true. A 409 "already submitted" also shows it, not an error.
- **What the screen says about privacy:** it never promises anonymity, because answers are stored per learner. It can say the teacher sees only who has answered, not the answers.

**The teacher sees:**
- "**3 of 5** learners have answered", with a tick beside each name in the roster.
- The control bar: "Finish the game →", and the timer if there is one.

**A pack without survey items** (`perceptionSurvey` null, or no items) shows "This game has no feedback survey." and no form, so it never submits. The teacher is told the same.

## User Stories

### Teacher

1. As a teacher setting up a game, I want to choose whether it ends with a feedback survey, so that I only run one when it suits my class.
2. As a teacher, I want the survey choice turned off and explained when the pack has no survey, so that I'm not offered something that can't work.
3. As a teacher, I want my choice repeated in the Setup summary, so that I can check it before starting.
4. As a teacher ending Round 2, I want the Next button to say exactly where it goes ("Start the feedback survey →" or "Show results →"), so that I know what happens next.
5. As a teacher who chose a survey, I want the class taken straight to it after Round 2, without an empty Post-test screen, so that nobody waits on a blank page.
6. As a teacher who chose no survey, I want Round 2's summary to lead straight to Results, so that the game ends cleanly.
7. As a teacher during the survey, I want to see how many learners have answered, and who, so that I know when to move on.
8. As a teacher, I want never to see learners' individual answers in the app, so that learners can answer honestly.
9. As a teacher, I want "Finish the game →" during the survey, so that I can end it when the class is done.
10. As a teacher whose game somehow sits in the Post-test phase, I want a Next button that takes me to the survey (or to Results), so that I'm never stuck.

### Learner

11. As a learner, I want to see each survey statement with five clear choices from "Highly disagree" to "Highly agree", so that I can answer quickly.
12. As a learner, I want the statements in the order the pack gives them, and exactly the ones from the pack my game used, so that the survey matches the game.
13. As a learner, I want "Send my answers" disabled until I've rated every statement, with a count of how many are left, so that I don't send an incomplete survey and lock myself out.
14. As a learner, I want to add optional comments, with a word count showing the 1,000-word limit, so that I can say more without being refused.
15. As a learner, I want "Thanks, your answers are in." after sending, so that I know it worked.
16. As a learner who reloads after sending, I want to see that my answers are in, not the form again or an error, so that I'm not confused.
17. As a learner, I want to keep my ratings if sending fails, so that I can try again.
18. As a learner who left the game, I want to be told I can't send answers, so that I understand why.
19. As a learner whose sending arrives after the teacher finished the game, I want to be told the survey has closed, so that I know why it didn't count.
20. As a learner in a game without a survey, I want to be told there is none, so that I'm not left waiting.
21. As a learner, I want the screen to be honest about who sees my answers, so that I can trust it.
22. As a learner using a keyboard or screen reader, I want each statement read as one labelled group of five choices, with progress announced, so that I can answer without a mouse.

### For the people building the app and the API

23. As a developer, I want `includeSurvey` on the session and in the state, so that every client follows the teacher's choice.
24. As a developer, I want each participant's `surveySubmitted` in the state, so that no client has to guess from a 409.
25. As a developer, I want the contract to describe the survey route as it really behaves, so that the next client isn't misled. That means:
    - it is participant-only
    - partial answers are accepted
    - unknown ids are dropped
    - the timer closes nothing
    - the 409 means "already in"
26. As a developer, I want the rules as pure functions, so that they are tested without a browser:
    - all rated
    - how many are left
    - the request body
    - the word count
    - the refusal sentences
    - the Next behaviour at Round 2's end
27. As a developer, I want a survey fixture with several statements, plus receipt fixtures, so that tests use realistic data.

## Implementation Decisions

### API (one ticket, test-first)
- **`CreateSessionRequest`** gains optional `includeSurvey: boolean`, defaulting to `true`. It is stored on the `GameSession` and persisted, with no migration: sessions stored before this change read as `true`.
- **`PublicSessionState`** gains required `includeSurvey: boolean`. `SessionParticipantView` gains required `surveySubmitted: boolean`, taken from the stored survey responses. The projector fills both.
- **`submitPerceptionSurvey`** behaviour is unchanged. Its contract description now states:
  - it is participant-only
  - any subset of known item ids is recorded, unknown ids are dropped, and `recordedItemCount` counts the kept ones
  - an empty `responses` is accepted
  - `phaseEndsAt` doesn't close the survey; only leaving the phase does
  - a second submission gets 409 `SURVEY_ALREADY_SUBMITTED`
- **Error codes.** The unreachable `INVALID_SURVEY_RESPONSE` is recorded only: the request schema answers first. The error message that says "Chain submissions…" for the survey is fixed to name the survey. The code doesn't change.
- **Generated module.** Regenerate the request-schema module (`CreateSessionRequest` changes). The contract, generated-schema and Bruno tests stay green. Bruno and the api-docs are updated for the new fields.

### Web: Game Setup
- The checkbox "Include a feedback survey" is on by default. It is disabled and off, with "This pack has no survey.", when the chosen pack's `hasPerceptionSurvey` is false.
- The summary line includes the choice.
- `includeSurvey` is always sent.
- The Game Setup domain gains the rule, and its body builder adds the field.

### Web: session phases and controls
- **The Next label** in `round-2:round-summary` follows `state.includeSurvey`:
  - true: "Start the feedback survey →", which advances twice in sequence. If the second advance fails, the game sits in `posttest`, whose screen covers it.
  - false: "Show results →", which calls the existing end-game call without the two-click confirm.
- **In `posttest`**, the teacher's Next reads "Start the feedback survey →" (one advance) or "Show results →" (end).
- **The phase-label and Next rules** live in `session-phase` and `phase-actions` as pure functions of the phase and `includeSurvey`.
- **The stale label** "Start the post-test →" is gone.

### Web: views
- **`posttest`** routes view `"assessment"` to a waiting card for both roles, not "coming soon".
- **`feedback-survey`** routes view `"survey"` by role:
  - **Learner:**
    - The survey form comes from the pinned pack's `perceptionSurvey.items`. Each item is a `fieldset` with a `legend` holding the prompt, and five radio choices labelled with the paper's words. The values 1–5 are written once, as named constants.
    - Comments sit in a `textarea` with a live word count. The client counts with the same `word-count` npm package the server uses, so the two agree.
    - "Send my answers" is disabled until all items are rated, with a polite hint "N statements left".
    - The submitted state comes from `participants[me].surveySubmitted`, from the 201 reply, or from a 409 `SURVEY_ALREADY_SUBMITTED`.
  - **Teacher:**
    - "N of M learners have answered", counting learners still in the game.
    - The roster with a tick per `surveySubmitted`.
    - A no-survey notice when the pack has no items.
- **API.** `submitSurvey(sessionId, { responses, comments? })` uses the participant seat's token. It sends `comments` only when it is non-blank, trimmed. `useSubmitSurvey` invalidates the session state on success.
- **Refusal sentences** use the existing code-to-sentence pattern:
  - 409 `PHASE_CLOSED_FOR_SUBMISSIONS`: "The survey has closed."
  - 403 `PARTICIPANT_HAS_LEFT`: "You've left this game."
  - 422 `SURVEY_COMMENTS_TOO_LONG`: "Keep comments to 1,000 words or fewer.", with focus on the comments
  - 409 `CONCURRENT_UPDATE_CONFLICT`: "Try again."
  - 400: "We couldn't send that. Try again."
  - a network failure: the network sentence

  A 409 `SURVEY_ALREADY_SUBMITTED` is treated as success. A 403 `FORBIDDEN_ROLE` shows the no-seat screen.
- **Test support.** `sessionScreenReplies` serves the pinned pack for `feedback-survey`. The pack fixtures gain a multi-statement survey.
- **Lint rules.** No `useEffect` and no `flushSync`. The words follow the glossary: "feedback survey" and "perception survey", never "quiz".

## Testing Decisions

- **A good test checks only what users see and what goes over the wire:** text, radio states, enabled and disabled controls, focus, and the requests the fake fetch records. Tests are written red before green, at the agreed seams.
- **Backend tests:**
  - **`includeSurvey`:** defaults to true, is stored and echoed in the state, and is false when sent false.
  - **`surveySubmitted`:** false before and true after one learner's submission, and per learner.
  - **The existing survey tests** stay green.
  - **BDD:** one step in the session journey asserts the flags, run alone on `dev:local`.
  - **The contract, generated-schema and Bruno drift tests** stay green.
- **Domain tests:**
  - all rated, and how many are left
  - the request body: every item, comments trimmed, and left out when blank
  - the word count at the 1,000-word boundary, matching the server's package
  - the Next label and action for `round-2:round-summary` and `posttest`, with and without the survey
  - the refusal sentences
  - the Setup rule that a pack without a survey disables the choice
- **Rendered screens over the fake fetch:**
  - **Setup:** the checkbox is on by default, disabled for a pack without a survey, and `includeSurvey` appears in the create body.
  - **Round 2's summary:** with the survey, two advance requests are recorded in order and the survey shows; without it, one end request is recorded and Results shows.
  - **Post-test:** the waiting card, and the teacher's Next.
  - **Learner survey:**
    - the rows come from the pinned pack, in order
    - Send is disabled until all rows are rated
    - the request body is exact
    - after the 201 the thanks message shows
    - a reload state with `surveySubmitted: true` shows the thanks message
    - a 409 "already submitted" shows the thanks message
    - each refusal shows its sentence with the ratings kept
    - the 422 moves focus to the comments
    - a pack with no survey shows the notice and no form
  - **Teacher survey:** "N of M answered", ticks, and no answers shown.
- **Live check:** a new feature in `verify-diabe-teach-web`, added through `maintain-verification-skill`, run on `dev:prototype` with no `VITE_API_KEY`, in three tabs:
  1. A game with the survey: two learners play to Round 2's summary, then the teacher starts the feedback survey.
  2. One learner answers, and the teacher sees 1 of 2 with a tick.
  3. The learner reloads and still sees the thanks message.
  4. The teacher finishes the game into Results.
  5. A second game without the survey: Round 2's summary leads straight to Results.

## Out of Scope

- **Showing survey answers or summaries to anyone,** whether a teacher view or an export. No read route exists, and answers stay unreadable.
- **Anonymity guarantees.** Answers are stored per learner, so the screen promises only what is true.
- **Removing the `posttest` phase from the server's flow,** or skipping it on the server. The user chose to keep the phase order.
- **Enforcing `includeSurvey` on the server,** such as refusing to advance into the survey. The web follows the setting.
- **Editing a submitted survey.** There is no route for it.
- **Scale labels per pack.** Every pack uses the paper's labels.
- **Pre-test and Post-test screens** (ticket 06, dropped).

## Further Notes

- **The six contract/code mismatches in the research note:**
  - Fixed in the contract description: the survey phase's timer closes nothing (4); partial, empty and unknown-id submissions are accepted (5); participant-only and the order of the checks (6).
  - Fixed in a message: the wording "Chain submissions…" for the survey (2).
  - Recorded only: the unreachable `INVALID_SURVEY_RESPONSE` (1), and the generic 404 for `PACK_NOT_FOUND` (3).
- **The teacher's Setup choice replaces the earlier open question** of whether to skip or hide the Post-test phase (2026-11-30). With the survey, the web passes through Post-test. Without it, the game ends at Round 2's summary. Either way the class never sees an empty Post-test screen.
- **Results keeps showing its "not taken" test states.** The Pre-test and Post-test sections were left as they are. Hiding them is a separate small choice for the user.
