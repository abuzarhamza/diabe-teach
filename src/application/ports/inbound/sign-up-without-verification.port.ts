import type { AccountTokenSignerPort } from "../outbound/account-token.port.js";
import type { ClockPort } from "../outbound/clock.port.js";
import type { IdGeneratorPort } from "../outbound/id-generator.port.js";
import type { LoggerPort } from "../outbound/logger.port.js";
import type { PasswordHasherPort } from "../outbound/password-hasher.port.js";
import type { InstructorAccountRepositoryPort } from "../outbound/persistence/instructor-account-repository.port.js";

/**
 * SIGN_UP_EMAIL_VERIFICATION: `off` (the default) creates the account at
 * sign-up; `on` emails a code before the account exists (ADR-0011).
 */
export type SignUpEmailVerification = "on" | "off";

export interface SignUpWithoutVerificationCommand {
  readonly email: unknown;
  readonly password: unknown;
}

/** The new Instructor Account, signed in (the same shape as verify's). */
export interface SignUpWithoutVerificationResult {
  readonly accountId: string;
  readonly email: string;
  readonly accountToken: string;
  readonly expiresAt: Date;
}

export interface SignUpWithoutVerificationDependencies {
  readonly accountRepo: InstructorAccountRepositoryPort;
  readonly passwordHasher: PasswordHasherPort;
  readonly accountTokenSigner: AccountTokenSignerPort;
  readonly idGenerator: IdGeneratorPort;
  readonly clock: ClockPort;
}

export interface SignUpWithoutVerificationUseCasePort {
  execute: (
    command: SignUpWithoutVerificationCommand,
    logger?: LoggerPort,
  ) => Promise<SignUpWithoutVerificationResult>;
}
