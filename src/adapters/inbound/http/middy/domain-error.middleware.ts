import type { MiddlewareObj } from "@middy/core";
import type { RequestLogFields } from "../lambda-to-v2-wrapper.types.js";
import { EmailDeliveryFailedError } from "../../../../application/errors/email-errors.js";
import { HumanCheckFailedError, HumanCheckUnavailableError } from "../../../../application/errors/human-check-errors.js";
import { PasswordResetUnavailableError } from "../../../../application/errors/password-reset-errors.js";
import {
  AccountTemporarilyLockedError,
  AdjudicationLockedError,
  AssessmentAlreadySubmittedError,
  AssessmentIncompleteError,
  CannotVoteOnOwnChainError,
  ChainAlreadySubmittedError,
  ChainNotFoundError,
  ChainTopologyInvalidError,
  ConcurrentUpdateConflictError,
  DomainError,
  EmailAlreadyRegisteredError,
  ForbiddenRoleError,
  InvalidAccountEmailError,
  InvalidAccountPasswordError,
  InvalidBoardSeedError,
  InvalidCredentialsError,
  InvalidPhaseExtensionError,
  InvalidPhaseTransitionError,
  InvalidSignUpCodeError,
  InvalidSurveyResponseError,
  InvalidTimerConfigError,
  MalformedRequestBodyError,
  NotEnoughKeywordCardsError,
  PackAlreadyArchivedError,
  PackAlreadyExistsError,
  PackCannotFillBoardError,
  PackIsSystemPackError,
  PackNotArchivedError,
  PackNotFoundError,
  PackValidationFailedError,
  ParticipantHasLeftError,
  PasswordResetChangedError,
  PasswordResetCodeWrongError,
  PasswordResetNotFoundError,
  PayloadTooLargeError,
  PendingSignUpChangedError,
  PhaseClosedForSubmissionsError,
  PhaseHasNoTimerError,
  ResendTooSoonError,
  RoomCodeNotFoundError,
  SessionAlreadyCompletedError,
  SessionNotFoundError,
  SignUpCodeWrongError,
  SignUpNotFoundError,
  SoloSessionNotJoinableError,
  SurveyAlreadySubmittedError,
  SurveyCommentsTooLongError,
  UnauthorizedTokenError,
} from "../../../../domain/errors/domain-errors.js";

/**
 * Tells the wrapper's `request completed` line which DomainError refused the
 * request. Events built without the wrapper (handler tests) carry no
 * `requestOutcome`, so there is nothing to report.
 */
function reportErrorCode(event: Partial<RequestLogFields> | undefined, code: string): void {
  if (event?.requestOutcome) {
    event.requestOutcome.errorCode = code;
  }
}

export function domainErrorMiddleware(): MiddlewareObj<any, any> {
  return {
    onError: async (request) => {
      const { error } = request;

      if (error instanceof DomainError) {
        let statusCode = 500;
        if (
          error instanceof UnauthorizedTokenError
          || error instanceof InvalidCredentialsError
        ) {
          statusCode = 401;
        }
        else if (
          error instanceof InvalidTimerConfigError
          || error instanceof InvalidBoardSeedError
          || error instanceof InvalidPhaseExtensionError
          || error instanceof MalformedRequestBodyError
          || error instanceof InvalidAccountEmailError
          || error instanceof InvalidAccountPasswordError
          || error instanceof InvalidSignUpCodeError
          || error instanceof SignUpCodeWrongError
          || error instanceof PasswordResetCodeWrongError
          || error instanceof HumanCheckFailedError
        ) {
          statusCode = 400;
        }
        else if (
          error instanceof PackNotFoundError
          || error instanceof SessionNotFoundError
          || error instanceof RoomCodeNotFoundError
          || error instanceof SignUpNotFoundError
          || error instanceof PasswordResetNotFoundError
        ) {
          statusCode = 404;
        }
        else if (
          error instanceof InvalidPhaseTransitionError
          || error instanceof PhaseClosedForSubmissionsError
          || error instanceof AdjudicationLockedError
          || error instanceof PackAlreadyArchivedError
          || error instanceof PackNotArchivedError
          || error instanceof PackAlreadyExistsError
          || error instanceof AssessmentAlreadySubmittedError
          || error instanceof SurveyAlreadySubmittedError
          || error instanceof ConcurrentUpdateConflictError
          || error instanceof ChainAlreadySubmittedError
          || error instanceof EmailAlreadyRegisteredError
          || error instanceof SessionAlreadyCompletedError
          || error instanceof PhaseHasNoTimerError
          || error instanceof SoloSessionNotJoinableError
          || error instanceof PendingSignUpChangedError
          || error instanceof PasswordResetChangedError
        ) {
          statusCode = 409;
        }
        else if (
          error instanceof ForbiddenRoleError
          || error instanceof CannotVoteOnOwnChainError
          || error instanceof PackIsSystemPackError
          || error instanceof ParticipantHasLeftError
        ) {
          statusCode = 403;
        }
        else if (error instanceof PayloadTooLargeError) {
          statusCode = 413;
        }
        else if (error instanceof AccountTemporarilyLockedError) {
          statusCode = 423;
        }
        else if (error instanceof ResendTooSoonError) {
          statusCode = 429;
        }
        // The email service refused or timed out, or (EmailNotConfiguredError,
        // a subclass) a deployed site has no email provider: retry later.
        else if (error instanceof EmailDeliveryFailedError) {
          statusCode = 503;
        }
        // The site cannot send email or has no SIGN_UP_CODE_SECRET.
        else if (error instanceof PasswordResetUnavailableError) {
          statusCode = 503;
        }
        // Cloudflare could not answer the bot check: retry later.
        else if (error instanceof HumanCheckUnavailableError) {
          statusCode = 503;
        }
        else if (error instanceof ChainNotFoundError) {
          statusCode = 404;
        }
        else if (
          error instanceof ChainTopologyInvalidError
          || error instanceof PackCannotFillBoardError
          || error instanceof PackValidationFailedError
          || error instanceof AssessmentIncompleteError
          || error instanceof SurveyCommentsTooLongError
          || error instanceof InvalidSurveyResponseError
          || error instanceof NotEnoughKeywordCardsError
        ) {
          statusCode = 422;
        }

        reportErrorCode(request.event, error.code);

        const payload = {
          code: error.code,
          message: error.message,
          ...(error.details
            ? { details: error.details }
            : {}),
        };

        request.response = {
          statusCode,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
          },
          body: JSON.stringify(payload),
        };
      }
    },
  };
}
