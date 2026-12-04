# Spec: Results, the learner report and class analytics, in the React web app

**Status:** ready-for-agent
**Supersedes:** the "What to build" and acceptance criteria of `.scratch/react-web-ui/issues/12-results-analytics-view.md` (that ticket now points here).
**Depends on:**
- react-web-ui 09, delivered as react-adjudication 01–04 and done as of `b194568`. Approved chains are what the Chain Diversity Index counts.
- react-web-ui 06 (Pretest / Posttest), **not built yet**. Results is built and tested without it:
  - screen tests serve every report shape through the fake fetch
  - the live check submits both assessments through the API (research §3)
  - once 06 lands, the same screens show real test results with no change
**Research:** `.scratch/research/results-analytics-api-contract.md`, as of `4344506`.
**Decided by the user on 2026-11-28:**
- Add a pinned-version pack read to the API.
- The learner sees their own report next to the class averages.
- The heatmap is the teacher's only, one per round, with card names. This needs a server change.
- No standings in Results; they stay in ticket 10.
- Same test seam as before.

## Problem Statement

When the teacher ends the game, or the class reaches `completed`, everyone sees "Results" with "This part of the game is coming soon".

**Learners** get no picture of what they learned:
- whether their Posttest beat their Pretest
- whether they now say "I don't know" more often instead of guessing (Uncertainty Calibration)
- how widely their approved chains crossed the pack's Semantic Domains (the Chain Diversity Index)
- which keywords they never used in any chain

**The teacher** has nothing to show where the class stood before and after the game, or which parts of the board the class ignored. The Board Neglect Heatmap exists to surface exactly those curriculum blind spots.

The API computes all of these numbers (`getSessionAnalytics`), but two gaps stop the browser from presenting them well:

1. **Card and domain names.** The report gives neglected keywords as ids. At `completed` the board is gone, and the only pack read returns the **latest** Pack Version, not the one the game was pinned to. If the pack was re-published, the names could be wrong. Tickets 06 (the questions) and 11 (the survey items) need the pinned version for the same reason.
2. **The heatmap merges rounds.** The cohort heatmap merges Round 1 and Round 2 by board position, and each round deals a different card to each position. A cell therefore isn't one keyword, so it can't tell the teacher which Keyword Cards were overlooked.

## Solution

### API: two small additions (expand, don't break)

- **Pinned-version pack read.** `GET /api/v1/packs/{packId}/versions/{version}` returns that exact Pack Version.
  - The shape and the redaction are the same as today's pack-by-id read: no token needed, and the answer key is withheld without one.
  - It returns 404 `PACK_NOT_FOUND` when that version was never registered.
- **Per-round heatmaps.** The cohort summary gains `roundNeglectHeatmaps`, one entry per round with a stored board.
  - Each cell says which card sat there in that round (id and label) and how many cohort learners never used that card in that round.
  - The existing merged `boardNeglectHeatmap` stays, documented as positions merged across rounds, so nothing breaks.

### The learner's Results screen (at `completed`)

1. **Pretest and Posttest**, side by side. Each shows:
   - correct %, wrong guesses and "I don't know" answers
   - the Uncertainty Calibration ratio
   - the change between the two: knowledge gain (Posttest correct % minus Pretest correct %) and guessing reduction (Pretest wrong-guess % minus Posttest wrong-guess %)

   The class averages appear beside them. Missing tests are explained in plain words, for example "You didn't take the Pretest" or "Only the Pretest was taken, so there's no change to show yet".
2. **Chain Diversity Index**, shown as "your approved chains crossed N of the pack's M topics". The class average is shown next to it. The index is 0 when the learner has no approved chain, and the screen says why.
3. **Keywords you never used**, grouped by Semantic Domain, with their display labels from the pinned Pack Version.

The learner never sees the heatmap or anyone else's report.

### The teacher's Results screen

1. **The class before and after:**
   - Pretest and Posttest mean correct %, plus Posttest mean wrong guesses and "I don't know" answers
   - the mean Chain Diversity Index
   - the number of learners counted (those who left are excluded, and the screen says so)
2. **Board Neglect Heatmap**, one grid per round. Each cell is shaded by the share of the class that never used that card, and shows its label and the count ("4 of 6").
   - The grid is a table with row and column headers, so a screen reader reads it cell by cell.
   - A short key explains the shading.
   - An empty state covers no board dealt.
