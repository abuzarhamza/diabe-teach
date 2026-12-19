import type {
  StartSignUpCommand,
  StartSignUpDependencies,
  StartSignUpResult,
  StartSignUpUseCasePort,
} from "../ports/inbound/start-sign-up.port.js";
import type { ClockPort } from "../ports/outbound/clock.port.js";
import type { EmailSenderPort } from "../ports/outbound/email-sender.port.js";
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
 * 8-digit code. No Instructor Account and no Account Token yet.
 */
export class StartSignUpUseCase implements StartSignUpUseCasePort {
  readonly #accountRepo: InstructorAccountRepositoryPort;
  readonly #pendingSignUpRepo: PendingSignUpRepositoryPort;
  readonly #passwordHasher: PasswordHasherPort;
  readonly #codeSource: SignUpCodeSourcePort;
  readonly #codeCipher: SignUpCodeCipherPort;
  readonly #emailSender: EmailSenderPort;
  readonly #clock: ClockPort;

  public constructor(deps: StartSignUpDependencies) {
    this.#accountRepo = deps.accountRepo;
    this.#pendingSignUpRepo = deps.pendingSignUpRepo;
    this.#passwordHasher = deps.passwordHasher;
    this.#codeSource = deps.signUpCodeSource;
    this.#codeCipher = deps.signUpCodeCipher;
    this.#emailSender = deps.emailSender;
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

    const code = SignUpCode.fromRandomNumber(this.#codeSource.nextRandomNumber());
    const now = this.#clock.now();
    const pendingSignUp = PendingSignUp.start({
      email: email.value,
      passwordHash: await this.#passwordHasher.hash(password),
      code: this.#codeCipher.scramble(code.value),
      now,
    });
    // Until signing up again keeps the first code (sign-up-email-code ticket
    // 02), a new sign-up replaces any earlier one for the same email.
    await this.#pendingSignUpRepo.delete(pendingSignUp.email);
    await this.#pendingSignUpRepo.create(pendingSignUp);

    const sent = await this.#emailSender.send(SignUpCodeEmail.compose(pendingSignUp.email, code.value));
    pendingSignUp.recordSent(sent.messageId, now);
    await this.#pendingSignUpRepo.update(pendingSignUp);
    logger.info({ messageId: sent.messageId }, "sign-up code sent");

    return {
      status: "code-sent",
      resendAfterSec: pendingSignUp.resendAfterSec(now),
    };
  }
}
