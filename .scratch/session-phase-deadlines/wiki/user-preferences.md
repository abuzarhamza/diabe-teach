# User preferences

- **2026-11-17:** Workflow used for this effort: conversation, then the `to-spec` skill, then `to-tickets`, then `chief-of-staff` to implement.
- **2026-11-17:** Commit policy: the user chose "commit existing work first", then one commit per ticket on the current branch. Claude committed the pending work as `3e37faf`, `8d6d519`, `02ff475` and `c13e4fa`.
- **2026-11-17:** Approved the 3-ticket breakdown unchanged (linear: 01, then 02, then 03).
- **2026-11-19:** The user asked that work not run all together (it was crashing the machine), and that BDD tests run one by one. See [one agent at a time](decision-one-agent-at-a-time.md).
- **2026-11-19:** Teacher-login effort: the same workflow (grilling, then `to-spec`, `to-tickets`, `chief-of-staff`). Commit policy unchanged: existing work committed first (`2c24245`, `0828ae7`), then one commit per ticket.
- **2026-11-25:** React web app effort: the user asked for spec-driven development. Same workflow: `to-spec` (login screen), then `to-tickets` (5 tickets, approved unchanged), then `chief-of-staff`. Test seam chosen by the user: the rendered LoginPage (React Testing Library in jsdom) over a fake `fetch`, not only node-side `api/`/`domain/` tests. Branch chosen by the user: new `feat/react-login-screen` off `feat/api-completion` (`e358947`), so the API branch can be pushed without frontend work. Commit policy unchanged: specs first (`ae32255`), then one commit per ticket; the user's untracked skills and `skills-lock.json` stay out.
- **2026-11-25:** The user said they are not comfortable with TanStack Query, because this is their first React project. Claude recommended keeping it but hiding it behind hooks named for what they do, plus a hands-on conversion lesson; the user chose this (option A) over keeping the code as is (B) or dropping TanStack and amending ADR-0008 (C). Recorded as [react-login-screen 06](../../react-login-screen/issues/06-hide-tanstack-behind-named-hooks.md). Lessons for the user live in the teach workspace (`MISSION.md`, `lessons/`, `reference/`); lesson 0004 waits for 06 so it teaches the real hook names.
- **2026-11-27:** The user wants chief-of-staff subagents started in **Herdr** (`hc` CLI, Herdr.app), so they can watch them, rather than as hidden in-session agents. The user also wants the web verification skill (`verify-diabe-teach-web`) kept current as features land (via `maintain-verification-skill`).
- **2026-11-27:** Game Setup spec (`.scratch/react-game-setup/spec.md`, written with `to-spec` after a Herdr research agent's note `.scratch/research/game-setup-api-contract.md`, as of `8a6b428`). The user chose: the seam is rendered screens over the fake fetch plus one phase-timer domain test; `study-rct` is left out; Setup shows only the two round timers, with pretest, orientation, posttest and survey sent as explicit `null` (teacher-paced); solo games are left to react-web-ui 13. The user asked that specs line up with the API calls and the OpenAPI contract.
- **2026-11-27:** Chain Mapping spec (`.scratch/react-chain-mapping/spec.md`), written with `to-spec` after the `research` skill's Herdr agent wrote `.scratch/research/chain-mapping-api-contract.md` (as of `db31412`). The user chose: add `minChainLength` to the API's dealt board instead of reading the latest pack; the teacher sees the board plus a live chain list and per-learner counts (rulings stay in ticket 09); non-touching cards are disabled, not tappable with a message; the same test seam (rendered screens plus a chain-rules domain test). The user again asked that the spec comply with the OpenAPI contract.
- **2026-11-28:** Peer Adjudication spec (`.scratch/react-adjudication/spec.md`), written with `to-spec` after the `research` skill's Herdr agent wrote `.scratch/research/adjudication-api-contract.md` (as of `e72e29e`). The user chose:
  - a small server fix: no votes on your own chain, one vote per learner per chain (a new vote replaces the old one), and `ai-evaluate` limited to the instructor
  - advisory peer votes, with only the Instructor Final Ruling approving or rejecting a chain
  - no quality score in the ruling form
  - the ruling form only in peer review

  The user asked again for research before the spec.
- **2026-11-28:** Results spec (`.scratch/react-results/spec.md`), written with `research` (Herdr agent `research-12`, note `.scratch/research/results-analytics-api-contract.md`, as of `4344506`), then `to-spec`. The user chose:
  - a pinned-version pack read in the API (`GET /packs/{packId}/versions/{version}`), which tickets 06 and 11 can reuse
  - learners see their own report plus class averages, and only the teacher sees the heatmap
  - a per-round Board Neglect Heatmap with card names (server change; the merged positions grid is kept)
  - no standings in Results (they stay in ticket 10)

  The user asked for ticket 12 before 06. The spec builds and tests it without 06 by submitting assessments through the API in the live check.
- **2026-11-30:** The user asked what the Pre-test and Post-test are. After Claude explained them (the paper's identical 10 MCQs, with "I don't know", taken before and after the game), the user dropped react-web-ui 06 entirely ("no need for pre test and post test"). Claude marked it `wontfix` and deleted the untracked research note `.scratch/research/assessment-api-contract.md`. No spec had been written. The API's assessment routes and the `pretest`/`posttest` phases were not changed.
- **2026-11-30:** Round Summary spec (`.scratch/react-round-summary/spec.md`), written with `research` (agent `research-10`, note `.scratch/research/round-summary-api-contract.md`, as of `14cff09`) and then `to-spec`. The user chose:
  - every learner listed (0 / 0 when unranked, "(left)" for learners who left)
  - shared ranks and a winner line, following the paper's rule
  - the board and chains, read-only
  - a small server fix: a 400 for a bad round number, and no extending a round summary

  The user also asked that the **OpenAPI contract be updated together with the spec**. Claude wrote only today's true behaviour into it then; the 400 and 409 wait for the server change, so the contract never runs ahead of the code.
- **2026-12-03:** Trial Orientation spec (`.scratch/react-orientation/spec.md`), written with `research` (agent `research-07`, note `.scratch/research/orientation-api-contract.md`, as of `3bf321a`) and then `to-spec`. The user chose:
  - the pack's Calibration Examples plus a **browser-only practice board** (the paper's trial round was hands-on)
  - rules built from the pack for packs without examples
  - the same screen for the teacher, so it can be projected
  - How to play in the Lobby too

  The user approved the 3 tickets and asked for them to be implemented in Herdr with TDD, the maintain pass and a full verify run. The work is on branch `feat/react-orientation`, off `main`.
- **2026-12-05:** Feedback Survey spec (`.scratch/react-survey/spec.md`), written with `research` (agent `research-11`, note `.scratch/research/survey-api-contract.md`, as of `cbb1f2e`), then `to-spec` and `to-tickets`. The user said **"teacher may start a survey or skip it"** and chose:
  - the choice is made **at Game Setup** (`includeSurvey`, stored on the session)
  - a small server change adds `includeSurvey` and per-learner `surveySubmitted` to the state
  - **no phase change on the server:** the web passes through Post-test, and "skip" ends into Results
  - the paper's five scale labels
  - every statement must be rated

  The user approved 4 tickets and asked for them to be implemented in Herdr. Branch `feat/react-survey`, stacked on PR #16.
