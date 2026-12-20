# Pack Library and Pack Detail

A signed-in teacher opens `/packs` and sees the shared library's Curriculum Packs, each with its title (a link to Pack Detail), a byline ("by <handle> · v<version>", "by unknown" for System Packs), its card count and subject. Every active pack has `Start Game with Pack`, which opens `/setup?packId=<id>`. Packs a teacher released have `Archive`; System Packs (tag "System Pack") have no Archive or Unarchive control. Ticking `Show archived` also lists archived packs (tag "Archived", dashed, no Start), each with `Unarchive`. Archive and Unarchive refresh the list on their own. `/packs/<packId>` shows the pack read-only: Board, Semantic Domains, Keyword Cards, Adjudication Rubric, Assessment questions and Survey items (the last two say "This pack has no …" when the pack has none).

## Sub-features

- `library-signed-out`: `/packs` with no Account Token lands on `/login` with "Sign in to continue.".
- `library-list`: the list shows the `diabe-teach` System Pack (no Archive) and a teacher's pack (with Archive).
- `library-archive`: `Archive` removes the pack from the list without a reload.
- `library-show-archived`: `Show archived` lists the archived pack with "Archived" and `Unarchive`, and no `Start Game with Pack`.
- `library-unarchive`: `Unarchive` puts the pack back as active, with `Start Game with Pack` and `Archive`.
- `detail-sections`: a pack's title link opens `/packs/<id>` with its six sections; missing questions or survey are said in words.
- `detail-archived`: `/packs/<id>` of an archived pack has no `Start Game with Pack`, says "This pack is archived, so it can't start a game. Unarchive it in the Pack Library, or save a new version.", and keeps `Edit → save as new version` and `Back to the Pack Library` (react-bug-batch 01).
- `detail-system-pack`: `/packs/diabe-teach` shows "System Pack", no archive control, and its questions and survey items.
- `start-game`: `Start Game with Pack` opens `/setup?packId=<id>` with that pack chosen.

## How to get to it (user POV)

- Sign in at `http://localhost:5173/login`, then go to `http://localhost:5173/packs`. Or click `Packs` in the TopBar of any teacher screen.
- Pack Detail opens from a pack's title link on `/packs`, or directly at `/packs/<packId>`.

## Driving it with Claude in Chrome

Preconditions:

