import type { AccountTokenSignerPort } from "../outbound/account-token.port.js";
import type { ClockPort } from "../outbound/clock.port.js";
import type { EmailSenderPort } from "../outbound/email-sender.port.js";
import type { LoggerPort } from "../outbound/logger.port.js";
import type { PasswordHasherPort } from "../outbound/password-hasher.port.js";
import type { PasswordResetServices } from "../outbound/password-reset.port.js";
import type { InstructorAccountRepositoryPort } from "../outbound/persistence/instructor-account-repository.port.js";

export interface ConfirmPasswordResetCommand {
  readonly email: unknown;
  readonly code: unknown;
  readonly newPassword: unknown;
}

/** The Instructor Account, signed in with its new password (the sign-in response). */
export interface ConfirmPasswordResetResult {
  readonly accountId: string;
  readonly email: string;
  readonly accountToken: string;
  readonly expiresAt: Date;
}

export interface ConfirmPasswordResetDependencies {
  readonly accountRepo: InstructorAccountRepositoryPort;
  /** Absent when the site cannot send email or has no SIGN_UP_CODE_SECRET: 503. */
  readonly passwordReset?: PasswordResetServices;
  readonly passwordHasher: PasswordHasherPort;
  readonly accountTokenSigner: AccountTokenSignerPort;
  readonly emailSender: EmailSenderPort;
  readonly clock: ClockPort;
}

export interface ConfirmPasswordResetUseCasePort {
  execute: (command: ConfirmPasswordResetCommand, logger?: LoggerPort) => Promise<ConfirmPasswordResetResult>;
}
