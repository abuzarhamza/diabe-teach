// Game Setup rules (react-game-setup spec; look from claudPoc/concept-chain/setup.html). Pure rules: no React,
// no fetch, no storage.

// The fields of a pack list item Setup reads (CurriculumPackListItem satisfies it).
export interface SetupPack {
  id: string;
  title: string;
  version: string;
  cardCount: number;
  isArchived: boolean;
  isSystemPack: boolean;
  boardConfig: {
    rows: number;
    cols: number;
    minChainLength: number;
  };
}

// A round timer: whole seconds, or null for "No timer – I'll move them on" (the teacher moves the class on).
export type RoundTimerSec = number | null;

export interface RoundTimers {
  // "Building chains": timerConfig.roundMappingSec, for both rounds.
  roundMappingSec: RoundTimerSec;
  // "Reviewing chains": timerConfig.roundAdjudicationSec, for both rounds.
  roundAdjudicationSec: RoundTimerSec;
}

// The minutes each round timer offers, as in the prototype.
export const ROUND_TIMER_MINUTES = [3, 4, 5, 8, 10, 15] as const;

export const NO_TIMER_LABEL = "No timer – I'll move them on";

// The starting values: 5 minutes to build chains, 4 to review them.
export const DEFAULT_ROUND_TIMERS: RoundTimers = {
  roundMappingSec: 5 * 60,
  roundAdjudicationSec: 4 * 60,
};

// "5 min"; null (no timer) is "no timer".
export function roundTimerLabel(sec: RoundTimerSec): string {
  return sec === null
    ? "no timer"
    : `${sec / 60} min`;
}

// The packs a game can start with: archived packs never can.
export function playablePacks<P extends SetupPack>(packs: P[]): P[] {
  return packs.filter(pack => !pack.isArchived);
}

// The pack Setup chooses before the teacher does: the one ?packId names when it is playable; with no
// ?packId, the only playable pack when there is exactly one; otherwise none.
export function preselectedPackId(packs: SetupPack[], requestedPackId: string | null): string | null {
  const playable = playablePacks(packs);
  if (requestedPackId !== null) {
    return playable.some(pack => pack.id === requestedPackId)
      ? requestedPackId
      : null;
  }
  return playable.length === 1
    ? playable[0]!.id
    : null;
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1
    ? ""
    : "s"}`;
}

// "v1.1.0 · 50 cards · 7 × 7 board · chains of 4+": what the class will play with, fixed by the pack.
export function packSetupFacts({ version, cardCount, boardConfig }: SetupPack): string {
  return `v${version} · ${plural(cardCount, "card")} · ${boardConfig.rows} × ${boardConfig.cols} board · chains of ${boardConfig.minChainLength}+`;
}

// The one-line summary beside "Start game".
export function setupSummary(pack: SetupPack | null, timers: RoundTimers): string {
  if (!pack)
    return "Pick a topic in step 1.";
  return `${pack.title} v${pack.version} · Building chains: ${roundTimerLabel(timers.roundMappingSec)} · Reviewing chains: ${roundTimerLabel(timers.roundAdjudicationSec)}`;
}

// docs/api/openapi.yaml CreateSessionRequest as Setup always sends it: a Classroom Game, peer review with the
// teacher's final say, the two round timers, and the other four phases teacher-paced. Those four are an
// explicit null: a field left out would get the server's 15-minute default.
export function classroomGameRequest(packId: string, timers: RoundTimers) {
  return {
    mode: "classroom" as const,
    adjudicationMode: "peer-instructor" as const,
    packId,
    timerConfig: {
      pretestSec: null,
      trialOrientationSec: null,
      roundMappingSec: timers.roundMappingSec,
      roundAdjudicationSec: timers.roundAdjudicationSec,
      posttestSec: null,
      feedbackSurveySec: null,
    },
  };
}
