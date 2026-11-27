// The phase timer (react-game-setup spec, "Domain: phase timer"). Pure rules of a phase's
// `phaseStartedAt`, `phaseEndsAt` and a clock time `now` (epoch ms): no React, no fetch, no clock of its
// own. The server's deadline and grace window stay the authority for every submission; the browser's
// clock is trusted as it is (correcting clock skew is out of scope).

// The server's SUBMISSION_GRACE_PERIOD_SEC: a submission up to 5 s after phaseEndsAt still counts.
export const SUBMISSION_GRACE_PERIOD_SEC = 5;

// Under this many seconds left the timer takes its "low" look (as in the prototype).
export const LOW_TIME_SEC = 30;

// The two docs/api/openapi.yaml PublicSessionState fields the timer reads.
export interface PhaseTiming {
  phaseStartedAt: string;
  // null when the phase is instructor-driven (teacher-paced).
  phaseEndsAt: string | null;
}

// "normal" and "low" while counting down, "over" once expired, "paced" for a teacher-paced phase.
export type PhaseTimerTone = "normal" | "low" | "over" | "paced";

export interface PhaseTimerBadge {
  text: string;
  tone: PhaseTimerTone;
}

// A teacher-paced phase's badge: it does not depend on the clock.
export const TEACHER_PACED_BADGE: PhaseTimerBadge = { text: "Teacher-paced", tone: "paced" };

export function isInstructorDriven(timing: PhaseTiming): boolean {
  return timing.phaseEndsAt === null;
}

// Round summaries and `completed` report phaseEndsAt == phaseStartedAt: a deadline that means nothing.
export function hasCountdown(timing: PhaseTiming): boolean {
  return timing.phaseEndsAt !== null && Date.parse(timing.phaseEndsAt) !== Date.parse(timing.phaseStartedAt);
}

function msLeft(timing: PhaseTiming, now: number): number | null {
  return hasCountdown(timing)
    ? Date.parse(timing.phaseEndsAt!) - now
    : null;
}

// Whole seconds left, rounded up and never negative; null when the phase has no countdown.
export function secondsLeft(timing: PhaseTiming, now: number): number | null {
  const ms = msLeft(timing, now);
  return ms === null
    ? null
    : Math.max(0, Math.ceil(ms / 1000));
}

// Past the deadline: now > phaseEndsAt.
export function isExpired(timing: PhaseTiming, now: number): boolean {
  const ms = msLeft(timing, now);
  return ms !== null && ms < 0;
}

// Expired, but no more than SUBMISSION_GRACE_PERIOD_SEC past the deadline: a submission still counts.
export function isInGraceWindow(timing: PhaseTiming, now: number): boolean {
  const ms = msLeft(timing, now);
  return ms !== null && ms < 0 && -ms <= SUBMISSION_GRACE_PERIOD_SEC * 1000;
}

// Whether a chain may still be submitted (react-chain-mapping spec, "Submissions open"): the round has time
// left, is in the grace window, or is teacher-paced. The server's 409 PHASE_CLOSED_FOR_SUBMISSIONS stays the
// authority; this only decides when the builder closes.
export function submissionsOpen(timing: PhaseTiming, now: number): boolean {
  return isInstructorDriven(timing) || !isExpired(timing, now) || isInGraceWindow(timing, now);
}

// Under LOW_TIME_SEC left and not yet expired.
export function isLow(timing: PhaseTiming, now: number): boolean {
  const ms = msLeft(timing, now);
  return ms !== null && ms >= 0 && ms < LOW_TIME_SEC * 1000;
}

// `MM:SS`; minutes are not capped at 59 (5400 s is "90:00").
export function formatMinutesSeconds(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

// What the timer badge says, or null when the phase has no countdown and is not teacher-paced.
export function phaseTimerBadge(timing: PhaseTiming, now: number): PhaseTimerBadge | null {
  if (isInstructorDriven(timing))
    return TEACHER_PACED_BADGE;
  if (!hasCountdown(timing))
    return null;
  if (isExpired(timing, now))
    return { text: "Time's up", tone: "over" };
  return {
    text: formatMinutesSeconds(secondsLeft(timing, now)!),
    tone: isLow(timing, now)
      ? "low"
      : "normal",
  };
}
