import type {
  SignUpWithoutVerificationCommand,
  SignUpWithoutVerificationDependencies,
  SignUpWithoutVerificationResult,
  SignUpWithoutVerificationUseCasePort,
} from "../ports/inbound/sign-up-without-verification.port.js";
import type { AccountTokenSignerPort } from "../ports/outbound/account-token.port.js";
import type { ClockPort } from "../ports/outbound/clock.port.js";
import type { IdGeneratorPort } from "../ports/outbound/id-generator.port.js";
import type { LoggerPort } from "../ports/outbound/logger.port.js";
import type { PasswordHasherPort } from "../ports/outbound/password-hasher.port.js";
import type { InstructorAccountRepositoryPort } from "../ports/outbound/persistence/instructor-account-repository.port.js";
import { EmailAlreadyRegisteredError } from "../../domain/errors/domain-errors.js";
import { AccountEmail } from "../../domain/instructor-account/account-email.js";
import { AccountPasswordPolicy } from "../../domain/instructor-account/account-password-policy.js";
import { InstructorAccount } from "../../domain/instructor-account/instructor-account.js";
import { SilentLogger } from "../services/silent-logger.js";

/**
 * Sign-up with SIGN_UP_EMAIL_VERIFICATION=off: creates the Instructor Account
 * at once and signs it in, as before ADR-0011. No email, no Pending Sign-up.
 */
export class SignUpWithoutVerificationUseCase implements SignUpWithoutVerificationUseCasePort {
  readonly #accountRepo: InstructorAccountRepositoryPort;
  readonly #passwordHasher: PasswordHasherPort;
  readonly #accountTokenSigner: AccountTokenSignerPort;
  readonly #idGenerator: IdGeneratorPort;
  readonly #clock: ClockPort;

  public constructor(deps: SignUpWithoutVerificationDependencies) {
    this.#accountRepo = deps.accountRepo;
    this.#passwordHasher = deps.passwordHasher;
    this.#accountTokenSigner = deps.accountTokenSigner;
    this.#idGenerator = deps.idGenerator;
    this.#clock = deps.clock;
  }

  public async execute(
    command: SignUpWithoutVerificationCommand,
    logger: LoggerPort = new SilentLogger(),
  ): Promise<SignUpWithoutVerificationResult> {
    const email = AccountEmail.parse(command.email);
    const password = AccountPasswordPolicy.accept(command.password);

    // Checked before hashing to answer quickly; the repository's unique email
    // still refuses a sign-up that races this one.
    if (await this.#accountRepo.findByEmail(email.value)) {
      throw new EmailAlreadyRegisteredError();
    }

    const now = this.#clock.now();
    const account = InstructorAccount.register({
      accountId: this.#idGenerator.generate(),
      email: email.value,
      passwordHash: await this.#passwordHasher.hash(password),
      createdAt: now,
    });
    await this.#accountRepo.create(account);
    logger.info({ accountId: account.accountId, verification: "off" }, "instructor account created");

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
}
