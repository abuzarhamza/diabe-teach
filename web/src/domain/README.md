# Layer 1: Pure UI Domain (`web/src/domain/`)

Put **pure UI domain rules and calculations** here (per [ADR-0008](../../../docs/adr/0008-simple-three-layer-ddd-react-vite-frontend.md)):
- Concept Chain rules on the dealt board: touching (Chebyshev-8), the pickable cells, press (push or pop), Undo and Clear, long enough, the same chain forward or reversed, a path's labels, the submit body and blocker, a refused submit in learner words (`chain-path.ts`)
- Peer Adjudication on a round's chain list: a learner's latest vote, the tally (each voter's latest vote only), To check, ruled, classmates' chains, the unchecked count, the peer-vote and ruling bodies, the refusal sentences (`adjudication.ts`)
- Results wording and arithmetic: whole percentages, signed point changes, the missing-test sentences, the Uncertainty Calibration sentence, topics crossed from the Chain Diversity Index, neglected keywords grouped by Semantic Domain, heatmap intensity and shading steps (`results-report.ts`)
- Feedback survey rules: the five paper scale labels as named constants 1–5, completion checks, the submit body (trimmed comments omitted when blank), comment word counting (`word-count`, 1,000-word limit), the refusal sentences, and the teacher's answered count (excluding departed learners) and roster (`feedback-survey.ts`)
- The teacher's roster during chain mapping: each learner's chain count this round, departed learners marked (`round-roster.ts`)
- Trial Orientation and the Lobby's How to play: the rule lines from the pack's boardConfig (without the pack's numbers when it is unknown), the pack-read error sentence, the calibration board and the broken step of a Calibration Example, the practice deal (seeded with `seedrandom`, as the server's board dealer) and the practice check (`orientation.ts`)
- Sign-up code ("Enter your code", ADR-0011): what a code looks like (8 characters, never 0, O, 1 or I), the checks before verify and resend, and the refusals as the teacher reads them (`sign-up-code.ts`)
- Phase countdown, grace-period math and whether submissions are open (`phase-timer.ts`)
- Game Session phase-to-view mapping (`session-phase.ts`)
- Solo Practice: the create body (built-in pack, self-paced, no survey, trimmed name left out when blank) and the refused-start sentence (`solo-practice.ts`); which Capability Token each call sends from a seat, a solo seat holding both (`seat-token.ts`)
- Game Setup rules: playable packs, the preselected pack, round timer choices and defaults, the summary line, the Classroom Game create body, the unusable-`?packId` and no-packs sentences, and the refused-start sentences (422/404/400/network) (`game-setup.ts`)
- Pack Editor rules: word cleaning, board size, pack and card ids, the new-pack body, the next Pack Version and its body (`pack-editor.ts`)
- Pack wording: byline, board summary, pack refusal sentences (409/403/422/400/network), validator issues named by the part of the pack they concern (`pack-library.ts`)

## Boundary Rules (Enforced by `npm run lint:boundaries`)
- **Pure TypeScript only.**
- **Never import:** `react`, `react-dom`, `react-router`, `web/src/api/*`, `web/src/features/*`, `fetch`, `localStorage`, or `sessionStorage`.
