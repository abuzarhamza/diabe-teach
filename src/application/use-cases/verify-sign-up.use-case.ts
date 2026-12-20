import type { PendingSignUp } from "../../domain/pending-sign-up/pending-sign-up.js";
import type {
  VerifySignUpCommand,
  VerifySignUpDependencies,
  VerifySignUpResult,
  VerifySignUpUseCasePort,
} from "../ports/inbound/verify-sign-up.port.js";
import type { AccountTokenSignerPort } from "../ports/outbound/account-token.port.js";
import type { ClockPort } from "../ports/outbound/clock.port.js";
import type { IdGeneratorPort } from "../ports/outbound/id-generator.port.js";
import type { LoggerPort } from "../ports/outbound/logger.port.js";
import type { InstructorAccountRepositoryPort } from "../ports/outbound/persistence/instructor-account-repository.port.js";
import type { PendingSignUpRepositoryPort } from "../ports/outbound/persistence/pending-sign-up-repository.port.js";
import type { SignUpCodeCipherPort } from "../ports/outbound/sign-up-code.port.js";
import {
  EmailAlreadyRegisteredError,
  SignUpCodeWrongError,
  SignUpNotFoundError,
} from "../../domain/errors/domain-errors.js";
import { AccountEmail } from "../../domain/instructor-account/account-email.js";
import { InstructorAccount } from "../../domain/instructor-account/instructor-account.js";
import { SignUpCode } from "../../domain/pending-sign-up/sign-up-code.js";
import { SilentLogger } from "../services/silent-logger.js";

/**
 * Sign-up's second step (ADR-0011): the right code turns the Pending Sign-up
 * into the Instructor Account and signs it in; a wrong code counts one try.
 */
export class VerifySignUpUseCase implements VerifySignUpUseCasePort {
  readonly #accountRepo: InstructorAccountRepositoryPort;
  readonly #pendingSignUpRepo: PendingSignUpRepositoryPort;
  readonly #codeCipher: SignUpCodeCipherPort;
  readonly #accountTokenSigner: AccountTokenSignerPort;
  readonly #idGenerator: IdGeneratorPort;
  readonly #clock: ClockPort;

  public constructor(deps: VerifySignUpDependencies) {
    this.#accountRepo = deps.accountRepo;
    this.#pendingSignUpRepo = deps.pendingSignUpRepo;
    this.#codeCipher = deps.signUpCodeCipher;
    this.#accountTokenSigner = deps.accountTokenSigner;
    this.#idGenerator = deps.idGenerator;
    this.#clock = deps.clock;
  }

  public async execute(
    command: VerifySignUpCommand,
    logger: LoggerPort = new SilentLogger(),
  ): Promise<VerifySignUpResult> {
    const email = AccountEmail.parse(command.email);
    const code = SignUpCode.parse(command.code);

    const pendingSignUp = await this.#pendingSignUpRepo.findByEmail(email.value);
    if (!pendingSignUp) {
      throw new SignUpNotFoundError();
    }

    const now = this.#clock.now();
    const result = pendingSignUp.verify(this.#codeCipher.matches(code.value, pendingSignUp.codeHash), now);
    if (result.outcome === "expired") {
      await this.#pendingSignUpRepo.delete(pendingSignUp.email);
      throw new SignUpNotFoundError();
    }
    // Every answer that tells whether the code was right is stored under the
    // version guard first: of two verifies racing, the one that loses gets a
    // conflict, counts nothing and learns nothing, so racing requests never
    // buy extra guesses.
    await this.#pendingSignUpRepo.update(pendingSignUp);
    if (result.outcome === "ended") {
      await this.#pendingSignUpRepo.delete(pendingSignUp.email);
      throw new SignUpNotFoundError();
    }
    if (result.outcome === "wrong-code") {
      throw new SignUpCodeWrongError(result.triesLeft);
    }

    const account = await this.#createAccount(pendingSignUp, now);
    await this.#pendingSignUpRepo.delete(pendingSignUp.email);
    logger.info({ accountId: account.accountId }, "sign-up verified");
    logger.info({ accountId: account.accountId, verification: "email-code" }, "instructor account created");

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

  /**
   * Creates the account with the password chosen at sign-up. If the email
   * got an account in the meantime (a race), the Pending Sign-up has no use
   * left: it is deleted and the answer is 409.
   */
  async #createAccount(pendingSignUp: PendingSignUp, now: Date): Promise<InstructorAccount> {
    const account = InstructorAccount.register({
      accountId: this.#idGenerator.generate(),
      email: pendingSignUp.email,
      passwordHash: pendingSignUp.passwordHash,
      createdAt: now,
    });
    try {
      await this.#accountRepo.create(account);
      return account;
    }
    catch (error) {
      if (error instanceof EmailAlreadyRegisteredError) {
        await this.#pendingSignUpRepo.delete(pendingSignUp.email);
      }
      throw error;
    }
  }
}
