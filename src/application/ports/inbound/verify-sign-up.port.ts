import type { AccountTokenSignerPort } from "../outbound/account-token.port.js";
import type { ClockPort } from "../outbound/clock.port.js";
import type { IdGeneratorPort } from "../outbound/id-generator.port.js";
import type { LoggerPort } from "../outbound/logger.port.js";
import type { InstructorAccountRepositoryPort } from "../outbound/persistence/instructor-account-repository.port.js";
import type { PendingSignUpRepositoryPort } from "../outbound/persistence/pending-sign-up-repository.port.js";
import type { SignUpCodeCipherPort } from "../outbound/sign-up-code.port.js";

export interface VerifySignUpCommand {
  readonly email: unknown;
  readonly code: unknown;
}

/** The new Instructor Account, signed in. */
export interface VerifySignUpResult {
  readonly accountId: string;
  readonly email: string;
  readonly accountToken: string;
  readonly expiresAt: Date;
}

export interface VerifySignUpDependencies {
  readonly accountRepo: InstructorAccountRepositoryPort;
  readonly pendingSignUpRepo: PendingSignUpRepositoryPort;
  readonly signUpCodeCipher: SignUpCodeCipherPort;
  readonly accountTokenSigner: AccountTokenSignerPort;
  readonly idGenerator: IdGeneratorPort;
  readonly clock: ClockPort;
}

export interface VerifySignUpUseCasePort {
  execute: (command: VerifySignUpCommand, logger?: LoggerPort) => Promise<VerifySignUpResult>;
}
