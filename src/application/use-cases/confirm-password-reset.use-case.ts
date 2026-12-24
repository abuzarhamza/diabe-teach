import type { InstructorAccount } from "../../domain/instructor-account/instructor-account.js";
import type {
  ConfirmPasswordResetCommand,
  ConfirmPasswordResetDependencies,
  ConfirmPasswordResetResult,
  ConfirmPasswordResetUseCasePort,
} from "../ports/inbound/confirm-password-reset.port.js";
import type { AccountTokenSignerPort } from "../ports/outbound/account-token.port.js";
import type { ClockPort } from "../ports/outbound/clock.port.js";
import type { EmailSenderPort } from "../ports/outbound/email-sender.port.js";
import type { LoggerPort } from "../ports/outbound/logger.port.js";
import type { PasswordHasherPort } from "../ports/outbound/password-hasher.port.js";
import type { PasswordResetServices } from "../ports/outbound/password-reset.port.js";
import type { InstructorAccountRepositoryPort } from "../ports/outbound/persistence/instructor-account-repository.port.js";
import {
  PasswordResetCodeWrongError,
  PasswordResetNotFoundError,
} from "../../domain/errors/domain-errors.js";
import { AccountEmail } from "../../domain/instructor-account/account-email.js";
import { AccountPasswordPolicy } from "../../domain/instructor-account/account-password-policy.js";
import { SignUpCode } from "../../domain/pending-sign-up/sign-up-code.js";
import { EmailDeliveryFailedError } from "../errors/email-errors.js";
import { PasswordResetUnavailableError } from "../errors/password-reset-errors.js";
import { SilentLogger } from "../services/silent-logger.js";

/**
 * Forgot-password step two (ADR-0012): the right code and a new password
 * change the Instructor Account's password, clear any sign-in lock, delete
 * the Password Reset, email a "password changed" notice and sign the
 * teacher in. A wrong code counts one try; the fifth ends the reset.
 */
export class ConfirmPasswordResetUseCase implements ConfirmPasswordResetUseCasePort {
  readonly #accountRepo: InstructorAccountRepositoryPort;
  readonly #passwordReset: PasswordResetServices | undefined;
  readonly #passwordHasher: PasswordHasherPort;
  readonly #accountTokenSigner: AccountTokenSignerPort;
  readonly #emailSender: EmailSenderPort;
  readonly #clock: ClockPort;

  public constructor(deps: ConfirmPasswordResetDependencies) {
    this.#accountRepo = deps.accountRepo;
    this.#passwordReset = deps.passwordReset;
    this.#passwordHasher = deps.passwordHasher;
    this.#accountTokenSigner = deps.accountTokenSigner;
    this.#emailSender = deps.emailSender;
    this.#clock = deps.clock;
  }

  public async execute(
    command: ConfirmPasswordResetCommand,
    logger: LoggerPort = new SilentLogger(),
  ): Promise<ConfirmPasswordResetResult> {
    const services = this.#passwordReset;
    if (!services) {
      throw new PasswordResetUnavailableError();
    }
    const email = AccountEmail.parse(command.email);
    const code = SignUpCode.parse(command.code);
    // Checked before the code, so a password the rules refuse uses no try.
    const newPassword = AccountPasswordPolicy.accept(command.newPassword, "newPassword");

    const passwordReset = await services.repo.findByEmail(email.value);
    if (!passwordReset) {
      throw new PasswordResetNotFoundError();
    }

    const now = this.#clock.now();
    const result = passwordReset.confirm(services.codeHasher.matches(code.value, passwordReset.codeHash), now);
    if (result.outcome === "expired") {
      await services.repo.delete(passwordReset.email);
      throw new PasswordResetNotFoundError();
    }
    // Stored under the version guard before answering, so racing confirms
    // never buy extra guesses (the loser gets a conflict and learns nothing).
    await services.repo.update(passwordReset);
    if (result.outcome === "ended") {
      await services.repo.delete(passwordReset.email);
      throw new PasswordResetNotFoundError();
    }
    if (result.outcome === "wrong-code") {
      throw new PasswordResetCodeWrongError(result.triesLeft);
    }

    const account = await this.#accountRepo.findById(passwordReset.accountId);
    if (!account) {
      await services.repo.delete(passwordReset.email);
      throw new PasswordResetNotFoundError();
    }
    account.changePassword(await this.#passwordHasher.hash(newPassword), now);
    await this.#accountRepo.savePassword(account);
    await services.repo.delete(passwordReset.email);
    logger.info({ accountId: account.accountId }, "password changed");

    await this.#sendNotice(services, account, now, logger);

    const issued = await this.#accountTokenSigner.signAccountToken(
      { accountId: account.accountId, email: account.email },
      now,
    );
    return {
      accountId: account.accountId,
      email: account.email,
      accountToken: issued.token,
      expiresAt: issued.expiresAt,
    };
  }

  /** Best effort: the password is already changed, so a failed notice is only logged. */
  async #sendNotice(
    services: PasswordResetServices,
    account: InstructorAccount,
    changedAt: Date,
    logger: LoggerPort,
  ): Promise<void> {
    try {
      const content = services.emailTemplate.renderPasswordChanged({ changedAt });
      const { messageId } = await this.#emailSender.send({ to: account.email, ...content });
      logger.info({ messageId, accountId: account.accountId }, "password changed notice sent");
    }
    catch (error) {
      logger.warn({
        accountId: account.accountId,
        errorCode: error instanceof EmailDeliveryFailedError
          ? error.code
          : "UNEXPECTED",
      }, "password changed notice not sent");
    }
  }
}
