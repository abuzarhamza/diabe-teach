# diabe-teach web verification map

This directory is the maintained source for verifying the user-facing behavior of the diabe-teach React web app (`web/`). Read this index before driving the app, then use the matching feature file as the recipe. Launch, doctor, evidence and cleanup are in [`../SKILL.md`](../SKILL.md).

## Commands

`vapi` and `vweb` in every recipe are shorthand, **not commands on PATH**: typing `vweb doctor` in a shell gives "command not found". Run them from the repo root as:

| Shorthand | Exact invocation |
|---|---|
| `vweb …` | `node --import tsx .agents/skills/verify-diabe-teach-web/scripts/vweb.ts …` |
| `vapi …` | `node --import tsx .agents/skills/verify-diabe-teach-api/scripts/vapi.ts …` |

Or define both as shell functions at the start of **every** Bash call (shell state does not persist between calls):

```bash
vapi() { node --import tsx .agents/skills/verify-diabe-teach-api/scripts/vapi.ts "$@"; }
vweb() { node --import tsx .agents/skills/verify-diabe-teach-web/scripts/vweb.ts "$@"; }
```

Use functions, not a variable such as `W="node --import tsx …"; $W record …`: zsh does not split `$W`, so it fails with "no such file or directory" (seen in run `maintain-web-2026-12-03-or`). If `node` itself is missing, add Node 24 to PATH first (AGENTS.md "Node on PATH").

## Baseline preconditions

- `launch.sh` printed `WEB READY http://localhost:5173/login`, and `vweb doctor` (`node --import tsx .agents/skills/verify-diabe-teach-web/scripts/vweb.ts doctor`) printed `DOCTOR HEALTHY` for this run.
- The API is `dev:prototype` with an empty in-memory database: no accounts, no sessions, only the `diabe-teach` System Pack.
- `VITE_API_KEY` is not set anywhere.
- Claude in Chrome is connected. You work only in tabs you created in this run.
- `/login` shows the form `Teacher sign in`, not the signed-in panel. If an old run left an Account Token, choose `Sign out` on the panel first, and say so in the evidence.
- You never drive a server that this run did not start.

## Driving conventions