3. **"Start a new game"** stays where the control bar was.

### Freshness

Results is polled every few seconds while it is showing. The numbers can still change at `completed`, because a late ruling or a learner leaving changes them. An update needs no reload.

## User Stories

### Learner

1. As a learner, I want to see my Results when the game ends, so that I know how I did.
2. As a learner, I want my Pretest and Posttest correct percentages side by side, so that I can see whether I improved.
3. As a learner, I want the knowledge gain stated plainly ("+20 points"), so that I don't have to work it out.
4. As a learner, I want to see how many answers were wrong guesses and how many were "I don't know" in each test, so that I can see how I handled uncertainty.
5. As a learner, I want my Uncertainty Calibration ratio for each test, explained in one sentence, so that I understand what saying "I don't know" means for me.
6. As a learner, I want the guessing reduction stated plainly, so that I can see whether I guess less now.
7. As a learner, I want the class averages beside my numbers, so that I can compare myself with the class.
8. As a learner who didn't take the Pretest, I want to be told so, instead of seeing empty boxes, so that the page makes sense.
9. As a learner who only took the Pretest, I want to be told there is no change to show, so that I'm not confused by blanks.
10. As a learner in a game whose pack has no assessment, I want the test section hidden or explained, so that I'm not shown meaningless zeros.
11. As a learner, I want my Chain Diversity Index shown as how many of the pack's topics my approved chains crossed, so that the number means something.
12. As a learner with no approved chain, I want to be told that only approved chains count, so that a 0 doesn't feel like a mistake.
13. As a learner, I want the keywords I never used listed by topic, with their names, so that I know what to revise.
14. As a learner, I want those names to come from the exact pack version we played, so that they match the board I saw.
15. As a learner who used every keyword, I want a positive message instead of an empty list, so that I know it's good.
16. As a learner, I want numbers rounded sensibly (whole percentages), so that they're easy to read.
17. As a learner, I want my Results to update if the teacher rules on a chain after the game, so that the page is never stale.
18. As a learner who left the game, I want to still see my own report, so that leaving doesn't erase what I did.
19. As a learner, I want to never see another learner's report, so that my classmates' results stay private.
20. As a learner using a screen reader, I want every number labelled with its meaning, so that I can read Results without seeing the layout.

### Teacher

21. As the teacher, I want the class Pretest and Posttest averages, so that I can see whether the game helped.
22. As the teacher, I want the class's Posttest wrong-guess and "I don't know" averages, so that I can see how well the class recognises its gaps.
23. As the teacher, I want the class's mean Chain Diversity Index, so that I can see how broadly the class connected topics.
24. As the teacher, I want to know how many learners these numbers cover, and that learners who left are excluded, so that I read them correctly.
25. As the teacher, I want a Board Neglect Heatmap for each round, so that I can see which keywords the class ignored in that round.
26. As the teacher, I want each heatmap cell to show the keyword and how many learners never used it ("4 of 6"), so that I can act on it.
27. As the teacher, I want the shading to grow with the share of learners who ignored a keyword, with a key, so that blind spots stand out.
28. As the teacher, I want a message when no board was dealt, so that an empty heatmap makes sense.
29. As the teacher, I want the heatmap readable as a table by a screen reader, so that it's accessible.
30. As the teacher, I want the "Start a new game" link to stay, so that I can set up the next game.
31. As the teacher, I want Results to update after a late ruling, so that the numbers are current.
32. As the teacher, I want blank test averages explained ("No learner took the Posttest"), so that I know why.

### For the people building the app and the API

33. As a developer, I want a pack read for an exact Pack Version, so that Results, Assessment and Survey all show the pack the game was played with.
34. As a developer, I want a per-round heatmap with card ids and labels, so that the heatmap means what the glossary says.
35. As a developer, I want the old merged heatmap kept and documented, so that nothing that reads it breaks.
36. As a developer, I want the analytics response typed exactly as the contract describes it, so that views never guess its shape.
37. As a developer, I want the report rules as pure functions, so that they are tested without a browser. These are: the rounding, the wording of each missing-test state, the topic count from the index, neglected cards grouped by domain, and the heatmap intensity.
38. As a developer, I want analytics fixtures in the shared test support, so that every report shape can be served in tests.

