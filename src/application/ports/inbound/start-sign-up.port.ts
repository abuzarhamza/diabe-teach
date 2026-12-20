import type { ClockPort } from "../outbound/clock.port.js";
import type { EmailSenderPort } from "../outbound/email-sender.port.js";
import type { LoggerPort } from "../outbound/logger.port.js";
import type { PasswordHasherPort } from "../outbound/password-hasher.port.js";
import type { InstructorAccountRepositoryPort } from "../outbound/persistence/instructor-account-repository.port.js";
import type { PendingSignUpRepositoryPort } from "../outbound/persistence/pending-sign-up-repository.port.js";
import type { SignUpCodeEmailTemplatePort } from "../outbound/sign-up-code-email-template.port.js";
import type { SignUpCodeCipherPort, SignUpCodeSourcePort } from "../outbound/sign-up-code.port.js";

export interface StartSignUpCommand {
  readonly email: unknown;
  readonly password: unknown;
}

export interface StartSignUpResult {
  readonly status: "code-sent";
  /** Seconds until the code may be emailed again. */
  readonly resendAfterSec: number;
}

export interface StartSignUpDependencies {
  readonly accountRepo: InstructorAccountRepositoryPort;
  readonly pendingSignUpRepo: PendingSignUpRepositoryPort;
  readonly passwordHasher: PasswordHasherPort;
  readonly signUpCodeSource: SignUpCodeSourcePort;
  readonly signUpCodeCipher: SignUpCodeCipherPort;
  readonly emailSender: EmailSenderPort;
  /** Writes the sign-up code email's subject, text and HTML. */
  readonly signUpCodeEmailTemplate: SignUpCodeEmailTemplatePort;
  readonly clock: ClockPort;
}

export interface StartSignUpUseCasePort {
  execute: (command: StartSignUpCommand, logger?: LoggerPort) => Promise<StartSignUpResult>;
}