- Baseline from [README](./README.md), and `vweb doctor` is healthy. `vapi` and `vweb` are not on PATH: run them from the repo root as `node --import tsx .agents/skills/verify-diabe-teach-api/scripts/vapi.ts …` and `node --import tsx .agents/skills/verify-diabe-teach-web/scripts/vweb.ts …` (see [README](./README.md#commands)).
- A teacher account and one non-system pack, set up through the API (quicker than the [Pack Editor](./pack-editor.md), and the pack has two domains). The byline shows whoever registered it, so register it with this teacher's token:
  `vapi req pack-library setup-sign-up POST /api/v1/accounts/sign-up --json '{"email":"packs.teacher@example.edu","password":"correct horse battery"}' --expect 202`, then confirm the emailed code (always `88888888` locally, see [Create a teacher account](./create-account.md)): `vapi req pack-library setup-verify POST /api/v1/accounts/sign-up/verify --json '{"email":"packs.teacher@example.edu","code":"88888888"}' --expect 201 --save accountToken=accountToken`, then `vapi set customPackId=endocrine-intro`, then `vapi req pack-library setup-register-pack POST /api/v1/packs --auth accountToken --bru-body docs/api/bruno/03-Curriculum-Packs/04-register-pack.bru`. That pack ("Endocrine Pathophysiology Intro", 9 cards, 3 × 3) has no assessment questions and no survey.

Steps:

- **`library-signed-out`.** `navigate` to `http://localhost:5173/packs` before signing in. The path becomes `/login` and the `role="alert"` reads "Sign in to continue.".
- **Sign in.** In `form "Teacher sign in"`, type the setup email and password and click `Sign in`, wait for `/setup`, then click `Packs` in the TopBar (or `navigate` to `/packs`).
- **`library-list`.** Read `ul[aria-label="Curriculum Packs"] > li` with `javascript_tool`. You see two items: "Diabe-teach: …" with `System Pack`, "by unknown · v1.0.0", `Start Game with Pack` and no Archive; and "Endocrine Pathophysiology Intro" with "by packs.teacher · v1.0.0", "9 cards · Endocrinology and Glucose Homeostasis", `Start Game with Pack` and `Archive`. Record it and keep a screenshot.
- **`library-archive`.** `find` `button "Archive pack Endocrine Pathophysiology Intro"` and click it. Within about 2 s only Diabe-teach is listed, and the page's `role="status"` is empty.
- **`library-show-archived`.** Click `checkbox "Show archived"`. The Endocrine pack comes back with "Archived" and `button "Unarchive pack Endocrine Pathophysiology Intro"`, and without `Start Game with Pack`. Record and screenshot. Second view: `vapi req pack-library api-sees-archived GET '/api/v1/packs?includeArchived=true' --expect 200` shows `endocrine-intro` with `isArchived: true`.
- **`detail-archived`.** While the pack is archived, `navigate` to `/packs/endocrine-intro` and poll for `#pack-detail-heading`. In its section, the only `p.note` reads "This pack is archived, so it can't start a game. Unarchive it in the Pack Library, or save a new version.", and the links are `Edit → save as new version` and `Back to the Pack Library` (no `Start Game with Pack` anywhere on the page). Record and screenshot. Second view: `vapi req pack-library api-read-archived GET /api/v1/packs/endocrine-intro --expect 200 --expect-field pack.isArchived=true` (the exact version read `/versions/1.0.0` says the same). Go back to `/packs` and tick `Show archived` again for the next bullet.
- **`library-unarchive`.** Click `Unarchive pack Endocrine Pathophysiology Intro`. The pack loses "Archived" and shows `Start Game with Pack` and `Archive` again.
- **`detail-sections`.** Click `link "Endocrine Pathophysiology Intro"`. The path is `/packs/endocrine-intro`. Read each `section h3` and its text: Board "3 × 3 board · chains of 3+ cards · any of the 8 neighbouring cards", Semantic Domains (Hormones & Signaling, Glucose Metabolism), Keyword Cards grouped by domain ("Hormones & Signaling (4)" …), Adjudication Rubric (Evaluator, Subject, criteria), Assessment questions "This pack has no assessment questions.", Survey items "This pack has no perception survey.". Record and screenshot.
- **`detail-system-pack`.** `navigate` to `/packs/diabe-teach`. The header shows "v1.0.0" and "System Pack", there is no Archive/Unarchive button, and the question and survey lists are filled.
- **`start-game`.** Click `link "Start Game with Pack Diabe-teach: …"`. The path is `/setup` with search `?packId=diabe-teach`, heading "Game setup". Game Setup loads the pack list (`GET /api/v1/packs -> 200`) and the radio for `diabe-teach` in `Pick a topic` is checked. The rest of Setup is in [Game Setup](./game-setup.md); a good moment for its archived-`?packId` bullet is right after `library-archive`.
- **Finish.** Click `Sign out`, close the tab, run cleanup.

## Gotchas

- The 403 `PACK_IS_SYSTEM_PACK` banner ("Built-in System Packs can't be archived or given new versions.") is only a fallback for a stale list; the browser can't reach it, because System Packs get no Archive button. The screen test covers it.
- The console tool keeps a tab's messages across navigations, so old lines show up: `read_console_messages` with `clear: true` right before the action you want to prove.
- Two packs with the same title get controls with the same name (`Archive pack Diabetes basics` twice). Give recipe packs distinct titles, or pick the control by its list item.
- After `Archive` with `Show archived` off the pack simply disappears: there is no success message. Tick `Show archived` to see it again.
- Pack Detail (and the new-version editor and `Copy its words`) read the pack with the teacher's Account Token since react-bug-batch 02, so the reply carries the assessment answer keys (`correctIndex`, `explanation`); the page doesn't show them. Only the game screens' pinned read goes without a token (redacted). A 401 on these reads signs the teacher out. See [Pack Editor](./pack-editor.md) `version-quiz-keys` for the API check.
- An archived pack's detail looks the same whether you reach it from `Show archived` or by URL; `isArchived` comes from the pack read itself (both the latest and the exact-version read; an older version of an archived pack also reads `true`).
