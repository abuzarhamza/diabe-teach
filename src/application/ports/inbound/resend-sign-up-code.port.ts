import type { ClockPort } from "../outbound/clock.port.js";
import type { EmailSenderPort } from "../outbound/email-sender.port.js";
import type { LoggerPort } from "../outbound/logger.port.js";
import type { PendingSignUpRepositoryPort } from "../outbound/persistence/pending-sign-up-repository.port.js";
import type { SignUpCodeCipherPort } from "../outbound/sign-up-code.port.js";

export interface ResendSignUpCodeCommand {
  readonly email: unknown;
}

export interface ResendSignUpCodeResult {
  readonly status: "code-sent";
  /** Seconds until the code may be emailed again. */
  readonly resendAfterSec: number;
}

export interface ResendSignUpCodeDependencies {
  readonly pendingSignUpRepo: PendingSignUpRepositoryPort;
  readonly signUpCodeCipher: SignUpCodeCipherPort;
  readonly emailSender: EmailSenderPort;
  readonly clock: ClockPort;
}

export interface ResendSignUpCodeUseCasePort {
  execute: (command: ResendSignUpCodeCommand, logger?: LoggerPort) => Promise<ResendSignUpCodeResult>;
}
