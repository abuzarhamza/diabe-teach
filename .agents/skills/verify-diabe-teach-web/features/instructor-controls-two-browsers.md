# Instructor controls and learner Leave, across two browsers

The teacher runs a Classroom Game from the game screen (`/sessions/<id>`, instructor seat) while learners follow it on their own screens. The teacher's control bar (`region` "Game controls") holds the phase timer, `+1 min` while the phase has a deadline, the next-phase button named by where it leads, and `End game`, which needs a second click. Every learner screen follows within about 2 s (each polls every 2 s). A learner's bar (`region` "Learner controls") holds only `Leave game`, which also needs a second click: the learner lands on `/login` and the teacher's roster shows "<name> (left)". When the game is `completed`, both screens show Results (the teacher's class Results, the learner's own report), the teacher's bar becomes `Start a new game` (`/setup`) and the learner has no controls.

## Sub-features

- `learner-joins`: a learner in a second tab joins with the Room Code shown on the teacher's Lobby; the learner sees "Teacher-paced" in the header and `Leave game`, never the game controls.
- `lobby-teacher-copy`: the teacher's Lobby shows "Waiting for classmates to join…" only while no learner is in, and never the learner note "Keep this tab open. The game screen opens by itself when your teacher starts." (react-bug-batch 03).
- `advance`: `Start the trial round →` moves the teacher's screen at once (from the reply) and the learner's on its next poll; the next label is `Start Round 1 →`.
- `timed-round`: in `round-1:chain-mapping` the teacher's bar timer counts down from 05:00 (class `clock normal`) and `+1 min` appears; the learner's header timer counts the same.
- `plus-one-min`: `+1 min` adds 60 s to the teacher's timer from the reply, and the learner's on its next poll.
- `learner-leave`: `Leave game` arms a confirm ("Leave this game?", focus on `Yes, leave the game`) that sends nothing; the confirm sends `POST /leave`, lands the learner on `/login` with no seat, and the teacher's roster shows "<name> (left)" with one fewer in the room.
- `end-game`: `End game` arms a confirm ("End the game for everyone?", focus on `Yes, end the game`) that sends nothing; `Cancel` brings `End game` back, focused; the confirm sends `POST /end`, and both screens show Results with no timer: the teacher's class Results ("The class before and after") with `Start a new game`, the learner's own report ("Pretest and Posttest").

## How to get to it (user POV)

- Teacher: start a game on `/setup` (see [Game Setup](./game-setup.md)) and stay on `/sessions/<id>`.
- Learner: on another device (here, another tab), open `/login` and use `Join a game` with the Room Code and a name.

## Driving it with Claude in Chrome

Preconditions:

- Baseline from [README](./README.md), and `vweb doctor` is healthy. `vapi` and `vweb` are not on PATH: run them from the repo root as `node --import tsx .agents/skills/verify-diabe-teach-api/scripts/vapi.ts …` and `node --import tsx .agents/skills/verify-diabe-teach-web/scripts/vweb.ts …` (see [README](./README.md#commands)).
- Tab 1 is the teacher's Lobby after `setup-start` in [Game Setup](./game-setup.md), defaults kept (Building chains 5 min). Note its Room Code.
- Seats live in each tab's `sessionStorage`, so each seat needs its own tab made with `tabs_create_mcp` (a duplicated tab copies the seat). The Account Token is shared by tabs, so a learner tab's `/login` shows the signed-in panel above `Join a game`: that's fine.

Steps:

- **`learner-joins`.** `tabs_create_mcp` (tab 2), `navigate` to `/login`, type the Room Code and `Asha` in `Join a game` and click `Join`. Tab 2 shows "You're in, Asha!", `.phase-pill` "PRE-TEST", `header.top [role=timer]` "Teacher-paced" (class `clock paced`), `region "Learner controls"` with `Leave game`, and no "Game controls". Tab 1's roster shows "A Asha" on its next poll. **`lobby-teacher-copy`:** before the join, tab 1's roster `ul[aria-labelledby="roster-heading"]` holds only the `li` "Waiting for classmates to join…"; after it, the roster is just "A Asha" (no waiting `li`), and at no point does tab 1's text contain "Keep this tab open" (tab 2's does). Record both reads. For the leave step, join a second learner `Bilal` in tab 3 the same way: all three rosters show both names and "2 IN THE ROOM".
- **`learner-leave`.** In tab 3, click `Leave game`. Read: a `group` "Leave this game?" with `Yes, leave the game` and `Cancel`, `document.activeElement` is `Yes, leave the game`, and `read_console_messages` (pattern `\[API\] POST`) shows no `/leave`. Click `Yes, leave the game`. Tab 3 is on `/login` with `Join a game`, and `cc-session-seats-v1` holds no seat (report the count only). Its console shows `POST /api/v1/sessions/<id>/leave -> 200`. Tab 1's roster reads "A Asha", "B Bilal (left)" (the `li` has class `left`) and "1 IN THE ROOM" within about 2 s; tab 2 shows the same. Screenshot tab 1. Do this in `pretest`: the roster is only on the Lobby. Then `navigate` tab 3 to `/sessions/<id>`: "You haven't joined this game".
- **`advance`.** In tab 2, install a watcher that stamps `Date.now()` when `.phase-pill` changes (a `setInterval` of 25 ms storing `{ at, pill }` on `window`). In tab 1, store `Date.now()`, then click `Start the trial round →`. Tab 1: `.phase-pill` "TRIAL ROUND", the bar holds "Teacher-paced", `Start Round 1 →` and `End game`, and the view is the trial round: How to play tagged "Trial round", Worked examples and the Practice board, no "coming soon" (driven in [Trial Orientation](./trial-orientation-two-tabs.md)). The console shows `POST /api/v1/sessions/<id>/phase -> 200`. Tab 2: the watcher fired; it shows "TRIAL ROUND", "Teacher-paced" and `Leave game`. Record both delays from the click (run `maintain-web-2026-11-27-gs`: teacher 0.76 s, learner 1.6 s).
- **`timed-round`.** Click `Start Round 1 →`. Tab 1's bar timer reads 04:59 (class `clock normal`) and the bar holds `+1 min`, `Start Round 1 peer review →` and `End game`. The trial round's panels are gone: tab 1 shows the read-only board and tab 2 the learner's board and builder (driven in the two chain-mapping features). Tab 2's header timer reads 05:00, then 04:59 a second later.
- **`plus-one-min`.** Read tab 1's timer, click `+1 min`, and poll until it is above 05:30. It jumps by about 60 s (04:52 → 05:51 in about 0.8 s) with `POST /api/v1/sessions/<id>/phase/extend -> 200` and no state `GET` first. Tab 2 shows the new value on its next poll. Screenshot tab 1.
- **`end-game`.** Click `End game`. Read the `group` "End the game for everyone?", the focused `Yes, end the game`, and no `POST …/end`. Click `Cancel`: the group is gone, focus is on `End game`, the phase is unchanged. Click `End game` again, stamp the time, and click `Yes, end the game`. Tab 1 shows `.phase-pill` "RESULTS", no "Game controls", no `role="timer"`, `link "Start a new game"` (`/setup`), and, once `GET …/analytics` and `GET /api/v1/packs/diabe-teach/versions/<v>` answer, the class Results: "The class before and after" with "Covers 1 learner. Learners who left the game aren't counted." (Bilal left), "No learner took the Pretest." / "No learner took the Posttest.", and a "Board Neglect Heatmap" that reads "No learner made a chain in Round 1." with no table, intro note or key (no chain was submitted; before react-bug-batch 05 this was a table with every cell "1 of 1"). The console shows `POST /api/v1/sessions/<id>/end -> 200`. Tab 2 shows "RESULTS", no timer, no learner bar, no `Start a new game`, and its own report: "You didn't take the Pretest, so there are no test results to show." and "Your approved chains crossed 0 of 7 topics. …". Neither screen says "coming soon". Record both delays (teacher 0.79 s, learner 2.8 s in that run). Screenshot tab 1.
- **Finish.** Click `Start a new game` in tab 1: the path is `/setup`. Sign out from the TopBar, close every tab, run cleanup.
- **Second view.** Each step is proved from the other tab. The instructor seat was made in the browser, so `vapi` has no instructor token for this game; don't copy it out of storage.

## Gotchas

- The 409 ("The game had already moved on."), 403 and refused-leave paths can't be produced in the browser: an instructor seat lives in one tab, and the real server doesn't refuse a first leave. Screen tests cover them (react-game-setup 04 to 06).
- The disabled-while-in-flight state can't be read reliably: the action finishes in under a second, and a read right after the click comes before React re-renders.
- `+1 min` on an expired phase isn't reachable: Setup's shortest timer is 3 min.
- A learner can follow up to one poll (2 s) plus the request time (about 1 s under netlify dev) after the teacher, so allow about 3 s. In this run every learner tab stayed `visible` while another tab was in front.
- On a game tab, `read_console_messages` with pattern `\[API\]` returns every 2 s poll. Use `\[API\] POST` to see the actions.
- The teacher's Lobby shows "Waiting for classmates to join…" only while no learner is in the room, and never the learner hint "Keep this tab open. The game screen opens by itself when your teacher starts." (react-bug-batch 03; before it, both showed with a learner in, seen in runs `gs01`/`gs06` and `maintain-web-2026-11-27-gs`).
- After `Leave game`, the tab is a fresh learner: it can rejoin with the Room Code, and it shows the no-seat screen for the old session URL.
- `Cancel` re-renders the bar: the `End game` ref from before the first click is dead afterwards ("No element found with reference"). `find` it again before arming it a second time.
- `find` in a tab that is not in front can list refs as "(hidden)". Clicks on them still worked in this run.