## Implementation Decisions

### API: pinned-version pack read
- **The route.** It is a new route file with its own `config.path` and method, under the packs implementation folder, like every other route. It is wrapped in `createApiHandler` with the same auth as the pack-by-id read.
- **The use case.** It calls the repository's existing `findByIdAndVersion`. It returns the same `CurriculumPackDetail` shape as `GET /packs/{packId}`, with the same redaction of the assessment answer key when no token is sent.
- **Not found.** A version that was never registered gets 404 `PACK_NOT_FOUND` with `details { packId, version }`.
- **Contract.** A new operation `getCurriculumPackVersion`, with path parameters `packId` and `version`.
- **Routing check.** A route test proves `/packs/{id}` and `/packs/{id}/versions/{v}` don't shadow each other. The repo forbids redirects, so each route stands alone.

### API: per-round heatmaps (expand only)
- `CohortAnalyticsReport` gains a required `roundNeglectHeatmaps: RoundNeglectHeatmap[]`. There is one entry per stored round board, in round order, and the list is `[]` before any board.
- `RoundNeglectHeatmap` is `{ roundNumber, rows, cols, cells }`.
  - `cells[row][col]` is `{ row, col, keywordId, displayLabel, neglectCount }`.
  - `neglectCount` is how many cohort learners never used that card in that round's chains, whatever the chain's verdict. The cohort is the learners who haven't left, the same rule as today.
  - The labels come from the stored board's card copies, so they are always the dealt ones.
- `boardNeglectHeatmap` is kept and its description sharpened: positions merged across rounds. The web stops reading it. Removing it is a later contract change, out of scope.

### Contract notes (docs only)
- `getSessionAnalytics`:
  - the numbers can still change at `completed`, through late rulings and leaves
  - a participant token for nobody in the session gets an empty report (recorded, not fixed)
  - `PACK_NOT_FOUND` can come back when the pinned pack is missing

### Web: API modules
- **Sessions API:** `getSessionAnalytics(sessionId)` with the seat's Capability Token.
  - The types follow the contract: `LearnerMetacognitiveReport`, `AssessmentStageSummary`, `CohortAnalyticsReport` (with `roundNeglectHeatmaps`) and `SessionAnalyticsResponse`.
  - `participantReport` is typed as present for the participant role and absent for the instructor, which is what the server does (research mismatch 3).
- **Packs API:** `getPackVersion(packId, version)`, which sends no token.

### Web: hooks
- **`useSessionAnalytics(sessionId)`** polls every 5 seconds while Results shows. Results numbers change rarely, so the slower interval is enough. The key includes the seat token, like `useRoundChains`.
- **`usePinnedPack(packId, packVersion)`** fetches once and caches by id and version. It falls back to the latest-version read only when the state has no `packVersion`, which happens for sessions stored before versions were pinned.

### Web: domain (a pure results module)
- **Percentages** are rounded to whole numbers for display. Deltas are signed, in points ("+20 points", "−5 points").
- **Test-state wording.** Each missing-test state has its own sentence:
  - no Pretest
  - Pretest only
  - both
  - a pack with no assessment (`totalQuestions === 0`), where the test section is hidden
- **Calibration sentence.** One sentence per stage. The words follow the glossary: Uncertainty Calibration, Assessment Attempt. They never say "test score", "guessing rate" or "confidence score".
- **Topics crossed.** The index times the pinned pack's domain count, rounded, as "N of M topics". With no approved chain, the sentence says only approved chains count.
- **Neglected cards grouped by domain.** The ids are joined to the pinned pack's cards and domains. An id missing from the pack falls back to the id itself, so nothing is dropped.
- **Heatmap intensity.** `neglectCount / participantCount`, clamped to 0..1, and 0 when `participantCount` is 0. It is mapped to a small number of shading steps, with one key.

### Web: views
- `SessionShellPage` routes view `"results"` by role: the learner report or the teacher's class view.
- **Reuse.** The read-only board styles from `ChainBoard` are reused for the heatmap's grid look. The heatmap itself is a `<table>` with row and column headers, not buttons.
- **Shared by both roles:**
  - The teacher keeps "Start a new game" in place of the control bar.
  - Loading shows a short "Working out your results…".
  - A failed fetch shows the error banner and keeps retrying on the poll.
  - A 403 `FORBIDDEN_ROLE` shows the existing no-seat screen.
