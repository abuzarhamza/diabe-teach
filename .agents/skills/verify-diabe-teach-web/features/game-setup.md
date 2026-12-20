# Game Setup

A signed-in teacher opens `/setup` (where sign-in lands, or `Start Game with Pack` in the Pack Library). Game Setup has three numbered steps. In "Pick a topic" the teacher picks a pack: one radio per non-archived pack, named by its title, described as "v1.0.0 · 49 cards · 7 × 7 board · chains of 4+". In "How long?" they pick `Building chains` (default 5 min) and `Reviewing chains` (default 4 min), each offering 3, 4, 5, 8, 10 or 15 min, or "No timer – I'll move them on". In "Start" the checkbox `Include a feedback survey` is ticked by default (off and disabled, with "This pack has no survey.", for a pack whose `hasPerceptionSurvey` is false; react-survey 02), and a summary line reads "<title> v<version> · Building chains: 5 min · Reviewing chains: 4 min · Feedback survey: on" (or "off"; "Pick a topic in step 1." with no topic), with `Start game`. `Start game` creates a Classroom Game and opens `/sessions/<id>`: the Lobby, "Your game is open", with the Room Code, while this tab holds the instructor seat. A `?packId` naming an archived or unknown pack shows a message above the topics and preselects nothing, until the teacher picks one.

## Sub-features

- `setup-form`: `/setup` shows the three steps, the topics, the two timers with their options, and `Start game` disabled until a topic is picked.
- `setup-preselect`: `?packId=<id>` of a playable pack checks that radio. With no `?packId`, the only playable pack is checked when there is exactly one; with two or more, nothing is checked.
- `setup-unusable-packid`: `?packId` of an archived or unknown pack shows "The pack in your link can't be used: it is archived or no longer available. Pick a topic below.", checks nothing, and keeps `Start game` disabled. Picking a topic removes the message and fills the summary.
- `setup-survey-choice`: the checkbox is ticked and the summary ends "· Feedback survey: on"; unticking it makes it "off". The create body always carries `includeSurvey`. In the game, Round 2's results offer "Start the feedback survey →" (two `POST …/phase -> 200`, landing on "FEEDBACK SURVEY"; learners never see Post-test) or, without the survey, "Show results →" (one `POST …/end -> 200`, no confirm, Results). Verified 2026-12-05, run `sv02-20261205T1944` (react-survey 02; the learner tab's pills never read "POST-TEST").
- `setup-start`: `Start game` sends `POST /api/v1/sessions -> 201` and lands on the teacher's Lobby with a 6-character Room Code, with no state `GET` before it renders.

## How to get to it (user POV)

- Sign in at `http://localhost:5173/login`: `Sign in` lands on `/setup`, and so does `Create my account` with the right code on "Enter your code" (`/verify-email`, after `Create account`; see [Create a teacher account](./create-account.md)). With `SIGN_UP_EMAIL_VERIFICATION=off`, `Create account` itself lands there.
- `Continue to Game setup →` on the signed-in panel at `/login`.
- `Start Game with Pack` on the Pack Library or Pack Detail (`/setup?packId=<id>`).
- `Start a new game` on the teacher's game screen once the game is `completed`.

## Driving it with Claude in Chrome

Preconditions:

