import { DomainError } from "../../domain/errors/domain-errors.js";

/**
 * The bot check refused the request: no token, or one the provider says is
 * wrong, expired or already used. 400; the screen asks the teacher to try again.
 */
export class HumanCheckFailedError extends DomainError {
  public readonly code = "HUMAN_CHECK_FAILED" as const;

  public constructor() {
    super("We couldn't confirm a person sent this request. Complete the check and try again.");
  }
}

/**
 * The bot-check provider could not answer (network error, timeout, its own
 * error). 503; nothing was checked, so the teacher is asked to retry later.
 */
export class HumanCheckUnavailableError extends DomainError {
  public readonly code = "HUMAN_CHECK_UNAVAILABLE" as const;

  public constructor() {
    super("The check that a person sent this request isn't working right now. Try again in a few minutes.");
  }
}
