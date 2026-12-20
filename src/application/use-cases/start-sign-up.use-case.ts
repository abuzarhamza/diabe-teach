import type {
  StartSignUpCommand,
  StartSignUpDependencies,
  StartSignUpResult,
  StartSignUpUseCasePort,
} from "../ports/inbound/start-sign-up.port.js";
import type { ClockPort } from "../ports/outbound/clock.port.js";
import type { LoggerPort } from "../ports/outbound/logger.port.js";
import type { PasswordHasherPort } from "../ports/outbound/password-hasher.port.js";
import type { InstructorAccountRepositoryPort } from "../ports/outbound/persistence/instructor-account-repository.port.js";
import type { PendingSignUpRepositoryPort } from "../ports/outbound/persistence/pending-sign-up-repository.port.js";
import type { SignUpCodeCipherPort, SignUpCodeSourcePort } from "../ports/outbound/sign-up-code.port.js";
import { EmailAlreadyRegisteredError } from "../../domain/errors/domain-errors.js";
import { AccountEmail } from "../../domain/instructor-account/account-email.js";
import { AccountPasswordPolicy } from "../../domain/instructor-account/account-password-policy.js";
import { PendingSignUp } from "../../domain/pending-sign-up/pending-sign-up.js";
import { SignUpCode } from "../../domain/pending-sign-up/sign-up-code.js";
import { SignUpCodeEmail } from "../services/sign-up-code-email.js";
import { SilentLogger } from "../services/silent-logger.js";

/**
 * Sign-up's first step (ADR-0011): stores a Pending Sign-up and emails its
 * 8-character code. No Instructor Account and no Account Token yet.
 */
export class StartSignUpUseCase implements StartSignUpUseCasePort {
  readonly #accountRepo: InstructorAccountRepositoryPort;
  readonly #pendingSignUpRepo: PendingSignUpRepositoryPort;
  readonly #passwordHasher: PasswordHasherPort;
  readonly #codeSource: SignUpCodeSourcePort;
  readonly #codeCipher: SignUpCodeCipherPort;
  readonly #signUpCodeEmail: SignUpCodeEmail;
  readonly #clock: ClockPort;

  public constructor(deps: StartSignUpDependencies) {
    this.#accountRepo = deps.accountRepo;
    this.#pendingSignUpRepo = deps.pendingSignUpRepo;
    this.#passwordHasher = deps.passwordHasher;
    this.#codeSource = deps.signUpCodeSource;
    this.#codeCipher = deps.signUpCodeCipher;
    this.#signUpCodeEmail = new SignUpCodeEmail({
      emailSender: deps.emailSender,
      template: deps.signUpCodeEmailTemplate,
    });
    this.#clock = deps.clock;
  }

  public async execute(
    command: StartSignUpCommand,
    logger: LoggerPort = new SilentLogger(),
  ): Promise<StartSignUpResult> {
    const email = AccountEmail.parse(command.email);
    const password = AccountPasswordPolicy.accept(command.password);

    // Checked before hashing to answer quickly, and before anything is
    // emailed: an email with an account gets 409 and no email.
    if (await this.#accountRepo.findByEmail(email.value)) {
      throw new EmailAlreadyRegisteredError();
    }

    const now = this.#clock.now();
    const passwordHash = await this.#passwordHasher.hash(password);
    const { pendingSignUp, code } = await this.#startOrRestart(email.value, passwordHash, now);

    // The re-send limit (one a minute, five an hour) applies here too: when
    // an earlier email is too recent, answer 202 without sending again.
    const permission = pendingSignUp.canSend(now);
    if (!permission.allowed) {
      return {
        status: "code-sent",
        resendAfterSec: permission.retryAfterSec,
      };
    }
    const sent = await this.#signUpCodeEmail.send(pendingSignUp.email, code, logger);
    pendingSignUp.recordSent(sent.messageId, now);
    await this.#pendingSignUpRepo.update(pendingSignUp);
    logger.info({ messageId: sent.messageId }, "sign-up code sent");

    return {
      status: "code-sent",
      resendAfterSec: pendingSignUp.resendAfterSec(now),
    };
  }

  /**
   * Signing up again while a Pending Sign-up still works keeps its code and
   * expiry and takes the new password (stored before anything is emailed);
   * otherwise (none, or expired, or ended by wrong codes) a new one starts
   * with a new code. Returns the Pending Sign-up at its stored version and
   * the plain code to email.
   */
  async #startOrRestart(
    email: string,
    passwordHash: string,
    now: Date,
  ): Promise<{ pendingSignUp: PendingSignUp; code: string }> {
    const existing = await this.#pendingSignUpRepo.findByEmail(email);
    if (existing && !existing.isOver(now)) {
      existing.restart(passwordHash, now);
      await this.#pendingSignUpRepo.update(existing);
      return {
        // `update` moved the stored copy to the next version.
        pendingSignUp: PendingSignUp.rehydrate({
          ...existing.toProps(),
          version: existing.version + 1,
        }),
        code: this.#codeCipher.reveal(existing.codeCiphertext),
      };
    }
    if (existing) {
      await this.#pendingSignUpRepo.delete(existing.email);
    }
    const code = SignUpCode.generate(size => this.#codeSource.randomIndex(size));
    const pendingSignUp = PendingSignUp.start({
      email,
      passwordHash,
      code: this.#codeCipher.scramble(code.value),
      now,
    });
    await this.#pendingSignUpRepo.create(pendingSignUp);
    return { pendingSignUp, code: code.value };
  }
}
