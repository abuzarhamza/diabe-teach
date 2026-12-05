---
name: verify-diabe-teach-web
description: "Launch, health-check and drive the diabe-teach React web app (web/, Vite on localhost:5173 proxying to the dev:prototype API on :8888) in a real Chrome browser the way a teacher or learner does, and capture redacted screenshots, page-state and console evidence in .verification/. Use to prove a web/ change works in the running app (not just in jsdom screen tests): teacher sign in and its refusals, create account, the signed-in panel and TopBar Sign out, the signed-out redirect to /login, Game Setup starting a Classroom Game, learners joining by room code into the Lobby (with How to play), the Trial Orientation across two tabs (How to play with the pack's board size and minimum, the pack's worked examples traced on the read-only calibration board with the broken step named, and a browser-only Practice board with `Check my chain`), the instructor's game controls (next phase, +1 min, End game) and learner Leave across two tabs, Chain Mapping (a learner builds, submits and sees My chains on the dealt board, the round closing and reopening; the teacher's read-only board, live roster counts and chain tracing across two tabs), Peer review across three tabs (learners vote Approve/Challenge on classmates' chains and change their vote; the teacher sees the tally and voters, rules with feedback and locks the chain; learners see the ruling), the Round summary across three tabs (winner line and standings table for everyone, the learner's read-only board and My chains with tracing, the teacher's To check column, never-checked note and read-only Chains this round, Next to Round 2), Results at `completed` (the learner's own report: tests with class averages and changes, topics crossed, keywords never used; the teacher's class means and one Board Neglect Heatmap per round), the Pack Library and Pack Detail, and the Pack Editor."
---

# Verify the diabe-teach web app

`web/` is a Vite + React 19 single-page app (ADR-0008). A user touches it in a browser at `http://localhost:5173`. Vite proxies `/api/*` to the API on `:8888` (`web/vite.config.ts`). Screens as of `aac4e4a` (`web/src/routes.tsx`):