- **No `useEffect` or `flushSync`.** Words in the glossary's _Avoid_ lists are not used.

## Testing Decisions

- **What a good test checks:** only what a learner or teacher can see (text, table cells, labels) and the requests the fake fetch records. It never checks hook internals. Since `a171833`, every request needs a reply, so each test serves the analytics and pinned-pack replies. This is the seam the user confirmed on 2026-11-28.
- **Backend tests** use the existing style (`tests/functions/session-analytics.test.ts`, the pack route tests):
  - **The pinned-version read:**
    - returns the exact older version after a newer one is registered
    - withholds the answer key with no token
    - returns 404 for an unknown version
    - leaves the existing pack-by-id route unchanged
  - **`roundNeglectHeatmaps`:**
    - one grid per stored board, with each cell's card id and label
    - counts per card per round; a card used in Round 1 is still neglected in Round 2 if not used there
    - learners who left are excluded
    - `[]` before any board
    - `boardNeglectHeatmap` unchanged
  - **Contract and generated-schema tests** stay green.
  - **BDD:** one step in `assessment-journey` (or the session journey) asserting `roundNeglectHeatmaps`, run alone on `dev:local`.
- **Domain test:** rounding and signed deltas; each test-state sentence; topics crossed; grouping neglected cards by domain, including an unknown id; heatmap intensity, including 0 learners and full neglect.
- **Rendered screens over the fake fetch.** Analytics fixtures are added to the shared session fixtures for every report shape.
  - **Learner:**
    - both tests, with deltas and class averages
    - no Pretest; Pretest only; a pack with no assessment
    - the index with topic counts, and the no-approved-chain sentence
    - neglected cards grouped by domain, with labels from the pinned version; the request goes to `…/versions/{packVersion}`, not the latest
    - the "used every keyword" message
    - no heatmap and no other learner's data
  - **Teacher:**
    - class means and the learners-counted line
    - one heatmap per round, with labels and "n of N"
    - the shading step follows the intensity
    - the empty state with no board
    - "Start a new game" is present
    - no learner report
- **Live check:** new features in `verify-diabe-teach-web`, added through `maintain-verification-skill`, on `dev:prototype` with no `VITE_API_KEY`:
  1. Two learners join.
  2. Each submits a Pretest through the API in `pretest`.
  3. They play a round, and the teacher approves one chain.
  4. Each submits a Posttest through the API in `posttest`.
  5. The class reaches `completed`.
  6. Each learner's Results shows the deltas, the index and named neglected cards.
  7. The teacher's Results shows the class means and a heatmap per round.

  The API steps go away once ticket 06 exists.

## Out of Scope

- **Assessment and Survey screens.** These are tickets 06 and 11. Results only reads the analytics.
- **Round standings.** These are ticket 10, by the user's choice.
- **The answer key review.** It comes only in the Posttest reply, so it belongs to ticket 06.
- **Survey results.** No read route exists.
- **Removing `boardNeglectHeatmap` from the contract.** That is a later contract step.
- **Fixing the empty report for an unknown participant token,** and the missing phase gate on rulings after `completed`. Both are recorded only.
- **Exporting or printing Results, or comparing several games.**
- **Any cohort mean the API doesn't compute,** such as Pretest wrong-guess means or mean deltas.

## Further Notes

- **Mismatches from the research note:**
  - Recorded in the contract notes: (1) `PACK_NOT_FOUND`, (2) the empty report for an unknown token, (5) numbers that can still change at `completed`.
  - Avoided by the web: (3) the typing of `participantReport`.
  - Addressed by the new per-round heatmap: (4) the glossary's "which Keyword Cards" meaning.
- **The two metrics are this project's, not the paper's.** The Chain Diversity Index and the Board Neglect Heatmap are not in the source paper. The paper only motivates "I don't know" being counted separately from wrong answers. Results words them carefully and doesn't present them as validated measures.
- **The pinned-version pack read is reusable.** Tickets 06 and 11 should use it for questions and survey items, so they never show a newer version's content.
