import type { ClockPort } from "../outbound/clock.port.js";
import type { LoggerPort } from "../outbound/logger.port.js";
import type { PendingSignUpRepositoryPort } from "../outbound/persistence/pending-sign-up-repository.port.js";

export interface DeleteExpiredSignUpsResult {
  /** How many expired Pending Sign-ups were deleted. */
  readonly deleted: number;
}

export interface DeleteExpiredSignUpsDependencies {
  readonly pendingSignUpRepo: PendingSignUpRepositoryPort;
  readonly clock: ClockPort;
}

export interface DeleteExpiredSignUpsUseCasePort {
  execute: (logger?: LoggerPort) => Promise<DeleteExpiredSignUpsResult>;
}
