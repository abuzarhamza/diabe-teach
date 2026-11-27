// What a refused instructor phase action (advance, +1 min, end) means for the game screen
// (react-game-setup spec, "Instructor control bar"). Pure rules: no React, no fetch, no storage.

import type { PhaseTiming } from "./phase-timer.ts";
import type { PhaseScreen } from "./session-phase.ts";
import { hasCountdown } from "./phase-timer.ts";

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
