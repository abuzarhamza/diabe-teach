// Game Session phases as the Session Shell shows them (react-web-ui spec, `session-phase.ts`).
// Pure rules: no React, no fetch, no storage. The server owns the phase; this only says, for the
// state's `currentPhase` and the seat's role, which view to render, its title and step, and which
// session controls the screen offers.

// docs/api/openapi.yaml `PhaseIdentifier`, in the order a Game Session moves through them.
export const PHASE_IDENTIFIERS = [
  "pretest",
  "trial-orientation",
  "round-1:chain-mapping",
  "round-1:peer-adjudication",
  "round-1:round-summary",
  "round-2:chain-mapping",
  "round-2:peer-adjudication",
  "round-2:round-summary",
  "posttest",
  "feedback-survey",
  "completed",
] as const;

export type PhaseIdentifier = typeof PHASE_IDENTIFIERS[number];

// The Capability Token seat's role: the teacher running the game, a learner in it, or the one player of a
// Solo Practice game, who is both (react-solo spec).
export type SessionRole = "instructor" | "participant" | "solo";

// The phase views of features/game-session/views/. `pretest` is the Lobby: react-web-ui 06 (the
// Pre-test and Post-test screens) was dropped, so no Assessment View shares that phase.
export type SessionView
  = | "lobby"
    | "solo-start"
    | "assessment"
    | "orientation"
    | "chain-mapping"
    | "adjudication"
    | "solo-review"
    | "round-summary"
    | "survey"
    | "results";

export interface PhaseScreen {
  title: string;
  // 1-based position of the phase in PHASE_IDENTIFIERS (of PHASE_STEP_COUNT).
  step: number;
  view: SessionView;
  // Instructor controls: Advance Phase, +1 Min Extend, End Session.
  canAdvance: boolean;
  canExtend: boolean;
  canEnd: boolean;
  // Learner control: Leave Session.
  canLeave: boolean;
  // Once the game has ended, a link to play again in place of the controls: the instructor's "Start a new
  // game" (Game Setup), the solo player's "Practise again" (Solo Practice on /login).
  canStartNewGame: boolean;
  // The phase timer (a countdown, or "Teacher-paced"): never in Solo Practice, which is self-paced.
  showsTimer: boolean;
}

export const PHASE_STEP_COUNT = PHASE_IDENTIFIERS.length;

interface PhaseFacts {
  title: string;
  view: SessionView;
  // The phase has a timer setting (SessionTimerConfig), so an instructor may extend it.
  // Round summaries and `completed` have none (their phaseEndsAt equals phaseStartedAt).
  timed: boolean;
}

const PHASE_FACTS: Readonly<Record<PhaseIdentifier, PhaseFacts>> = {
  "pretest": { title: "Pre-test", view: "lobby", timed: true },
  "trial-orientation": { title: "Trial round", view: "orientation", timed: true },
  "round-1:chain-mapping": { title: "Round 1: build chains", view: "chain-mapping", timed: true },
  "round-1:peer-adjudication": { title: "Round 1: peer review", view: "adjudication", timed: true },
  "round-1:round-summary": { title: "Round 1: results", view: "round-summary", timed: false },
  "round-2:chain-mapping": { title: "Round 2: build chains", view: "chain-mapping", timed: true },
  "round-2:peer-adjudication": { title: "Round 2: peer review", view: "adjudication", timed: true },
  "round-2:round-summary": { title: "Round 2: results", view: "round-summary", timed: false },
  "posttest": { title: "Post-test", view: "assessment", timed: true },
  "feedback-survey": { title: "Feedback survey", view: "survey", timed: true },
  "completed": { title: "Results", view: "results", timed: false },
};

export function isPhaseIdentifier(value: unknown): value is PhaseIdentifier {
  return typeof value === "string" && (PHASE_IDENTIFIERS as readonly string[]).includes(value);
}

// What the Session Shell shows in `phase` to someone holding a `role` seat. Whether a timed phase
// actually has a deadline (`phaseEndsAt` is null when instructor-driven) is phase-timer.ts's question.
export function phaseScreen(phase: PhaseIdentifier, role: SessionRole): PhaseScreen {
  if (role === "solo")
    return soloPhaseScreen(phase);
  const facts = PHASE_FACTS[phase];
  const open = phase !== "completed";
  const instructor = role === "instructor";
  return {
    title: facts.title,
    step: PHASE_IDENTIFIERS.indexOf(phase) + 1,
    view: facts.view,
    canAdvance: instructor && open,
    canExtend: instructor && facts.timed,
    canEnd: instructor && open,
    canLeave: !instructor && open,
    canStartNewGame: instructor && !open,
    showsTimer: true,
  };
}

