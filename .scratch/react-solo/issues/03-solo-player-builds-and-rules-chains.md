# 03: The solo player builds and rules on their own chains

**What to build:** Both rounds of a Solo Practice game work for the solo seat.
- **Building chains** (`round-N:chain-mapping`): the learner's chain builder and My chains, submitting with the participant token. Next ("Start Round N review →" or the existing label) uses the instructor token.
- **Solo review** (`round-N:peer-adjudication`): the player's own chains, each with the teacher's ruling form (Approve / Not approved, optional feedback; reuse the ruling part of the teacher review panel, without the peer-vote tally), a note that only approved chains score, rulings shown locked ("You ruled: …" with feedback), sent with the instructor token. No peer-vote controls. Next is never blocked by unruled chains.
- **Round summary** (`round-N:round-summary`): the learner summary (standing, own chains). Next from Round 1's summary deals Round 2's board.

**Blocked by:** 02

**Status:** done

**Spec:** `../spec.md`

- [x] Screen test: solo chain building submits with the participant token; Next uses the instructor token.
- [x] Screen test: solo review lists only the player's chains with ruling controls and no vote controls; a ruling is sent with the instructor token and the chain shows locked with the feedback.
- [x] Screen test: the "only approved chains score" note; Next works with unruled chains left.
- [x] Screen test: the round summary shows the learner summary for the solo seat; Next from Round 1 goes to Round 2.
- [x] Manual check in real Chrome; all checks no worse.

## Comments

**Built (2026-12-10).**
- **Domain.** `session-phase.ts`: a solo seat's `round-N:peer-adjudication` is a new view `solo-review`, titled "Solo Practice · Round N: review"; `nextPhaseLabel(phase, includeSurvey, role = "instructor")` names a solo Next into the review "Start Round N review →" (every other label is the teacher's). `adjudication.ts`: `soloRulingRequest(decision, feedback)` — feedback is optional for the solo player, but the server needs a non-blank one (`InstructorRulingActionRequest.feedback` minLength 1), so a blank one sends the stand-in "No feedback written (Solo Practice)."; `shownRulingFeedback(feedback)` hides blank feedback and that stand-in on every screen.
- **Screens.** `SoloPhaseView` (`SessionShellPage.tsx`) now shows the learner's `ChainMappingView` in each round, `SoloReviewView` in review and `RoundSummaryView` (learner summary, `solo`) in the summary. `ChainRuling` is the ruling part of the teacher's `ReviewCard`, extracted in `TeacherReviewPanel.tsx` and driven by `RulingWords` (request builder, feedback label/optional, reject word, aria-labels, "Your ruling"/"You ruled"); the teacher's card is unchanged. `SoloReviewView`: the board (Show on board), "Review your chains" with the note "Rule on each chain as a teacher would. Only chains you approve score; chains you leave unruled don't count.", each of the player's own chains (filtered by participantId) with "Feedback for yourself (optional)", Approve / Not approved (named "Approve <path>" / "Not approved: <path>"), locked "You ruled: Approved — feedback", a status toast and a refusal alert. No vote controls, no tally. `InstructorControls` passes the solo role when `state.mode === "solo"`. `MyChains`' `reviewed` is now `"class" | "self"`: "self" shows "You ruled: …" instead of the class tally and "Teacher: …" (so the summary never shows the stand-in).
- Tokens needed no API change: chains go with the participant token, advance and rulings with the instructor token (ticket 02's `seatToken`).

**For ticket 04 / later.** `ChainStatus` still reads "· teacher ruling 🔒" on a solo chain; the control bar's "N chains still to check" note never showed text in the manual check (it is a polite live region, empty there; not investigated); `HowToPlayPanel` still speaks of classmates and a teacher in solo. Round 2's summary Next reads "Show results →" (ends the game, ticket 04).

**Red → green cycles.**
1. `solo-rounds.test.tsx` "submits a chain with the participant token and lists it in My chains" → red (Coming soon placeholder, no Board); green with `ChainMappingView` in `SoloPhaseView`.
2. `session-phase.test.ts` "the solo player's rounds": "builds chains…" passed at once (pinned by 1); "reviews their own chains in a solo review" → red (`view: "adjudication"`); "names Next into the review…" → red `expected 'Start Round 1 peer review →' to be 'Start Round 1 review →'`; green with `soloFacts` and the role-aware `nextPhaseLabel`.
3. "moves on to the review with \"Start Round 1 review →\", sent with the instructor token" → red (no such button); green by passing the solo role from `InstructorControls`.
4. "lists the player's chains, each with Approve / Not approved…" and "sends a ruling with the instructor token and shows the chain locked…" → red (placeholder); green with `ChainRuling` extracted and `SoloReviewView`.
5. `adjudication.test.ts` solo ruling (3 tests) → red (functions missing); green with `soloRulingRequest`/`shownRulingFeedback`.
6. "rules with no feedback (it is optional)…" → red: the fake server, like the real one, answered 400 to blank feedback, so no lock showed; green with `RulingWords.toRequest` and `shownRulingFeedback` in the lock line.
7. "says only approved chains score, and Next to the results works with chains left unruled" → passed at once (note written in cycle 4); proved by deleting the note sentence (failed), restored.
8. "shows the learner summary with their standing and their own rulings, without class votes" → red (placeholder); green with the summary in `SoloPhaseView` and `MyChains` `reviewed="self"`. "Next from Round 1's summary deals Round 2's board" passed at once; proved, with the two other Next tests, by taking `advance` out of the instructor-token actions (3 failed), restored.

**Checks.** typecheck, typecheck:web, vitest `--no-file-parallelism` (116 files, 1681 tests), lint (29, baseline), lint:web, lint:boundaries (6, baseline), build:web: all pass. No server change, so no BDD run.

**Manual check** (run `verify-solo03-rounds`, dev:prototype, real Chrome, started signed out): Start Solo Practice as Asha → trial round → "Start Round 1 →" → board (min 4); two chains submitted (`POST …/rounds/1/chains -> 201` ×2), My chains lists both. "Start Round 1 review →" → "Review your chains" with the note, 2 cards, Approve / Not approved per card, "Feedback for yourself (optional)", no votes. Approved chain 1 with "Every link holds.", Not approved chain 2 blank: both `…/adjudicate -> 200`, cards locked "You ruled: Approved — Every link holds." / "You ruled: Not approved". Round 1 results: "Round 1 winner: Asha", row "1 Asha (you) 4 1", own rulings, no class votes. "Start Round 2 · new board →" dealt a new board; one chain, review left unruled, "Show Round 2 results →" enabled and worked: "No approved chains this round…", row "— Asha (you) 0 0", Next "Show results →". No console errors. Evidence: `.verification/verify-solo03-rounds/solo-rounds/`.
