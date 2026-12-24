import type { ClockPort } from "../outbound/clock.port.js";
import type { LoggerPort } from "../outbound/logger.port.js";
import type { PasswordResetRepositoryPort } from "../outbound/persistence/password-reset-repository.port.js";
import type { PendingSignUpRepositoryPort } from "../outbound/persistence/pending-sign-up-repository.port.js";

export interface DeleteExpiredSignUpsResult {
  /** How many expired Pending Sign-ups were deleted. */
  readonly deleted: number;
  /** How many expired Password Resets were deleted (0 when there is no store for them). */
  readonly deletedPasswordResets: number;
}

export interface DeleteExpiredSignUpsDependencies {
  readonly pendingSignUpRepo: PendingSignUpRepositoryPort;
  /** Expired Password Resets (5 days) go in the same daily run (ADR-0012). */
  readonly passwordResetRepo?: PasswordResetRepositoryPort;
  readonly clock: ClockPort;
}

export interface DeleteExpiredSignUpsUseCasePort {
  execute: (logger?: LoggerPort) => Promise<DeleteExpiredSignUpsResult>;
}