// The solo player's own view and title where they differ from the class's: Pre-test is a short start
// screen, and peer review is a solo review, where the player rules on their own chains (no peers).
function soloFacts(phase: PhaseIdentifier): Pick<PhaseFacts, "title" | "view"> {
  if (phase === "pretest")
    return { title: "Getting started", view: "solo-start" };
  const facts = PHASE_FACTS[phase];
  if (facts.view === "adjudication")
    return { title: `Round ${roundNumberOf(phase)}: review`, view: "solo-review" };
  return facts;
}

// The round of a "round-N:…" phase.
function roundNumberOf(phase: PhaseIdentifier): string {
  return phase.slice("round-".length, phase.indexOf(":"));
}

// The Solo Practice player moves their own game on (Next, End game) at their own pace: no timer, no
// "+1 min", and no Leave (leaving would empty their own game). Pre-test is a short start screen, not the
// Lobby: there is no Room Code to share and no class to wait for. At Results they may play again. The pill
// names the mode.
function soloPhaseScreen(phase: PhaseIdentifier): PhaseScreen {
  const facts = soloFacts(phase);
  const open = phase !== "completed";
  return {
    title: `Solo Practice · ${facts.title}`,
    step: PHASE_IDENTIFIERS.indexOf(phase) + 1,
    view: facts.view,
    canAdvance: open,
    canExtend: false,
    canEnd: open,
    canLeave: false,
    canStartNewGame: !open,
    showsTimer: false,
  };
}

// The phase an `advance` moves the session to, or null from `completed` (the server then changes nothing).
export function nextPhase(phase: PhaseIdentifier): PhaseIdentifier | null {
  return PHASE_IDENTIFIERS[PHASE_IDENTIFIERS.indexOf(phase) + 1] ?? null;
}

// The instructor's next-phase button, named by the phase it enters. Entering Round 2 deals a fresh
// board, so its label says so. `pretest` is never entered by an advance, and `posttest` never shows a
// label of its own: the web passes through it on the way to the feedback survey (react-survey spec).
const ENTER_LABELS: Readonly<Record<Exclude<PhaseIdentifier, "pretest" | "posttest">, string>> = {
  "trial-orientation": "Start the trial round →",
  "round-1:chain-mapping": "Start Round 1 →",
  "round-1:peer-adjudication": "Start Round 1 peer review →",
  "round-1:round-summary": "Show Round 1 results →",
  "round-2:chain-mapping": "Start Round 2 · new board →",
  "round-2:peer-adjudication": "Start Round 2 peer review →",
  "round-2:round-summary": "Show Round 2 results →",
  "feedback-survey": "Start the feedback survey →",
  "completed": "Finish the game →",
};

// The label in a game without the feedback survey, where Round 2's results and Post-test end the game.
const SHOW_RESULTS_LABEL = "Show results →";

// The phases whose Next goes on to the feedback survey, or ends the game when there is none.
export function leadsToSurveyOrResults(phase: PhaseIdentifier): boolean {
  return phase === "round-2:round-summary" || phase === "posttest";
}

// The label of the button that moves on from `phase`, or null when there is nowhere to go. `includeSurvey`
// is the teacher's Setup choice (state.includeSurvey). The solo player's review has no peers, so Next into
// it reads "Start Round N review →", and a solo game never has the survey, so its end reads "Show results →".
export function nextPhaseLabel(phase: PhaseIdentifier, includeSurvey: boolean, role: SessionRole = "instructor"): string | null {
  const next = nextPhase(phase);
  if (role === "solo" && next !== null && PHASE_FACTS[next].view === "adjudication")
    return `Start Round ${roundNumberOf(next)} review →`;
  if (leadsToSurveyOrResults(phase)) {
    return includeSurvey && role !== "solo"
      ? ENTER_LABELS["feedback-survey"]
      : SHOW_RESULTS_LABEL;
  }
  return next === null || next === "pretest" || next === "posttest"
    ? null
    : ENTER_LABELS[next];
}

// The React key for a phase view: a new phase or a new round mounts the view afresh (no useEffect resets).
export function roundViewKey(phase: PhaseIdentifier, activeRoundNumber: number | null): string {
  return `${phase}:${activeRoundNumber ?? "-"}`;
}
