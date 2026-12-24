import type { PhaseClosedReason } from "./domain-errors.types.js";

export abstract class DomainError extends Error {
  public abstract readonly code: string;
  public readonly details?: Readonly<Record<string, unknown>>;

  protected constructor(
    message: string,
    details?: Readonly<Record<string, unknown>>,
  ) {
    super(message);
    this.name = new.target.name;
    this.details = details;
  }
}

export class PackNotFoundError extends DomainError {
  public readonly code = "PACK_NOT_FOUND" as const;

  /** With a `version`, the named Pack Version was never registered; `details` carries both. */
  public constructor(packId: string, version?: string) {
    super(
      version === undefined
        ? `Curriculum Pack '${packId}' was not found.`
        : `Curriculum Pack '${packId}' version '${version}' was not found.`,
      version === undefined
        ? { packId }
        : { packId, version },
    );
  }
}

export class UnauthorizedTokenError extends DomainError {
  public readonly code = "UNAUTHORIZED_TOKEN" as const;

  public constructor(message = "Missing, malformed, or invalid bearer token.") {
    super(message);
  }
}

export class InvalidPhaseTransitionError extends DomainError {
  public readonly code = "INVALID_PHASE_TRANSITION" as const;

  public constructor(fromPhase: string, toPhase: string) {
    super(
      `Cannot transition from '${fromPhase}' to '${toPhase}'.`,
      { fromPhase, toPhase },
    );
  }
}

export class SessionAlreadyCompletedError extends DomainError {
  public readonly code = "SESSION_ALREADY_COMPLETED" as const;

  public constructor(sessionId: string) {
    super(`Session '${sessionId}' is already completed.`, { sessionId });
  }
}

export class ParticipantHasLeftError extends DomainError {
  public readonly code = "PARTICIPANT_HAS_LEFT" as const;

  public constructor(participantId: string) {
    super(
      `Participant '${participantId}' has left the session and can no longer submit.`,
      { participantId },
    );
  }
}

export class PhaseHasNoTimerError extends DomainError {
  public readonly code = "PHASE_HAS_NO_TIMER" as const;

  public constructor(phase: string) {
    super(
      `Phase '${phase}' has no timer to extend.`,
      { phase },
    );
  }
}

export class InvalidPhaseExtensionError extends DomainError {
  public readonly code = "INVALID_REQUEST_BODY" as const;

  public constructor(seconds: unknown) {
    super(
      "Invalid 'seconds': a phase extension must be a whole number of seconds from 1 to 600.",
      { field: "seconds", value: seconds },
    );
  }
}

export class SessionNotFoundError extends DomainError {
  public readonly code = "SESSION_NOT_FOUND" as const;

  public constructor(sessionId: string) {
    super(`Game Session '${sessionId}' was not found.`, { sessionId });
  }
}

export class RoomCodeNotFoundError extends DomainError {
  public readonly code = "ROOM_CODE_NOT_FOUND" as const;

  public constructor(roomCode: string) {
    super(`No active session found with room code '${roomCode}'.`, { roomCode });
  }
}

/** A Solo Practice Game Session belongs to its one player: nobody else joins it. */
export class SoloSessionNotJoinableError extends DomainError {
  public readonly code = "SOLO_SESSION_NOT_JOINABLE" as const;

  public constructor(roomCode: string) {
    super(`The Game Session with room code '${roomCode}' is a Solo Practice game; nobody else can join it.`, { roomCode });
  }
}

export class ForbiddenRoleError extends DomainError {
  public readonly code = "FORBIDDEN_ROLE" as const;

  public constructor(message = "You do not have permission to access this resource.") {
    super(message);
  }
}

export class PhaseClosedForSubmissionsError extends DomainError {
  public readonly code = "PHASE_CLOSED_FOR_SUBMISSIONS" as const;

  // Without `reason`, the current phase does not accept submissions at all.
  // `phaseEndsAt` means the phase's deadline (plus the grace period) passed;
  // `requestedRoundNumber` means the chain was sent to a round that is not
  // the active one; `submission: "perception-survey"` means a survey was sent
  // outside the feedback-survey phase (same code, its own message).
  public constructor(currentPhase: string, reason?: PhaseClosedReason) {
    super(
      PhaseClosedForSubmissionsError.#message(currentPhase, reason),
      PhaseClosedForSubmissionsError.#details(currentPhase, reason),
    );
  }

