import type { ClockPort } from "../outbound/clock.port.js";
import type { EmailSenderPort } from "../outbound/email-sender.port.js";
import type { LoggerPort } from "../outbound/logger.port.js";
import type { PasswordResetServices } from "../outbound/password-reset.port.js";
import type { InstructorAccountRepositoryPort } from "../outbound/persistence/instructor-account-repository.port.js";
import type { SignUpCodeSourcePort } from "../outbound/sign-up-code.port.js";

export interface RequestPasswordResetCommand {
  readonly email: unknown;
}

/** Always the same, whether or not the email has an account. */
export interface RequestPasswordResetResult {
  readonly status: "reset-requested";
  /** Seconds before asking again can send another code (always 60). */
  readonly resendAfterSec: number;
}

export interface RequestPasswordResetDependencies {
  readonly accountRepo: InstructorAccountRepositoryPort;
  /** Absent when the site cannot send email or has no SIGN_UP_CODE_SECRET: 503. */
  readonly passwordReset?: PasswordResetServices;
  /** Where the 8-character code comes from (the sign-up code source). */
  readonly codeSource: SignUpCodeSourcePort;
  readonly emailSender: EmailSenderPort;
  readonly clock: ClockPort;
}

export interface RequestPasswordResetUseCasePort {
  execute: (command: RequestPasswordResetCommand, logger?: LoggerPort) => Promise<RequestPasswordResetResult>;
}
