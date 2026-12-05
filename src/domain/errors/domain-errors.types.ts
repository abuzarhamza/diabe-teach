/**
 * Why a submission was turned away: a Chain-Mapping phase's deadline or
 * round, or a perception survey sent outside the feedback-survey phase.
 */
export type PhaseClosedReason
  = | {
    /** The phase's deadline (plus the grace period) has passed. */
    readonly phaseEndsAt: Date;
    readonly gracePeriodSec: number;
  }
  | {
    /** The chain was sent to a round that is not the active one. */
    readonly requestedRoundNumber: number;
    readonly activeRoundNumber: 1 | 2 | null;
  }
  | {
    /** A perception survey was sent outside the feedback-survey phase. */
    readonly submission: "perception-survey";
  };