  static #message(currentPhase: string, reason?: PhaseClosedReason): string {
    if (reason === undefined) {
      return `Chain submissions are not allowed during phase '${currentPhase}'.`;
    }
    if ("submission" in reason) {
      return `The perception survey is not open during phase '${currentPhase}'.`;
    }
    if ("phaseEndsAt" in reason) {
      return `Chain submissions for phase '${currentPhase}' are closed: the phase ended at ${reason.phaseEndsAt.toISOString()} (plus a ${reason.gracePeriodSec}s grace period).`;
    }
    return `Chain submissions for round ${reason.requestedRoundNumber} are closed: the active round is ${reason.activeRoundNumber ?? "none"} (phase '${currentPhase}').`;
  }

  static #details(currentPhase: string, reason?: PhaseClosedReason): Record<string, unknown> {
    if (reason === undefined || "submission" in reason) {
      return { currentPhase };
    }
    if ("phaseEndsAt" in reason) {
      return {
        currentPhase,
        phaseEndsAt: reason.phaseEndsAt.toISOString(),
        gracePeriodSec: reason.gracePeriodSec,
      };
    }
    return {
      currentPhase,
      requestedRoundNumber: reason.requestedRoundNumber,
      activeRoundNumber: reason.activeRoundNumber,
    };
  }
}

export class ChainAlreadySubmittedError extends DomainError {
  public readonly code = "CHAIN_ALREADY_SUBMITTED" as const;

  public constructor(participantId: string, roundNumber: number, existingChainId: string) {
    super(
      `Participant '${participantId}' already submitted this Concept Chain in round ${roundNumber}.`,
      { participantId, roundNumber, existingChainId },
    );
  }
}

export class ChainTopologyInvalidError extends DomainError {
  public readonly code = "CHAIN_TOPOLOGY_INVALID" as const;

  public constructor(reason: string) {
    super(`Invalid chain topology: ${reason}.`, { reason });
  }
}

export class ChainNotFoundError extends DomainError {
  public readonly code = "CHAIN_NOT_FOUND" as const;

  public constructor(chainId: string) {
    super(`Concept Chain '${chainId}' was not found.`, { chainId });
  }
}

export class AdjudicationLockedError extends DomainError {
  public readonly code = "ADJUDICATION_LOCKED_BY_INSTRUCTOR" as const;

  public constructor(chainId: string) {
    super(
      `Chain '${chainId}' has been locked by instructor final ruling.`,
      { chainId },
    );
  }
}

export class CannotVoteOnOwnChainError extends DomainError {
  public readonly code = "CANNOT_VOTE_ON_OWN_CHAIN" as const;

  public constructor(chainId: string) {
    super(`You cannot cast a peer vote on your own Concept Chain '${chainId}'.`, { chainId });
  }
}

export class PackAlreadyExistsError extends DomainError {
  public readonly code = "PACK_ALREADY_EXISTS" as const;

  public constructor(packId: string, version: string) {
    super(
      `Curriculum Pack '${packId}' version '${version}' already exists.`,
      { packId, version },
    );
  }
}

export class PackIsSystemPackError extends DomainError {
  public readonly code = "PACK_IS_SYSTEM_PACK" as const;

  public constructor(packId: string) {
    super(
      `System pack '${packId}' cannot be archived or modified.`,
      { packId },
    );
  }
}

export class PackAlreadyArchivedError extends DomainError {
  public readonly code = "PACK_ALREADY_ARCHIVED" as const;

  public constructor(packId: string) {
    super(
      `Curriculum Pack '${packId}' is already archived.`,
      { packId },
    );
  }
}

export class PackNotArchivedError extends DomainError {
  public readonly code = "PACK_NOT_ARCHIVED" as const;

  public constructor(packId: string) {
    super(
      `Curriculum Pack '${packId}' is not archived.`,
      { packId },
    );
  }
}

/**
 * The Curriculum Pack failed the pack validator on registration. `details`
 * carries the validator's `errors` and `warnings` lists.
 */
export class PackValidationFailedError extends DomainError {
  public readonly code = "PACK_VALIDATION_FAILED" as const;

  public constructor(errors: readonly unknown[], warnings: readonly unknown[]) {
    super(
      `The Curriculum Pack failed validation with ${errors.length} error(s).`,
      { errors, warnings },
    );
  }
}

/**
 * The Curriculum Pack has fewer Keyword Cards than its `rows × cols` board,
 * so a Game Session could not deal a full board. Guards packs stored before
 * the pack validator enforced this.
 */
export class PackCannotFillBoardError extends DomainError {
  public readonly code = "PACK_VALIDATION_FAILED" as const;

  public constructor(packId: string, cardCount: number, rows: number, cols: number) {
    const requiredCardCount = rows * cols;
    super(
      `Curriculum Pack '${packId}' has ${cardCount} Keyword Cards but its ${rows}×${cols} board needs at least ${requiredCardCount}, so a Game Session cannot deal a full board.`,
      {
        packId,
        cardCount,
        rows,
        cols,
        requiredCardCount,
      },
    );
  }
}

