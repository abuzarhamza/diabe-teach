import type { PhaseTimerBadge, PhaseTiming } from "../../domain/phase-timer.ts";
import { hasCountdown, isInstructorDriven, phaseTimerBadge, TEACHER_PACED_BADGE } from "../../domain/phase-timer.ts";
import { useClockNow } from "./use-clock-now.ts";

function Badge({ badge }: { badge: PhaseTimerBadge }) {
  return <span className={`clock ${badge.tone}`} role="timer" aria-label="Phase timer">{badge.text}</span>;
}

// The ticking badge: it subscribes to the page clock only while it is mounted.
function CountdownBadge({ timing }: { timing: PhaseTiming }) {
  const badge = phaseTimerBadge(timing, useClockNow());
  return badge && <Badge badge={badge} />;
}

// The phase timer every seat sees: MM:SS counting down (low under 30 s, "Time's up" once past the
// deadline), "Teacher-paced" for a null deadline, and nothing when the phase has no countdown (round
// summaries and `completed`). Only a countdown subscribes to the clock.
export function PhaseTimer({ timing }: { timing: PhaseTiming }) {
  if (isInstructorDriven(timing))
    return <Badge badge={TEACHER_PACED_BADGE} />;
  if (!hasCountdown(timing))
    return null;
  return <CountdownBadge timing={timing} />;
}
