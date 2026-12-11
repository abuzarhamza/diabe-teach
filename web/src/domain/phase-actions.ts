// What a refused instructor phase action (advance, +1 min, end) means for the game screen
// (react-game-setup spec, "Instructor control bar"). Pure rules: no React, no fetch, no storage.

import type { PhaseTiming } from "./phase-timer.ts";
import type { PhaseIdentifier, PhaseScreen, SessionRole } from "./session-phase.ts";
import { hasCountdown } from "./phase-timer.ts";
import { leadsToSurveyOrResults } from "./session-phase.ts";

// The 409 codes that mean another tab, a co-teacher or the clock changed the game first: the screen
// says so and asks for the state again.
const MOVED_ON_CODES: ReadonlySet<string> = new Set([
  "INVALID_PHASE_TRANSITION",
  "CONCURRENT_UPDATE_CONFLICT",
  "SESSION_ALREADY_COMPLETED",
  "PHASE_HAS_NO_TIMER",
]);

export const ALREADY_MOVED_ON = "The game had already moved on.";

// "moved-on": show ALREADY_MOVED_ON and refetch the state. "no-seat": the server no longer accepts this
// tab's seat (403 FORBIDDEN_ROLE or PARTICIPANT_HAS_LEFT), so show the no-seat screen. "other": show
// the refusal's own message.
export type PhaseActionRefusal = "moved-on" | "no-seat" | "other";

export function phaseActionRefusal(error: { status: number; code: string }): PhaseActionRefusal {
  if (error.status === 409 && MOVED_ON_CODES.has(error.code))
    return "moved-on";
  if (error.status === 403)
    return "no-seat";
  return "other";
}

// "+1 min" is offered when the phase may be extended (phaseScreen: an instructor in a timed phase) and it
// has a deadline (the timer: not teacher-paced, not a round summary). An expired deadline still counts:
// the server extends from now, so the phase reopens.
export function offersExtend(screen: PhaseScreen, timing: PhaseTiming): boolean {
  return screen.canExtend && hasCountdown(timing);
}

// What the teacher's Next does (react-survey spec): "advance" moves to the next phase; "advance-twice" moves
// from Round 2's results through Post-test into the feedback survey, so the class never sees Post-test;
// "end" ends the game into Results (the End game call, with no confirm) when the teacher left the survey out.
// A Solo Practice game never has the survey (react-solo spec), whatever its state says: the solo player's
// Next from Round 2's results (or Post-test, should the game ever be there) ends it.
export type NextAction = "advance" | "advance-twice" | "end";

export function nextAction(phase: PhaseIdentifier, includeSurvey: boolean, role: SessionRole = "instructor"): NextAction {
  if (!leadsToSurveyOrResults(phase))
    return "advance";
  if (!includeSurvey || role === "solo")
    return "end";
  return phase === "round-2:round-summary"
    ? "advance-twice"
    : "advance";
}