- Every recipe starts from the baseline unless its preconditions say otherwise. Use a new email per recipe, because accounts persist until cleanup.
- Find elements by role and accessible name (`find`, then a `ref`). Don't use coordinates or tab order.
- Type into fields (`computer left_click` with the ref, then `computer type`). Submit by clicking the named button.
- Wait for the result by polling for the element you expect, not with a fixed pause (see [`../SKILL.md`](../SKILL.md#drive)). After `Sign in`, wait for `/setup` before you `navigate` to any teacher route.
- Read results with one `javascript_tool` expression that returns the route and the visible text. Refusals are in the `role="status"` region inside their form. The one-time reason is the `role="alert"` above the form.
- Do API-only setup (a Game Session, a second account) with `vapi req` and `--save` (exact invocation under [Commands](#commands)). Then do the user's part in the browser.
- Treat every quoted label, sentence and command as literal.

## Proof and skip reporting

- Capture the user action and the resulting state: `vweb record` the route and visible text after each step that matters, and `vweb keep` a screenshot of the key states.
- Prove each mutation from a second view: another tab, a reload, or a read-only `vapi req`.
- A refusal is proved by its sentence and, in dev, its API code. The code alone or the sentence alone is not enough.
- Report storage only as present or absent, plus the length of a token. Never report a value.
- Record the feature ID and entry point in each evidence label.
- Report an unreachable step with what you tried and the unmet precondition. Don't report it as verified through another path.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior. It then uses exactly four H2 sections in this order.

1. `Sub-features` lists short IDs with one line for each behavior.
2. `How to get to it (user POV)` lists every user entry point.
3. `Driving it with Claude in Chrome` starts with `Preconditions:` and uses labeled bullets that pair each user action with the exact tool call and the observable result.
4. `Gotchas` lists traps that can waste or invalidate a verification run.

Keep implementation details out of the map. Name only user paths, stable handles, required state, commands and observable proof.

## Features

| Feature | Last proven |
|---|---|
| [Teacher sign in](./teacher-sign-in.md): sign in, empty field, wrong password, lockout | 2026-11-27 at `ff95b37`, run `maintain-web-2026-11-27-gs` (all bullets) |
| [Create a teacher account](./create-account.md): sign up, local refusals, email already registered, "Enter your code" (`/verify-email`: code-shape check, wrong code with tries left, re-send too soon and re-sent, ended sign-up, right code to Game Setup, `Already have a code? Enter it`) | 2026-11-27 at `ff95b37`, run `maintain-web-2026-11-27-gs` (all bullets of the old one-step sign-up); 2026-12-19 at `9242b4b`, run `maintain-web-2026-12-19-su` (all bullets except `sign-up-short-password`, unchanged by the email code; dev outbox counts by `vapi outbox`) |
| [Reset a forgotten password](./reset-password.md): `Forgot your password?` carries the email, `/reset-password` step 1 sends a code ("It works for 5 days." for any email), step 2 wrong code with tries left, passwords must match, quiet resend within a minute, right code to Game Setup, old password refused, "password was changed" email | 2026-12-23 at `7ab2c81`, run `maintain-web-2026-12-23-pr` (all bullets except `reset-have-a-code`; outbox counts by `vapi outbox`) |
| [Signed-in panel, TopBar and Sign out](./signed-in-panel-and-sign-out.md): panel at `/login`, TopBar on teacher screens, Sign out from each, second-tab sync | 2026-11-27 at `ff95b37`, run `maintain-web-2026-11-27-gs` (all bullets) |
| [Signed-out redirect to /login](./signed-out-redirect.md): signed out, expired, not accepted | 2026-11-27 at `ff95b37`, run `maintain-web-2026-11-27-gs` (all bullets; storage stand-ins for expired and not accepted) |
| [Learner joins the Lobby](./learner-join-lobby.md): join refusals, join, live roster across two tabs, waiting and keep-tab notes per role | 2026-11-27 at `ff95b37`, run `maintain-web-2026-11-27-gs` (all bullets, on a game made on `/setup`; second view from the teacher's tab instead of `vapi`; poll console lines not recorded); 2026-12-03 at `aac4e4a`, run `maintain-web-2026-12-03-or` (join-lobby only: the Lobby's How to play for both roles); 2026-12-07 at `98f95e8`, run `maintain-web-2026-12-07-bb` (`lobby-copy-learner` only: Asha alone, then with Bilal joined by `vapi`) |
| [Pack Library and Pack Detail](./pack-library.md): signed-out redirect, list, archive, show archived, unarchive, detail sections, archived detail, System Pack, Start Game with Pack | 2026-11-27 at `ff95b37`, run `maintain-web-2026-11-27-gs` (all bullets except the `vapi` archived read; the archive was seen in `Show archived` and on `/setup?packId`); 2026-12-07 at `98f95e8`, run `maintain-web-2026-12-07-bb` (`detail-archived` only, with both API reads `isArchived: true`) |
| [Pack Editor](./pack-editor.md): TopBar Packs link, New pack, paste words, upload a .csv, copy a pack's words, Remove / Clear all, multi-line typing, local refusals, publish, unique id against archived packs, Cancel, Check pack, publish warnings on detail, 409 refusal, Edit → save as new version (open, reload, publish, unarchived, hidden on System Packs, a quiz pack's answer keys kept) | 2026-11-27 on `1ccf0fe` + 01, run `proof-web-pack-editor` (01 bullets); 2026-11-27 on `98d12d7` + 02, run `proof-web-pack-editor-02` (upload, copy, remove/clear, multi-line typing); 2026-11-27 on `f2445de` + 03, run `proof-web-pack-editor-03` (Check pack, publish warnings, 409 race, buttons disabled while held); 2026-11-27 on `4b22b5e` + 04, run `proof-web-pack-editor-04` (the five `version-*` bullets); 2026-11-27 at `a342c5c`, run `maintain-web-2026-11-27` (all bullets); 2026-11-27 at `ff95b37`, run `maintain-web-2026-11-27-gs` (editor-signed-out, topbar-packs-link, editor-open, local refusals, paste, check pack, publish, publish warnings, version-open); 2026-12-07 at `98f95e8`, run `maintain-web-2026-12-07-bb` (`version-quiz-keys` only: 10 of 10 keys for the teacher's read of 1.1.0, 0 anonymously) |
| [Game Setup](./game-setup.md): the form, `?packId` preselect, archived or unknown `?packId` message, `Include a feedback survey` choice (default on, untickable, disabled for packs without a survey), Start game to the teacher's Lobby with the Room Code | 2026-11-27 at `ff95b37`, run `maintain-web-2026-11-27-gs` (all bullets); 2026-12-05 at `99a3a33`, run `maintain-web-2026-12-05-sv` (`setup-survey-choice`: `diabe-teach` on/off and `endocrine-intro` disabled with "This pack has no survey."); 2026-12-19 at `9242b4b`, run `maintain-web-2026-12-19-su` (`setup-start` only, for a teacher made through "Enter your code") |
| [Instructor controls and learner Leave, across two browsers](./instructor-controls-two-browsers.md): learner joins with the Room Code, the teacher's Lobby notes, Next phase followed within ~2 s, timed round, +1 min, Leave → "(left)", End game with Cancel and confirm, Start a new game | 2026-11-27 at `ff95b37`, run `maintain-web-2026-11-27-gs` (all bullets); 2026-11-28 at `b723290`, run `maintain-web-2026-11-28-res` (learner-joins, learner-leave, advance, timed-round and end-game re-driven for the Results landing; delays not timed); 2026-12-03 at `aac4e4a`, run `maintain-web-2026-12-03-or` (advance into the trial round, now How to play / Worked examples / Practice board; delays not timed); 2026-12-07 at `98f95e8`, run `maintain-web-2026-12-07-bb` (`lobby-teacher-copy` only: 0 then 1 learner) |
| [Learner builds and submits chains](./chain-mapping-learner.md): dealt board, build with touching picks, take back / Undo / Clear, submit with a story, My chains, duplicate blocked, round closes after the 5 s grace window (top hint gone), `+1 min` reopens with the draft | 2026-11-27 at `447f12c`, run `maintain-web-2026-11-27-cm` (all bullets; game created and advanced with `vapi`, `roundMappingSec: 90`); 2026-12-07 at `98f95e8`, run `maintain-web-2026-12-07-bb` (the top hint while building and gone after the close, on a `vapi` game with `roundMappingSec: 60`) |
| [Teacher follows the round live, across two tabs](./chain-mapping-teacher-two-tabs.md): read-only board, Learners counts, live chain list within ~2 s, Trace / Hide on board | 2026-11-27 at `447f12c`, run `maintain-web-2026-11-27-cm` (all bullets; the teacher saw the chain 0.77 s after the learner's click) |
| [Learners review classmates' chains and vote](./peer-review-learner-votes.md): classmates only, own chain absent, Approve with comment, change to Challenge, one vote kept, comments in My chains, "1 chain"/"2 chains", Vote recorded clearing | 2026-11-28 at `a171833`, run `maintain-web-2026-11-28-adj` (all bullets; three-tab game made on `/setup` with no timers; server view through a `vapi` learner); 2026-12-07 at `98f95e8`, run `maintain-web-2026-12-07-bb` (`pr-count` and `pr-vote-clears`: Round 1 on a `/setup` game, Round 2 on a `vapi` game through the two-round recipe) |
| [Teacher rules on chains in peer review, across three tabs](./teacher-ruling-three-tabs.md): To check / All, tally and voter names, required feedback, Approve and Reject lock the chain, 'still to check' down to 0, learners see the lock and their Vote recorded clear | 2026-11-28 at `a171833`, run `maintain-web-2026-11-28-adj` (all bullets); 2026-12-07 at `98f95e8`, run `maintain-web-2026-12-07-bb` (the UI ruling clearing Asha's "Vote recorded"; Bilal's chain and vote through `vapi`) |
| [Round summary: standings, winner and the round's chains, across three tabs](./round-summary-standings-three-tabs.md): winner line, ranked table with (you) rows, teacher To check column and never-checked note, read-only board and chains with tracing for both roles, server guards (round 3 standings 400, summary +1 min 409), Next to Round 2, no-winner Round 2 and Next to Feedback survey / Results | 2026-11-30 at `00f56e9`, run `maintain-web-2026-11-30-rs` (all bullets; three-tab game made on `/setup` with no timers; server guards through the API from the tabs' own seats); 2026-12-05 at `99a3a33`, run `maintain-web-2026-12-05-sv` (`rs-no-winner` Round 2 and `Start the feedback survey →` / `Show results →` Next) |
| [Trial Orientation: How to play, worked examples and the practice board, across two tabs](./trial-orientation-two-tabs.md): How to play in the Lobby for both roles, the trial round's rules with the pack's board size and minimum, the three Figure 2 examples, tracing Chain C names the broken step, the learner's practice chain passes `Check my chain` with only state polls sent, `Start Round 1 →` deals a fresh board | 2026-12-03 at `aac4e4a`, run `maintain-web-2026-12-03-or` (all bullets; teacher made with `vapi`, signed in and started the game in the UI; learner Asha in tab 2) |
| [Feedback survey: learner form, teacher progress and Setup choice, across three tabs](./feedback-survey-three-tabs.md): Setup `Include a feedback survey` toggle and disabled no-survey pack, Round 2 `Start the feedback survey →` skipping Post-test for learners, 9 pack statements on the 1–5 paper scale with live word count, thanks message surviving reload, teacher live answered count and ticked roster with no answers shown, `Finish the game →` to Results, Game 2 without survey (`Show results →` straight to Results), Post-test waiting card and no-survey pack notice | 2026-12-05 at `99a3a33`, run `maintain-web-2026-12-05-sv` (all bullets across Game 1 with 3 tabs + reload + finish, Game 2 without survey, and API-driven Post-test waiting card / `endocrine-intro` no-survey notice; 0 console errors) |
| [Learner's Results report at `completed`](./results-learner-report.md): tests with class averages and signed changes, topics crossed, keywords never used by domain from the pinned Pack Version, no heatmap or classmate data, 5 s poll | 2026-11-28 on `f67a037` + react-results 03, run `res03-learner-results` (all bullets; assessments through the API from the learner tabs, chains in the UI, ruling through `vapi`); 2026-11-28 at `b723290`, run `maintain-web-2026-11-28-res` (all bullets on the teacher-class game: teacher-made game and UI ruling instead of `vapi`; assessments with the SKILL.md `__test` helper) |
| [Teacher's class Results at `completed`](./results-teacher-class.md): class Pretest/Posttest means, blank-mean sentences, learners counted, mean topics crossed, one Board Neglect Heatmap table per round or "No learner made a chain in Round N." with labels, "n of N" and shading key, "Start a new game" | 2026-11-28 on `80d64fb` + react-results 04, run `res04-teacher-results` (teacher signed in and drove every advance and the ruling in the UI; learners' assessments through the API from their tabs); 2026-11-28 at `b723290`, run `maintain-web-2026-11-28-res` (all bullets; five middle advances clicked through the same button in one script loop); 2026-12-07 at `98f95e8`, run `maintain-web-2026-12-07-bb` (`empty-round` short path: Round 1 table and the Round 2 sentence) |
| [Solo Practice: a whole game alone, in one tab](./solo-practice.md): the `/login` Solo Practice panel signed out and signed in (no Account Token sent), straight into the trial round with a solo seat, reload kept, build chains, rule on your own chains (Approve with feedback, Not approved blank, locked "You ruled", no votes), round summaries, Round 2 on a new board, `Show results →` ends into Results without "class", `Practise again`, End game's "End your practice game?", a second tab's join refused with `SOLO_SESSION_NOT_JOINABLE`; the token each request used | 2026-12-10 at `7e96907`, run `create-solo-2026-12-10` (all bullets, one real-Chrome tab plus a second for the refusal and the signed-in teacher; tokens observed with an in-page fetch wrapper) |