export class AssessmentAlreadySubmittedError extends DomainError {
  public readonly code = "ASSESSMENT_ALREADY_SUBMITTED" as const;

  public constructor(participantId: string, stage: string) {
    super(
      `Participant '${participantId}' has already submitted the ${stage} assessment.`,
      { participantId, stage },
    );
  }
}

export class AssessmentIncompleteError extends DomainError {
  public readonly code = "ASSESSMENT_INCOMPLETE" as const;

  public constructor(answeredCount: number, requiredCount: number) {
    super(
      `Assessment is incomplete: ${answeredCount} of ${requiredCount} questions answered.`,
      { answeredCount, requiredCount },
    );
  }
}

export class SurveyAlreadySubmittedError extends DomainError {
  public readonly code = "SURVEY_ALREADY_SUBMITTED" as const;

  public constructor(participantId: string, sessionId: string) {
    super(
      `Participant '${participantId}' has already submitted the perception survey for session '${sessionId}'.`,
      { participantId, sessionId },
    );
  }
}

export class SurveyCommentsTooLongError extends DomainError {
  public readonly code = "SURVEY_COMMENTS_TOO_LONG" as const;

  public constructor(wordCount: number, maxWords: number) {
    super(
      `Survey comments exceed maximum length: ${wordCount} words provided, maximum is ${maxWords}.`,
      { wordCount, maxWords },
    );
  }
}

export class InvalidSurveyResponseError extends DomainError {
  public readonly code = "INVALID_SURVEY_RESPONSE" as const;

  public constructor(field: string, invalidValue: unknown) {
    super(
      `Invalid survey response for '${field}': value '${invalidValue}' is not a valid Likert scale option.`,
      { field, invalidValue },
    );
  }
}

export class InvalidTimerConfigError extends DomainError {
  public readonly code = "INVALID_REQUEST_BODY" as const;

  public constructor(field: string, value: unknown) {
    super(
      `Invalid timer config '${field}': timerConfig must be an object of known phase durations, each a whole number of seconds from 1 to 86400, or null for an instructor-driven phase.`,
      { field, value },
    );
  }
}

export class InvalidBoardSeedError extends DomainError {
  public readonly code = "INVALID_REQUEST_BODY" as const;

  public constructor(field: string, value: unknown) {
    super(
      `Invalid '${field}': a board seed must be a non-empty string.`,
      { field, value },
    );
  }
}

/**
 * A round's board cannot be dealt because the Curriculum Pack has fewer
 * Keyword Cards than the board has cells.
 */
export class NotEnoughKeywordCardsError extends DomainError {
  public readonly code = "PACK_VALIDATION_FAILED" as const;

  public constructor(cardCount: number, rows: number, cols: number) {
    super(
      `Cannot deal a ${rows}×${cols} board: the Curriculum Pack has only ${cardCount} Keyword Cards, and ${rows * cols} are needed.`,
      {
        cardCount,
        rows,
        cols,
        requiredCardCount: rows * cols,
      },
    );
  }
}

/**
 * A Game Session save found the stored session at a different version than
 * the one that was loaded (or no stored session at all), so another write got
 * there first. Nothing was overwritten; the request is safe to retry.
 */
export class ConcurrentUpdateConflictError extends DomainError {
  public readonly code = "CONCURRENT_UPDATE_CONFLICT" as const;

  public constructor(sessionId: string, expectedVersion: number) {
    super(
      `Game Session '${sessionId}' was changed by another request. Reload it and try again.`,
      { sessionId, expectedVersion },
    );
  }
}

/**
 * A request body that could not be read as a JSON object, or that is missing
 * a required field.
 */
export class MalformedRequestBodyError extends DomainError {
  public readonly code = "INVALID_REQUEST_BODY" as const;

  public constructor(message = "The request body must be a JSON object.", details?: Readonly<Record<string, unknown>>) {
    super(message, details);
  }
}

/** An Instructor Account email that is missing or not shaped like an email. */
export class InvalidAccountEmailError extends DomainError {
  public readonly code = "INVALID_REQUEST_BODY" as const;

  public constructor() {
    super("A valid email address is required.", { field: "email" });
  }
}

/** An Instructor Account password that is missing, too short or too long. */
export class InvalidAccountPasswordError extends DomainError {
  public readonly code = "INVALID_REQUEST_BODY" as const;

  public constructor(minLength: number, maxLength: number, field = "password") {
    super(
      `A password of at least ${minLength} characters (and at most ${maxLength}) is required.`,
      { field, minLength, maxLength },
    );
  }
}

