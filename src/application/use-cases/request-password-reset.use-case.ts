import type {
  RequestPasswordResetCommand,
  RequestPasswordResetDependencies,
  RequestPasswordResetResult,
  RequestPasswordResetUseCasePort,
} from "../ports/inbound/request-password-reset.port.js";
import type { ClockPort } from "../ports/outbound/clock.port.js";
import type { EmailSenderPort } from "../ports/outbound/email-sender.port.js";
import type { LoggerPort } from "../ports/outbound/logger.port.js";
import type { PasswordResetServices } from "../ports/outbound/password-reset.port.js";
import type { InstructorAccountRepositoryPort } from "../ports/outbound/persistence/instructor-account-repository.port.js";
import type { SignUpCodeSourcePort } from "../ports/outbound/sign-up-code.port.js";
import { AccountEmail } from "../../domain/instructor-account/account-email.js";
import { PasswordReset } from "../../domain/password-reset/password-reset.js";
import { SignUpCode } from "../../domain/pending-sign-up/sign-up-code.js";
import { EmailDeliveryFailedError } from "../errors/email-errors.js";
import { PasswordResetUnavailableError } from "../errors/password-reset-errors.js";
import { SilentLogger } from "../services/silent-logger.js";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Forgot-password step one (ADR-0012): emails a new 8-character code to an
 * email that has an Instructor Account. The answer is the same 202 for any
 * email, with an account or not, and also when the send limit (one a
 * minute, five an hour) quietly skips the email, so it never reveals who
 * has an account.
 */
export class RequestPasswordResetUseCase implements RequestPasswordResetUseCasePort {
  /** How long a code works, in whole days. */
  public static readonly VALID_FOR_DAYS = Math.round(PasswordReset.LIFETIME_MS / MS_PER_DAY);

  static readonly #RESULT: RequestPasswordResetResult = {
    status: "reset-requested",
    resendAfterSec: PasswordReset.RESEND_INTERVAL_SEC,
  };

  readonly #accountRepo: InstructorAccountRepositoryPort;
  readonly #passwordReset: PasswordResetServices | undefined;
  readonly #codeSource: SignUpCodeSourcePort;
  readonly #emailSender: EmailSenderPort;
  readonly #clock: ClockPort;

  public constructor(deps: RequestPasswordResetDependencies) {
    this.#accountRepo = deps.accountRepo;
    this.#passwordReset = deps.passwordReset;
    this.#codeSource = deps.codeSource;
    this.#emailSender = deps.emailSender;
    this.#clock = deps.clock;
  }

  public async execute(
    command: RequestPasswordResetCommand,
    logger: LoggerPort = new SilentLogger(),
  ): Promise<RequestPasswordResetResult> {
    const services = this.#passwordReset;
    if (!services) {
      throw new PasswordResetUnavailableError();
    }
    const email = AccountEmail.parse(command.email);

    const account = await this.#accountRepo.findByEmail(email.value);
    if (!account) {
      logger.info({}, "password reset requested for unknown email");
      return RequestPasswordResetUseCase.#RESULT;
    }

    const now = this.#clock.now();
    const existing = await services.repo.findByEmail(account.email);
    if (existing && !existing.canSend(now).allowed) {
      logger.info({ accountId: account.accountId }, "password reset code not sent: asked too soon");
      return RequestPasswordResetUseCase.#RESULT;
    }

    const code = SignUpCode.generate(size => this.#codeSource.randomIndex(size));
    const codeHash = services.codeHasher.hash(code.value);
    let passwordReset: PasswordReset;
    if (existing) {
      existing.renew(codeHash, now);
      await services.repo.update(existing);
      passwordReset = PasswordReset.rehydrate({
        ...existing.toProps(),
        version: existing.version + 1,
      });
    }
    else {
      passwordReset = PasswordReset.start({
        email: account.email,
        accountId: account.accountId,
        codeHash,
        now,
      });
      await services.repo.create(passwordReset);
    }

    const content = services.emailTemplate.renderCode({
      code: code.value,
      validForDays: RequestPasswordResetUseCase.VALID_FOR_DAYS,
    });
    let messageId: string;
    try {
      ({ messageId } = await this.#emailSender.send({ to: account.email, ...content }));
    }
    catch (error) {
      if (error instanceof EmailDeliveryFailedError) {
        logger.warn({ errorCode: error.code, accountId: account.accountId }, "password reset code not sent");
      }
      throw error;
    }
    passwordReset.recordSent(messageId, now);
    await services.repo.update(passwordReset);
    logger.info({ messageId, accountId: account.accountId }, "password reset code sent");
    return RequestPasswordResetUseCase.#RESULT;
  }
}
