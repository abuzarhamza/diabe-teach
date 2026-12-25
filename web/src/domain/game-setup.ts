// Game Setup rules (react-game-setup spec; look from claudPoc/concept-chain/setup.html). Pure rules: no React,
// no fetch, no storage.

import type { ApiRefusal } from "./login-errors.ts";
import { NETWORK_ERROR_SENTENCE } from "./login-errors.ts";

// The fields of a pack list item Setup reads (CurriculumPackListItem satisfies it).
export interface SetupPack {
  id: string;
  title: string;
  version: string;
  cardCount: number;
  isArchived: boolean;
  isSystemPack: boolean;
  // Whether the pack carries a perception survey; without one the game can't end with the feedback survey.
  hasPerceptionSurvey: boolean;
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

// "Include a feedback survey": on by default, but never for a pack without a survey (the checkbox is then
// off and disabled, with NO_SURVEY_SENTENCE).
export function includesSurvey(pack: SetupPack, wanted: boolean): boolean {
  return wanted && pack.hasPerceptionSurvey;
}

export const NO_SURVEY_SENTENCE = "This pack has no survey.";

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

// The one-line summary beside "Start game". `includeSurvey` is the choice as it will be sent (includesSurvey).
export function setupSummary(pack: SetupPack | null, timers: RoundTimers, includeSurvey: boolean): string {
  if (!pack)
    return "Pick a topic in step 1.";
  const survey = includeSurvey
    ? "on"
    : "off";
  return `${pack.title} v${pack.version} · Building chains: ${roundTimerLabel(timers.roundMappingSec)} · Reviewing chains: ${roundTimerLabel(timers.roundAdjudicationSec)} · Feedback survey: ${survey}`;
}

// docs/api/openapi.yaml CreateSessionRequest as Setup always sends it: a Classroom Game, peer review with the
// teacher's final say, the two round timers, and the other four phases teacher-paced. Those four are an
// explicit null: a field left out would get the server's 15-minute default. `includeSurvey` is always sent
// (the server's default is true).
export function classroomGameRequest(packId: string, timers: RoundTimers, includeSurvey: boolean) {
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
    includeSurvey,
  };
}

// Shown above the topics when ?packId names a pack that is archived or not in the list.
export const REQUESTED_PACK_UNUSABLE = "The pack in your link can't be used: it is archived or no longer available. Pick a topic below.";

// Shown instead of the topics when there is no playable pack.
export const NO_PACKS_SENTENCE = "There are no packs to pick from yet.";

// The tile under the topics that opens the Pack Editor, always shown so making a topic needs no hunting.
export const NEW_PACK_LINK = "Create a new pack";
export const NEW_PACK_HINT = "Your own topic and cards";

// True when ?packId names a pack no game can start with (archived, or not in the list).
export function requestedPackUnusable(packs: SetupPack[], requestedPackId: string | null): boolean {
  return requestedPackId !== null && !playablePacks(packs).some(pack => pack.id === requestedPackId);
}

const COULD_NOT_START = "Couldn't start the game. Try again.";
const ADD_CARDS = "Pick another topic, or add cards to the pack.";

function wholeNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value)
    ? value
    : null;
}

// "Thyroid basics has 30 cards, but its 7 × 7 board needs 49. …", from the 422's details.
function tooFewCardsSentence(details: ApiRefusal["details"], pack: SetupPack | null): string {
  const cardCount = wholeNumber(details?.cardCount);
  const requiredCardCount = wholeNumber(details?.requiredCardCount);
  if (cardCount === null || requiredCardCount === null)
    return `That pack doesn't have enough cards for its board. ${ADD_CARDS}`;
  const rows = wholeNumber(details?.rows);
  const cols = wholeNumber(details?.cols);
  const board = rows !== null && cols !== null
    ? `${rows} × ${cols} board`
    : "board";
  return `${pack?.title ?? "That pack"} has ${plural(cardCount, "card")}, but its ${board} needs ${requiredCardCount}. ${ADD_CARDS}`;
}

// The sentence for a refused "Start game" (POST /api/v1/sessions). A 401 never needs one: the shared client
// signs the teacher out and the Login screen says why.
export function setupRefusalSentence(refusal: ApiRefusal, pack: SetupPack | null): string {
  switch (refusal.code) {
    case "PACK_VALIDATION_FAILED":
      return tooFewCardsSentence(refusal.details, pack);
    case "PACK_NOT_FOUND":
      return "That pack is no longer available. Pick another topic.";
    case "NETWORK_ERROR":
      return NETWORK_ERROR_SENTENCE;
    default:
      return COULD_NOT_START;
  }
}