/** Sign-up with an email that already belongs to an Instructor Account. */
export class EmailAlreadyRegisteredError extends DomainError {
  public readonly code = "EMAIL_ALREADY_REGISTERED" as const;

  public constructor() {
    super("An Instructor Account with this email already exists.");
  }
}

/** A sign-up code that is missing or not 8 characters of the code alphabet (spaces and dashes aside). */
export class InvalidSignUpCodeError extends DomainError {
  public readonly code = "INVALID_REQUEST_BODY" as const;

  public constructor() {
    super("The code must be the 8 letters and numbers from the email.", { field: "code" });
  }
}

/**
 * No Pending Sign-up for this email: never started, already used, expired or
 * ended. The teacher starts again with sign-up.
 */
export class SignUpNotFoundError extends DomainError {
  public readonly code = "SIGN_UP_NOT_FOUND" as const;

  public constructor() {
    super("No sign-up is waiting for a code for this email. Start again with sign-up.");
  }
}

/** A sign-up code that does not match; `triesLeft` says how many remain. */
export class SignUpCodeWrongError extends DomainError {
  public readonly code = "SIGN_UP_CODE_WRONG" as const;

  public constructor(triesLeft: number) {
    super("That code is not right. Check the email and try again.", { triesLeft });
  }
}

/**
 * The code was emailed less than a minute ago, or five times in the last
 * hour; `retryAfterSec` is how many seconds to wait.
 */
export class ResendTooSoonError extends DomainError {
  public readonly code = "RESEND_TOO_SOON" as const;

  public constructor(retryAfterSec: number) {
    super(`The code was emailed recently. Try again in ${retryAfterSec} seconds.`, { retryAfterSec });
  }
}

/**
 * A Pending Sign-up save found the stored one changed (or created) by another
 * request since it was loaded. Nothing was overwritten; safe to retry.
 */
export class PendingSignUpChangedError extends DomainError {
  public readonly code = "CONCURRENT_UPDATE_CONFLICT" as const;

  public constructor() {
    super("This sign-up was changed by another request. Try again.");
  }
}

/**
 * No Password Reset for this email: never asked for, already used, expired
 * after 5 days, or ended by five wrong codes. Also the answer for an email
 * with no account, so it reveals nothing. The teacher asks for a new code.
 */
export class PasswordResetNotFoundError extends DomainError {
  public readonly code = "RESET_NOT_FOUND" as const;

  public constructor() {
    super("No password reset is waiting for this email, or its code has ended. Ask for a new code.");
  }
}

/** A password reset code that does not match; `triesLeft` says how many remain. */
export class PasswordResetCodeWrongError extends DomainError {
  public readonly code = "RESET_CODE_WRONG" as const;

  public constructor(triesLeft: number) {
    super("That code is not right. Check the email and try again.", { triesLeft });
  }
}

/**
 * A Password Reset save found the stored one changed (or created) by another
 * request since it was loaded. Nothing was overwritten; safe to retry.
 */
export class PasswordResetChangedError extends DomainError {
  public readonly code = "CONCURRENT_UPDATE_CONFLICT" as const;

  public constructor() {
    super("This password reset was changed by another request. Try again.");
  }
}

/**
 * Sign-in with an unknown email or a wrong password. Both get this same
 * error, with no details, so the response never reveals which emails have
 * accounts.
 */
export class InvalidCredentialsError extends DomainError {
  public readonly code = "INVALID_CREDENTIALS" as const;

  public constructor() {
    super("Email or password is incorrect.");
  }
}

/**
 * Sign-in to an Instructor Account that is locked after too many wrong
 * passwords in a row. Refused even with the right password until the lock
 * ends; distinct from INVALID_CREDENTIALS so the teacher knows to wait.
 */
export class AccountTemporarilyLockedError extends DomainError {
  public readonly code = "ACCOUNT_TEMPORARILY_LOCKED" as const;

  public constructor(lockedUntil: Date) {
    super(
      "Too many wrong passwords. Sign-in is temporarily locked; try again later.",
      {
        lockedUntil: lockedUntil.toISOString(),
      },
    );
  }
}

/**
 * A request body larger than the API accepts (`maxBytes`, counted in bytes of
 * the raw body). Refused before the body is parsed.
 */
export class PayloadTooLargeError extends DomainError {
  public readonly code = "PAYLOAD_TOO_LARGE" as const;

  public constructor(maxBytes: number) {
    super(
      `The request body is too large. The limit is ${maxBytes} bytes.`,
      { maxBytes },
    );
  }
}