- Baseline from [README](./README.md), and `vweb doctor` is healthy. `vapi` and `vweb` are not on PATH: run them from the repo root as `node --import tsx .agents/skills/verify-diabe-teach-api/scripts/vapi.ts …` and `node --import tsx .agents/skills/verify-diabe-teach-web/scripts/vweb.ts …` (see [README](./README.md#commands)).
- A teacher account, and the non-system pack from [Pack Library](./pack-library.md) (`endocrine-intro`, registered with `vapi`), so there are two playable packs. To see `setup-unusable-packid` with an archived pack, archive it on `/packs` first (the Pack Library recipe does that in `library-archive`).

Steps:

- **`setup-form`.** Sign in and wait for `/setup` (see [SKILL.md](../SKILL.md#drive)). Read with `javascript_tool`: `.setup-head h2` is "Game setup"; the radios in `[role=radiogroup]` are `diabe-teach` and `endocrine-intro`, both unchecked; the options of the first `select` are "3 min", "4 min", "5 min", "8 min", "10 min", "15 min" and "No timer – I'll move them on"; `checkbox "Include a feedback survey"` is checked and enabled; `.sum` reads "Pick a topic in step 1."; `button.start` is disabled. `find` returns `radio "diabe-teach"`, `combobox "5 min" label "Building chains"`, `combobox "4 min" label "Reviewing chains"`, `checkbox "Include a feedback survey"` and `button "Start game"`. Screenshot.
- **`setup-unusable-packid`.** With `endocrine-intro` archived, `navigate` to `/setup?packId=endocrine-intro`. Wait for `[role=radiogroup]`. Inside `section[aria-labelledby="setup-pack-heading"]`, the `role="status"` reads the sentence above. Only `diabe-teach` is listed, unchecked, and `Start game` is disabled. Do the same with `/setup?packId=no-such-pack`: the same sentence. Then click `radio "diabe-teach"`: the message is gone, the radio is checked, `.sum` reads "Diabe-teach: Undergraduate Diabetes Mellitus Clinical Reasoning v 1.0.0 · Building chains: 5 min · Reviewing chains: 4 min · Feedback survey: on" (read with a space inserted after "v"), and `Start game` is enabled. Record and screenshot.
- **`setup-survey-choice`.** With `diabe-teach` chosen, untick `checkbox "Include a feedback survey"`: `.sum` ends "· Feedback survey: off"; tick it back on: "· Feedback survey: on". With `endocrine-intro` unarchived (no perception survey), click `radio "endocrine-intro"`: `checkbox "Include a feedback survey"` becomes unchecked and disabled, `p.note` reads "This pack has no survey.", and `.sum` ends "· Feedback survey: off". End-to-end Round 2 behavior for both choices is driven in [Feedback survey](./feedback-survey-three-tabs.md).
- **`setup-preselect`.** Unarchive the pack, then click `Start Game with Pack Diabe-teach: …` on `/packs/diabe-teach`. The path is `/setup?packId=diabe-teach`, the `diabe-teach` radio is checked and `endocrine-intro` is not.
- **`setup-start`.** `read_console_messages` with `clear: true`, then click `Start game`. Poll for `.room .code`. Read: `.hero h2` "Your game is open", `.hero .wait` "Share the room code with your class.", `.room .code` (6 characters), `.phase-pill` "PRE-TEST", the `section[aria-label="Game controls"]` holding `role="timer"` "Teacher-paced", `Start the trial round →` and `End game`, no timer in `header.top`, no "Learner controls", "0 IN THE ROOM", and Today's session "diabe-teach · v 1.0.0", "Classroom game · 2 rounds", "Class votes + teacher's final say". The console shows `POST /api/v1/sessions -> 201` and no `GET /api/v1/sessions/<id>` before the Lobby appeared. Record (with the time from click to Lobby) and screenshot. Continue with [instructor controls](./instructor-controls-two-browsers.md). Re-proved 2026-12-19 at `9242b4b`, run `maintain-web-2026-12-19-su`, for a teacher created through "Enter your code" (code `8888 8888`): the same Lobby, `POST /api/v1/sessions -> 201`.

## Gotchas

- Changing a timer means picking from a native `<select>` popup, which the screenshot tools don't show. The defaults (5 and 4 min) are enough for every recipe here; if a run needs another value, say how it was set.
- The unusable-`?packId` message is `role="status"`, not an alert. Scope the read to the "Pick a topic" section: the `Start game` banner below is a second, empty status region.
- In development the server still starts a game with an archived pack, and the System Pack always fills its board, so the 404 and 422 refusals of `Start game` can't be produced in the browser. Screen tests cover them (react-game-setup 02).
- The System Pack is always listed, so "There are no packs to pick from yet." can't be reached either.
- The step sections' accessible names include their number ("3 Start") even though it is `aria-hidden`. Find controls by their own names.
- A `javascript_tool` result field named like `isSession` is replaced with `[BLOCKED: Sensitive key]`. Name it neutrally (`onGameRoute`), or read the path from the tab context the tool prints.
- After `Start game` the game screen has no TopBar: there is no `Sign out` or `Packs` link until the game ends (`Start a new game`). `navigate` to `/setup` or `/login` to sign out.