| Route | Who | What |
|---|---|---|
| `/login` | teacher and learner | form `Teacher sign in` (Email, Password, `Sign in`, `Create account`), or the signed-in panel; below it, form `Join a game` (Room code, Your name, `Join`) |
| `/setup` | teacher only (guard `requireTeacher`) | TopBar (`Packs` link, "Signed in as …", `Sign out`) and Game Setup: radiogroup `Pick a topic` (non-archived packs; `?packId` preselects), comboboxes `Building chains` / `Reviewing chains`, checkbox `Include a feedback survey` (ticked by default; disabled for a pack without a survey), a summary line and `Start game`, which creates a Classroom Game and opens `/sessions/<id>`. A `?packId` that is archived or unknown shows "The pack in your link can't be used: …" (`role="status"`) and preselects nothing; with no `?packId`, only a single playable pack is preselected; a refused start is a `role="alert"` under `Start game` that takes focus |
| `/packs`, `/packs/:packId` | teacher only (same guard) | Pack Library (New pack, Show archived, Archive/Unarchive, Start Game with Pack) and read-only Pack Detail |
| `/packs/new` | teacher only (same guard) | Pack Editor: paste, upload a .txt/.csv or copy a pack's words; chips with Remove, Clear all, word notes; name, level, objective, Publish, Cancel |
| `/packs/:packId/new-version` | teacher only (same guard) | the same editor prefilled from the pack (Edit → save as new version on Pack Detail, hidden for System Packs); Publish releases the next minor version |
| `/sessions/:sessionId` | whoever holds a seat in this tab | Session Shell (no TopBar): polls the session every 2 s, shows the Lobby during `pretest` (room code, roster, Today's session, and a "How to play" panel tagged "Read while you wait": 8 rules with the pinned Pack Version's board size and minimum chain length, read once with `GET /api/v1/packs/<packId>/versions/<packVersion>`); in `trial-orientation` (pill "Trial round") both seats get the same screen (react-orientation 01-03, see [Trial Orientation](features/trial-orientation-two-tabs.md)): How to play tagged "Trial round", "Worked examples" (the pack's Calibration Examples, each an `article` with its title, "Valid"/"Not valid", "A → B → C", the story, for an invalid one its reason and "Step 2 → 3 doesn't touch", and `Show on board`/`Hide on board` tracing it on the read-only `group` "Calibration board", the two broken cards outlined dashed; note "Pick an example to see it on the board" / `Showing "<title>"[: step i → j doesn't touch]`) and "Practice board" (`group` "Practice board": the pack's calibration grid, or a board dealt in the browser from the session id; picking works as in Round 1; `Check my chain`, `Undo`, `Clear`; a `role="status"` verdict "Too short: a chain needs at least N keywords." / "This chain would pass: N keywords, every step touches, no repeats."; no story, no Submit, nothing sent to the server); a failed pack read shows "The pack couldn't be read, so its board size and minimum chain length are missing." above 6 rules and retries every 2 s; in `round-N:chain-mapping` a learner seat gets the dealt board (`group` "Board" of tile buttons named by the keyword, ", step N" once picked; only the cards touching the last pick and the last pick itself are enabled, the touching ones with class `near`), a "Build a chain" panel (`list` "Your chain" with a textbox "How does A lead to B?" per link, textarea "The story of your chain", `Submit chain`, `Undo`, `Clear`; the hint "Pick at least N touching keywords." from `activeBoard.minChainLength`, then "Add the story to submit." or "You've already submitted this chain."; after the 201 "Chain submitted. Build another!" (`role="status"`), the builder empties and focus goes to the board; once the round has closed (past `phaseEndsAt` + 5 s grace; never while teacher-paced) the board, inputs and buttons are disabled with "Time's up. Wait for your teacher to start peer review.", the draft kept, and a `+1 min` reopens it on the next poll; a refused submit shows its learner sentence in a `role="alert"` banner that takes focus, keeping the draft, and a 403 `FORBIDDEN_ROLE` drops the seat to the no-seat screen) and a "My chains" panel (`GET …/rounds/N/chains` polled every 2 s: one `article` per chain, "N keywords", status "To check"/"Approved"/"Not approved", "A → B → C"; empty: "Chains you submit appear here.") or, with `activeBoard: null`, "This round has no board to build on…"; an instructor seat in `round-N:chain-mapping` gets the same board read-only (every tile disabled, no builder), a note "Round N · select a chain to trace it", a "Learners" panel (`list` "Learners": one `li` per learner, name then the chain count this round, "<name> (left)" for a departed learner) and a "Chains this round" panel (the same `GET …/rounds/N/chains` with the instructor seat, polled every 2 s, oldest first: one `article` per chain with "<name> · N keywords", the status, "A → B → C", the story, and `Trace on board`, which marks that chain's tiles `aria-pressed` ", step N", draws the line, sets the note to "Showing <name>'s chain" and becomes `Hide on board`; empty: "No chains submitted yet this round."); in `round-N:peer-adjudication` a learner seat gets the board read-only (note "Pick a chain to see it on the board"), a "Review classmates" panel (every chain in the round's list not by this learner, polled every 2 s; note "Approve chains whose story holds up at every link. Challenge any weak step and say why."; empty: "No classmate chains this round."; each `article` has "<name> · N keywords", the status, "A → B → C", the story, the non-blank link reasons, `Show on board`/`Hide on board`, and on an unlocked chain a textbox "Comment on <name>'s chain (optional)" (placeholder "Say which link is weak") and the buttons `Approve <name>'s chain` / `Challenge <name>'s chain` (shown as "👍 Approve" / "✋ Challenge", `aria-pressed` from the learner's latest vote, `aria-disabled` while sending, so focus stays); a vote sends `POST …/chains/<chainId>/adjudicate` `{ action: "peer-approve" | "peer-challenge", comment? }` (trimmed, left out when blank) and, after the list refetch, `role="status"` "Vote recorded: approve." / "…challenge."; a ruled chain shows "Teacher ruled: Approved|Not approved — feedback" instead of the vote controls; a refused vote shows its sentence in the panel's `role="alert"` banner, which takes focus, keeps the comment and refetches the list: "Your teacher has already ruled on this chain.", "You can't vote on your own chain.", "You've left this game.", "That chain is no longer available.", "Try again.", "We couldn't record that. Try again." (400), or the connection sentence) and "My chains" (each chain: "Class votes: 👍 n · ✋ m", a `list` "Comments on your chain" ("<voter>: comment"), "Teacher: feedback" once ruled; empty: "You didn't submit a chain this round."); in both roles a ruled chain's status reads "<status> · teacher ruling 🔒"; an instructor seat in `round-N:peer-adjudication` gets the same read-only board and "Learners" panel plus a "Chains to review" panel: a `group` "Filter chains" (`To check` pressed by default = `pending-review` and not locked, or `All`), the note "Learners vote during peer review. Your ruling is final and locks the chain.", empty texts "Nothing waiting for review." / "No chains submitted yet this round.", and per chain the card, "Peer votes: 👍 n · ✋ m" and a `list` "Peer votes on <name>'s chain" ("<voter>: 👍 Approve — comment"), then either "🔒 Your ruling: Approved|Not approved — feedback" (`p.ruling`, focused after the teacher's own ruling) or a textarea "Feedback for the learner" with `Approve <name>'s chain` / `Reject <name>'s chain` (disabled while the trimmed feedback is blank, hint "Write feedback to approve or reject this chain." linked by `aria-describedby`; the whole form disabled while sending), which send `POST …/adjudicate` `{ action: "instructor-approve" | "instructor-reject", feedback }` (trimmed, never `qualityScore`) and then `role="status"` "Chain approved and locked." / "Chain rejected and locked."; a refused ruling shows the same refusal sentences in the panel's `role="alert"` banner (focused, feedback kept, list refetched); the just-ruled card stays under To check until the filter is changed; the control bar shows "N chains still to check" (`aria-live=polite`) beside the next-phase button, which stays enabled; in `completed` a learner seat gets its own Results (see [the learner's Results](features/results-learner-report.md)): "Pretest and Posttest", "Chain Diversity Index" and "Keywords you never used", and an instructor seat the class Results (see [the teacher's class Results](features/results-teacher-class.md)): "The class before and after", "Chain Diversity Index" and "Board Neglect Heatmap" (one `table.heatmap` per round); both read `GET …/analytics` every 5 s and the pinned Pack Version once per tab (`GET /api/v1/packs/<packId>/versions/<packVersion>`, cached after: a tab that already read it in an earlier game shows no second read), showing "Working out your results…" / "Working out the class results…" until both answer; in `round-N:round-summary` both seats get the round's standings (react-round-summary 02): a winner line `h2` ("Round N winner: <name>", "Round N: <a> and <b> tie", or "No approved chains this round, so there's no winner") above a `table.lb` captioned "Round N results" (`#`, Learner, Longest chain, Approved chains; tied learners share a rank, learners with no approved chain follow with "—", 0, 0; "(left)" marks a departed learner; a learner's own row reads "<name> (you)" with `aria-current="true"`) and the note "Ranked by longest approved chain, then number of approved chains.", from `GET …/rounds/N/standings` polled every 2 s; a learner seat also gets the round's board read-only (left out when `activeBoard` is null; note "Pick one of your chains to see it on the board" / "Showing your chain") and "My chains" (react-round-summary 03: `GET …/rounds/N/chains` polled every 2 s, only this learner's chains, each with its status, "A → B → C", `Show on board`/`Hide on board` tracing it on the board, "Class votes: 👍 n · ✋ m", the `list` "Comments on your chain" and "Teacher: feedback"; no vote buttons or comment inputs; empty: "You didn't submit a chain this round."); an instructor seat instead gets (react-round-summary 04) a fifth column `To check` (per learner, chains still `pending-review` and unlocked), a polite note "N chains were never checked, so they don't count." ("1 chain was never checked, so it doesn't count."; empty when every chain was ruled), the board read-only (note "Round N · select a chain to trace it" / "Showing <name>'s chain") and "Chains this round" (every chain, oldest first, with "<name> · N keywords", the status, `Trace on board`, "Peer votes: 👍 n · ✋ m", the voters list and "🔒 Your ruling: …" once ruled; no filter, feedback box or Approve/Reject; empty: "No chains were submitted this round."), and its bar reads "Start Round 2 · new board →" in Round 1's summary, "Start the post-test →" in Round 2's, with `End game` and no `+1 min` (the server refuses an extend there with 409 `PHASE_HAS_NO_TIMER`; see [the round summary](features/round-summary-standings-three-tabs.md)); every other phase (the post-test and survey) still shows "This part of the game is coming soon. Keep this tab open: the screen follows the game by itself." (the Pre-test/Post-test screens, react-web-ui 06, were dropped on 2026-11-30, so `pretest` stays the Lobby and `posttest` stays "coming soon"). Its header has the phase pill and `role="timer"` "Phase timer": `MM:SS` (class `clock normal`, `clock low` under 30 s), "Time's up" (`clock over`), "Teacher-paced" (`clock paced`) for a null `phaseEndsAt`, and no timer in a round summary or `completed`. An instructor seat instead gets a `region` "Game controls" under the header holding that timer and the next-phase button, named by where it leads ("Start the trial round →", "Start Round 1 →", "Start Round 2 · new board →", …, "Finish the game →"). The bar also holds `+1 min` (only while the phase has a deadline: absent when teacher-paced, in a round summary and in `completed`; it sends `{ seconds: 60 }` and the timer jumps from the reply) and `End game`, whose first click only arms it: a `group` "End the game for everyone?" with `Yes, end the game` (focused) and `Cancel` takes its place, and the confirm sends `POST /end` and shows `completed` (the class Results). Every bar control is disabled while any action is in flight, and a refused action shows "The game had already moved on." (`role="alert"`). In `completed` the bar becomes the link `Start a new game` (`/setup`). Learner seats never get the bar. A learner seat instead gets a `region` "Learner controls" with `Leave game` in every phase but `completed`: the first click only arms it (a `group` "Leave this game?" with `Yes, leave the game` (focused) and `Cancel`), the confirm sends `POST /leave` (no body), forgets this tab's seat and lands on `/login`; a refused leave shows "You couldn't leave the game. Please try again." (`role="alert"`) and stays. The teacher's Lobby roster then reads "<name> (left)" |
| anything else | | redirects to `/login` |

The API is driven by the sibling skill [`verify-diabe-teach-api`](../verify-diabe-teach-api/SKILL.md). This skill reuses its `vapi.ts` (run dir, API-side setup and reads, token redaction) and its `cleanup.sh`. Don't copy them. Read that skill for the API routes and auth model. Terms such as Game Session, Room Code and Instructor Account are in `GLOSSARY.md`.

Run every command from the repo root. **`vapi` and `vweb` are not commands on PATH** (a bare `vweb doctor` gives "command not found"): they are shorthand for `node --import tsx .agents/skills/verify-diabe-teach-api/scripts/vapi.ts …` and `node --import tsx .agents/skills/verify-diabe-teach-web/scripts/vweb.ts …`. Shell state does not persist between calls, so define these two functions at the start of **each** shell call that uses them (a variable like `W="node --import tsx …"; $W …` fails under zsh, which does not split it). If `node` is missing, first add Node 24 to PATH (AGENTS.md "Node on PATH"):

```bash
vapi() { node --import tsx .agents/skills/verify-diabe-teach-api/scripts/vapi.ts "$@"; }
vweb() { node --import tsx .agents/skills/verify-diabe-teach-web/scripts/vweb.ts "$@"; }
```

## Rules

- **Never set `VITE_API_KEY`.** Vite inlines every `VITE_*` value into the JavaScript the browser loads. Web checks run against `npm run dev:prototype` (the API's x-api-key check is off), so the browser never holds the key. `launch.sh` starts Vite with `env -u VITE_API_KEY`, and `vweb doctor` fails if the served bundle carries one.
- **Use a real browser.** jsdom screen tests (`npx vitest run --project web`) flush every update inside `act()`, so they cannot see races between navigation and store writes. One such bug (Sign out showing "Sign in to continue.") was only found in Chrome. Any change that mixes navigation with token, seat or reason storage needs a drive here.
- **One instance, one agent.** `:8888` and `:5173` each hold one server. `launch.sh` refuses when either is taken. Never drive a server this run did not start: another agent's BDD run may own `:8888`.
- **Run checks one at a time.** No BDD, Bruno or vitest runs during a verification run. Don't edit `src/` or `netlify/` while the API runs: netlify dev reloads and requests then time out.
- **Never `pkill`.** Stop everything with `scripts/cleanup.sh`.
- **Never put a token in evidence.** That includes screenshots. Today no screen renders a token, but look at each screenshot before you `vweb keep` it. Don't print `localStorage`/`sessionStorage` values. Report key names and lengths only.

## Launch

```bash
.agents/skills/verify-diabe-teach-web/scripts/launch.sh [run-id]
```

1. It calls `vapi init` to create `.verification/<run-id>/` (default id: UTC timestamp) and write `.verification/CURRENT`.
2. It starts `npm run dev:prototype` in the background, records `dev-local.pid`, and waits for `DEV READY http://localhost:8888` in `<run-dir>/dev-local.stdout.log`. Allow 30 to 120 s on a cold start. That line means every function has loaded and a real route answers. An open port alone does not.
3. It starts Vite as `npm --prefix web run dev -- --strictPort` (that is `npm run dev:web` plus `--strictPort`, so Vite fails instead of moving to 5174) and records `web.pid` and `web-listener.pid`. It waits until `GET :5173/login` and `GET :5173/api/health` (through the proxy) both return 200.

**Which server.** This skill always runs the API as `npm run dev:prototype`: the same in-memory MongoDB stack as `npm run dev:local`, with the x-api-key check off, so the browser needs no key. Never start `dev:local` for a web run (with the check on, every browser call is refused unless `VITE_API_KEY` is set, which the rules forbid), and don't follow a brief that says `dev:local`: say you used `dev:prototype`. The run-dir files are still named `dev-local.pid`, `dev-local.stdout.log` and `dev-local.log` because they are shared with the API skill's scripts; they hold the `dev:prototype` process. `vweb doctor` fails unless the API printed `x-api-key check off`.

**Ready** means it printed `WEB READY http://localhost:5173/login` and exited 0. Each launch starts with an empty in-memory database. The only seeded data is the `diabe-teach` System Pack: no accounts, no sessions.

On `REFUSE`, find out who owns the port. Don't drive it. On `LAUNCH FAILED` or `LAUNCH TIMED OUT`, read the printed tail and `.netlify/dev-local.log`, then run cleanup before you retry. `web/node_modules` must exist (`npm --prefix web install`).

## Doctor

Run this first, and again whenever something looks off. It only reads.

```bash
node --import tsx .agents/skills/verify-diabe-teach-web/scripts/vweb.ts doctor
```

It checks that the `:5173` listener descends from this run's `web.pid` and that this run's `dev:prototype` PID is alive with `:8888` listening. It checks that the API printed `x-api-key check off` (so it is `dev:prototype`, not `dev:local`) and that `.netlify/dev-local.log` shows in-memory MongoDB. It checks that `:5173/login` serves the React root, that `:5173/api/health` returns 200 through the proxy, and that `:5173/api/v1/packs` without a key returns 200 and lists `diabe-teach`. Last, it checks that the served `src/api/http-client.ts` has no `VITE_API_KEY` in its injected `import.meta.env`. It prints `git HEAD` and the PIDs, and writes `<run-dir>/web-doctor.json`. Drive only after `DOCTOR HEALTHY`.

(The API skill's `vapi doctor` reports UNHEALTHY here, by design: it insists on the key check being on. Don't use it in a web run.)

## Drive

**Harness: Claude in Chrome** (`mcp__claude-in-chrome__*`). Load them in one ToolSearch call: `tabs_context_mcp`, `tabs_create_mcp`, `tabs_close_mcp`, `navigate`, `find`, `read_page`, `computer`, `javascript_tool`, `read_console_messages`. Start with `tabs_context_mcp` (createIfEmpty), work only in tabs you created, and close them at the end. Closing the group's first tab can drop the whole tab group: tabs made after it are then outside the group and can't be driven or closed by the tool. Close the tabs in reverse order of creation, the first one last. If the extension is not connected, stop and say so. A Playwright harness would replace these steps, but it is not installed and needs the user's approval.

How to act like the user, with stable handles:

- **Find by role and name**, never by coordinates: `find` with `"Room code textbox, Your name textbox, Join button"` returns refs like `textbox "e.g. K7Q2MX" label "Room code"`, `button "Join"` (a field with a placeholder is listed by its placeholder, then its label). Forms have accessible names: `form "Teacher sign in"` and `form "Join a game"`. Refs die with the page: `find` again after every navigation, and after a click that renders a new screen, wait for the screen before you `find` (a `find` straight after `New pack` still returned the library's refs).
- **Type like a user**: `computer left_click` with `ref`, then `computer type`. To replace a value, `triple_click` the ref, then `type`. The forms are uncontrolled (read with `FormData` on submit), so `form_input` also works, but typing is closer to the user.
- **Navigate by route path**: `navigate` to `http://localhost:5173/login`, `/setup`, `/sessions/<id>`. `navigate` is a full page load: it drops any request still in flight. So after `Sign in` (about 0.5 s under netlify dev), wait until the app has moved before you `navigate` anywhere, or you land on `/login` with "Sign in to continue." and no Account Token (reproduced 3 of 3 times in run `maintain-web-2026-11-27`; the server had signed the teacher in each time). Wait like this:

  ```js
  const t0 = performance.now(); while (location.pathname !== '/setup' && performance.now() - t0 < 8000) await new Promise(r => setTimeout(r, 50)); location.pathname
  ```

- **Wait for the result, not for a fixed time.** API calls go through netlify dev and take 0.5 to 1.5 s (the first call to a function can take longer). Poll in one `javascript_tool` call for the element you expect (the Lobby roster, `#pack-detail-heading`, `section.check-results`) with the loop above, and keep each call under about 30 s (the tool times out at 45 s, and a slow tab eats into that). For a longer wait (a round running out), loop: one call that waits up to 28 s and returns whether the condition holds, then call it again.
- **Bring a tab to the front before reading it.** A background tab's timers are throttled, so its 2 s polls lag: in run `maintain-web-2026-11-30-rs` a learner tab read right after the teacher's advance still showed "Working out the standings…" (while reporting `visibilityState` `visible`). Take a `computer screenshot` of the tab (it brings the tab forward), then poll for the element you expect.
- **Read the outcome** with one `javascript_tool` expression that returns what the user sees, for example:

  ```js
  ({ path: location.pathname,
     status: document.querySelector('form[aria-label="Join a game"] [role="status"]')?.innerText,
     roster: [...document.querySelectorAll('ul[aria-labelledby="roster-heading"] li')].map(li => li.innerText.replace(/\s+/g, ' ').trim()) })
  ```

  Name the fields of that result neutrally: the tool replaces any field whose **name** looks sensitive (`token`, `password`, and also `session`: `isSession` and `onSessionRoute` were blocked in run `maintain-web-2026-11-27-gs`) with `[BLOCKED: Sensitive key]`, even when the value is a boolean (use `acct: … ? 'present' : 'absent'`, `onGameRoute`). It also replaces **values** shaped like a version ("v1.0.0", "1.1.0") with `[BLOCKED: JWT token]`: return them with a space inserted (`.replace(/v(\d)/gi, 'v $1')`) and say so in the evidence.

  Refusals appear in a `role="status"` region inside their form (`ErrorBanner`). In development it ends with the API `code`, for example `…ROOM_CODE_NOT_FOUND`. The one-time "why you were sent here" message is a `role="alert"` paragraph above the form.
- **Second learner or second teacher view**: open another tab with `tabs_create_mcp`. Each tab keeps its own seats (`sessionStorage`, `cc-session-seats-v1`), while the teacher's Account Token (`localStorage`, `cc-account-token-v1`) is shared by every tab.
- **Console**: `read_console_messages` with pattern `\[API\]` lists every call as `[API] METHOD /path -> status`. The tool keeps a tab's messages across navigations (even a full `navigate`), so earlier pages' lines show up too: call it with `clear: true` right before the action, then read again after it. On a game tab the pattern `\[API\]` also returns every 2 s poll: use `\[API\] POST` to see only the actions.
- **Creating a Game Session in the browser**: sign in, open `/setup`, pick a topic and click `Start game`. The teacher lands on the Lobby (`/sessions/<id>`, "Your game is open") with the Room Code in `.room .code`, and this tab holds the instructor seat (so `vapi` has no instructor token for it: use this tab as the second view). Learners join in other tabs made with `tabs_create_mcp`. `vapi` can still create one when only the learner side is under test. How long a learner takes to follow the teacher: install a watcher in the learner tab that stamps `Date.now()` when `.phase-pill` changes, store `Date.now()` in the teacher tab, click, then read both (see [instructor controls](features/instructor-controls-two-browsers.md)).
- **The teacher's next-phase button**: it has no fixed name (it is named by where it leads), but it is always the one `button.primary` inside `section[aria-label="Game controls"]`. Read its label with `document.querySelector('section[aria-label="Game controls"] button.primary')?.innerText`, `find` it once by that label, and keep the ref: the ref survives the advance while the name changes. To advance twice, click the ref, poll that selector until it reads the next label (for example "Start Round 1 →"), then click the same ref again.
- **Three tabs: a teacher and two learners** (peer review and rulings): tab 1 is the teacher, made with a `vapi` sign-up and a UI sign-in (next bullet). On `/setup`, set `Building chains` and `Reviewing chains` to "No timer – I'll move them on" with `form_input` on their comboboxes (the summary then reads "Building chains: no timer · Reviewing chains: no timer"), so no clock closes a round while three tabs are driven, and click `Start game`; poll for `.room .code`. Make tabs 2 and 3 with `tabs_create_mcp`, `navigate` both to `/login`, and in each type the code and a name (`Asha`, `Bilal`) in `Join a game` and click `Join` (tab 3's refs read "(hidden)" while it is behind; clicks still work). Poll tab 1's Lobby roster for both names. Advance twice with the next-phase button (above) to `round-1:chain-mapping`. The board is dealt per game and is the same for every learner: read row 0's labels in tab 2, then `find` four touching tiles per learner (Asha the first four of row 0, Bilal the last four), the story box and `Submit chain`, and in each tab click the four, type a story and click `Submit chain`. Poll tab 1 until "Chains this round" holds both chains and "Learners" reads `Asha 1`, `Bilal 1`. Then click the next-phase button (`Start Round 1 peer review →`). One batch of clicks per tab (`browser_batch`) keeps the whole setup to a few calls. For a server-side view of the votes or rulings, join a third learner with `vapi` by the Room Code and read the round's chains with its token (see [peer review](features/peer-review-learner-votes.md)).
- **Pretest and Posttest as a browser learner seat (no assessment screens: react-web-ui 06 was dropped on 2026-11-30)**: a learner's Results need assessments, and only that learner's seat can submit them. In each learner tab, on `/sessions/<id>`, define two helpers in one `javascript_tool` call. They read the tab's own seat inside the page and never return it:

  ```js
  window.__seat = async (method, path, body) => {
    const id = location.pathname.split('/')[2];
    const seat = JSON.parse(sessionStorage.getItem('cc-session-seats-v1') || '{}')[id];
    const r = await fetch(path.replaceAll('{id}', id), { method, body: body ? JSON.stringify(body) : undefined,
      headers: { accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}), authorization: 'Bearer ' + seat.token } });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  window.__test = async (stage, pick) => {
    const s = (await __seat('GET', '/api/v1/sessions/{id}')).body.state;
    const pack = (await (await fetch(`/api/v1/packs/${s.packId}/versions/${s.packVersion}`)).json()).pack;
    const answers = Object.fromEntries(pack.assessmentInstrument.questions.map((q, i) => [q.id, pick(i)]));
    const r = await __seat('POST', `/api/v1/sessions/{id}/assessments/${stage}`, { answers });
    return { status: r.status, code: r.body?.code ?? null, recorded: r.body?.recordedCount ?? null, withReport: !!r.body?.report };
  };
  'ready'
  ```

  Then, during `pretest`, `await __test('pretest', i => i < 3 ? 0 : 'I_DONT_KNOW')` (201, `recorded` 10), and during `posttest` `await __test('posttest', i => i % 4)` (201, `withReport` true). `pick(i)` returns an option index 0..3 or `"I_DONT_KNOW"` for question `i`; which index is correct is not known to the browser (the pinned read redacts the key), so record the numbers the report shows rather than predicting them. The helpers live on `window`: a `navigate` or reload drops them, so define them again. A Posttest without that learner's Pretest is `409 PHASE_CLOSED_FOR_SUBMISSIONS`, a second one `409 ASSESSMENT_ALREADY_SUBMITTED`, a missing answer 422. Say in the evidence that the assessments went through the API from the learner's tab.
- **Reaching `completed` needs two replies.** Both Results screens wait for `GET …/analytics` (with the seat) and the pinned `GET /api/v1/packs/<packId>/versions/<packVersion>` before they show anything but "Working out…". A recipe that ends a game (End game, "Finish the game →") now lands on Results, so it expects the analytics reads (and the pinned read, unless the tab already holds it) in the console and the Results headings, not "coming soon". The same holds for screen tests (`npx vitest run --project web`): a test that reaches `completed` must serve both replies (`learnerResultsReplies` / `instructorResultsReplies` in `web/tests/support/session-fixtures.ts`), or the screen stays on "Working out…". Likewise the Lobby and the trial round now read the pinned pack: a screen test rendering `pretest` or `trial-orientation` must serve it (`pinnedPackReplies()`). The simplest way is `sessionScreenReplies(phase, role, overrides)` in `web/tests/support/session-replies.ts` (aac4e4a), which gives exactly the routes each phase's screen requests.
- **Teacher account (`vapi` sign-up, then UI sign-in)**: when sign-up itself isn't under test, make the account with `vapi` and sign in through the form, so the browser holds a real Account Token without the Create account steps:

  ```bash
  vapi() { node --import tsx .agents/skills/verify-diabe-teach-api/scripts/vapi.ts "$@"; }
  vapi req <feature> setup-sign-up POST /api/v1/accounts/sign-up --json '{"email":"<feature>-teacher@example.test","password":"correct-horse-battery","displayName":"Teacher"}' --expect 201 | sed -n 1p
  ```

  Then type that email and password into `Teacher sign in`, click `Sign in`, and wait for `/setup` (the loop above). Use a new email per run. End with `Sign out` so the next run starts signed out.
- **A game advanced through the API while a learner is in the browser**: when only the learner's screen is under test, or the timer must be shorter than Setup's 3 min, create and advance the game with `vapi` (it holds the instructor token):

  ```bash
  vapi() { node --import tsx .agents/skills/verify-diabe-teach-api/scripts/vapi.ts "$@"; }
  vapi req <feature> setup-sign-up POST /api/v1/accounts/sign-up --json '{"email":"<feature>-t@example.test","password":"correct-horse-battery","displayName":"Teacher"}' --expect 201 --save accountToken=accountToken | sed -n 1p
  vapi req <feature> setup-create POST /api/v1/sessions --auth accountToken --json '{"packId":"diabe-teach","mode":"classroom","adjudicationMode":"peer-instructor","timerConfig":{"pretestSec":null,"trialOrientationSec":null,"roundMappingSec":90}}' --expect 201 --save sessionId=sessionId --save roomCode=roomCode --save instructorToken=instructorToken | sed -n 1p
  node -e 'console.log(require("./.verification/" + require("fs").readFileSync(".verification/CURRENT","utf8").trim() + "/vars.json").roomCode)'
  # learner joins in the browser with that code, then:
  vapi req <feature> setup-to-trial POST '/api/v1/sessions/{{sessionId}}/phase' --auth instructorToken --json '{"action":"advance"}' --expect 200 --expect-field state.currentPhase=trial-orientation | sed -n 1p
  vapi req <feature> setup-to-round1 POST '/api/v1/sessions/{{sessionId}}/phase' --auth instructorToken --json '{"action":"advance"}' --expect 200 --expect-field state.currentPhase=round-1:chain-mapping | sed -n 1p
  # later, the teacher's +1 min:
  vapi req <feature> plus-one-min POST '/api/v1/sessions/{{sessionId}}/phase/extend' --auth instructorToken --json '{"seconds":60}' --expect 200 | sed -n 1p
  ```

  Print only the room code from `vars.json`, never the tokens. Shorten `vapi` output with `sed -n 1p`, not `head`: `head` closes the pipe and `vapi` dies with `EPIPE` (the request and `--save` already happened, but the error buries the verdict line). The round's clock starts at the second advance, so have the learner's tab ready first. The learner tab follows each advance on its next poll.

The recipes are in the feature map, [`features/README.md`](features/README.md). Pick the feature, check its preconditions, and run its bullets in order.

## Evidence

Everything goes under `.verification/<run-id>/`. The folder is git-ignored, and cleanup never deletes it.

```bash
vapi() { node --import tsx .agents/skills/verify-diabe-teach-api/scripts/vapi.ts "$@"; }
vweb() { node --import tsx .agents/skills/verify-diabe-teach-web/scripts/vweb.ts "$@"; }
# What the page showed (JSON is redacted: *Token keys and JWT-shaped strings)
echo '<json from javascript_tool>' | vweb record <feature> <label>
# A screenshot: take it with computer screenshot save_to_disk=true, look at it, then
vweb keep <feature> <label> <path the tool printed>
# API-side setup or a second, read-only view of the side effect
vapi req <feature> <label> GET '/api/v1/sessions/{{sessionId}}' --auth instructorToken --expect-field state.participantCount=2
```

| File | What it shows |
|---|---|
| `web-doctor.json` | instance identity: git HEAD, PIDs, statuses, checks |
| `<feature>/NN-<label>.json` | from `vweb record`: the action taken and what the page showed. From `vapi req`: one redacted request and response. |
| `<feature>/NN-<label>.jpg` | screenshots kept with `vweb keep` |
| `<feature>/NN-<label>.txt` | console `[API]` lines or other text |
| `dev-local.stdout.log`, `dev-local.log`, `web.stdout.log` | server logs (the API log is copied at cleanup) |

What counts as proof:

- **Use the real user path.** Click and type in the real screens against the real API. Don't call hooks or stores, and don't use test-only routes. Setting storage by hand is allowed only where a feature file says so (an expired or tampered token cannot be reached any other way), and the evidence must say you did it.
- **Capture the action and the resulting state.** Record the route, the visible text or roster, and a screenshot after each step that matters. One final screenshot is not enough.
- **Check side effects from a second point of view.** Examples: another tab shows the new learner; `vapi req … GET /sessions/:id` with the instructor token shows the roster; `/setup` in a new tab is reachable after sign-in; the storage key exists or is gone (report presence, never the value).
- **Prove refusals by their sentence and their code.** The sentence is what the user reads. The code (shown in dev) tells refusals apart.
- **No mocks.** The only stand-in is the in-memory MongoDB behind the same mongoose adapter.
- Report a step you could not reach with the action you tried and the missing precondition. Don't count it as verified through another path.

## Cleanup

```bash
.agents/skills/verify-diabe-teach-web/scripts/cleanup.sh
```

First close every tab you created (`tabs_close_mcp`). The script then sends SIGTERM to the Vite PIDs that `launch.sh` recorded (never by name) and confirms `PORT 5173 FREE`. Next it runs the API skill's `cleanup.sh`: that copies `.netlify/dev-local.log` into the run dir, stops the recorded `dev:prototype` PID, runs `npm run dev:local:stop`, prints `PORT 8888 FREE`, deletes `<run-dir>/vars.json` (live tokens), and lists the evidence it kept. Run it after every run, including failed and aborted ones. The database disappears with the server, and closing the tabs drops the per-tab seats. An Account Token left in Chrome's `localStorage` for `localhost:5173` survives, though: if a teacher recipe signed in, end it with `Sign out` so the next run does not start on the signed-in panel.

## Helpers

| Script | How to call it |
|---|---|
| `scripts/launch.sh` | `.agents/skills/verify-diabe-teach-web/scripts/launch.sh [run-id]` |
| `scripts/vweb.ts` | `node --import tsx .agents/skills/verify-diabe-teach-web/scripts/vweb.ts doctor \| record <feature> <label> (stdin) \| keep <feature> <label> <file>` |
| `scripts/cleanup.sh` | `.agents/skills/verify-diabe-teach-web/scripts/cleanup.sh` |
| `vapi.ts` (API skill) | `node --import tsx .agents/skills/verify-diabe-teach-api/scripts/vapi.ts init \| req … \| set … \| vars`; see [verify-diabe-teach-api](../verify-diabe-teach-api/SKILL.md#drive). `vapi req` still sends the API key header (harmless with the check off, and redacted in evidence). |

## Keeping the map honest

When a screen, label, route or sentence in `web/src/` changes, update the matching file in `features/` in the same change. Use `/maintain-verification-skill` to bring the map back in line with the app.
