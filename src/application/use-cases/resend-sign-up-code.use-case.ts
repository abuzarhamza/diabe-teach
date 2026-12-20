import type {
  ResendSignUpCodeCommand,
  ResendSignUpCodeDependencies,
  ResendSignUpCodeResult,
  ResendSignUpCodeUseCasePort,
} from "../ports/inbound/resend-sign-up-code.port.js";
import type { ClockPort } from "../ports/outbound/clock.port.js";
import type { LoggerPort } from "../ports/outbound/logger.port.js";
import type { PendingSignUpRepositoryPort } from "../ports/outbound/persistence/pending-sign-up-repository.port.js";
import type { SignUpCodeCipherPort } from "../ports/outbound/sign-up-code.port.js";
import { ResendTooSoonError, SignUpNotFoundError } from "../../domain/errors/domain-errors.js";
import { AccountEmail } from "../../domain/instructor-account/account-email.js";
import { SignUpCodeEmail } from "../services/sign-up-code-email.js";
import { SilentLogger } from "../services/silent-logger.js";

/**
 * "Send the code again" (ADR-0011): emails the same code of a waiting
 * Pending Sign-up (decrypted from its stored ciphertext), at most once a
 * minute and five times an hour. The 30-day expiry does not change.
 */
export class ResendSignUpCodeUseCase implements ResendSignUpCodeUseCasePort {
  readonly #pendingSignUpRepo: PendingSignUpRepositoryPort;
  readonly #codeCipher: SignUpCodeCipherPort;
  readonly #signUpCodeEmail: SignUpCodeEmail;
  readonly #clock: ClockPort;

  public constructor(deps: ResendSignUpCodeDependencies) {
    this.#pendingSignUpRepo = deps.pendingSignUpRepo;
    this.#codeCipher = deps.signUpCodeCipher;
    this.#signUpCodeEmail = new SignUpCodeEmail({
      emailSender: deps.emailSender,
      template: deps.signUpCodeEmailTemplate,
    });
    this.#clock = deps.clock;
  }

  public async execute(
    command: ResendSignUpCodeCommand,
    logger: LoggerPort = new SilentLogger(),
  ): Promise<ResendSignUpCodeResult> {
    const email = AccountEmail.parse(command.email);

    const now = this.#clock.now();
    const pendingSignUp = await this.#pendingSignUpRepo.findByEmail(email.value);
    if (!pendingSignUp) {
      throw new SignUpNotFoundError();
    }
    // Expired (or ended): its code can never be used, so nothing is sent and
    // it goes, as verify does; the teacher starts again with sign-up.
    if (pendingSignUp.isOver(now)) {
      await this.#pendingSignUpRepo.delete(pendingSignUp.email);
      throw new SignUpNotFoundError();
    }

    const permission = pendingSignUp.canSend(now);
    if (!permission.allowed) {
      throw new ResendTooSoonError(permission.retryAfterSec);
    }
    const code = this.#codeCipher.reveal(pendingSignUp.codeCiphertext);
    const sent = await this.#signUpCodeEmail.send(pendingSignUp.email, code, logger);
    pendingSignUp.recordSent(sent.messageId, now);
    await this.#pendingSignUpRepo.update(pendingSignUp);
    logger.info({ messageId: sent.messageId }, "sign-up code sent");

    return {
      status: "code-sent",
      resendAfterSec: pendingSignUp.resendAfterSec(now),
    };
  }
}
