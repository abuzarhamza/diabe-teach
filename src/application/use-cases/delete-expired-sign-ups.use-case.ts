import type {
  DeleteExpiredSignUpsDependencies,
  DeleteExpiredSignUpsResult,
  DeleteExpiredSignUpsUseCasePort,
} from "../ports/inbound/delete-expired-sign-ups.port.js";
import type { ClockPort } from "../ports/outbound/clock.port.js";
import type { LoggerPort } from "../ports/outbound/logger.port.js";
import type { PasswordResetRepositoryPort } from "../ports/outbound/persistence/password-reset-repository.port.js";
import type { PendingSignUpRepositoryPort } from "../ports/outbound/persistence/pending-sign-up-repository.port.js";
import { SilentLogger } from "../services/silent-logger.js";

/**
 * The daily cleanup (ADR-0011): deletes every Pending Sign-up 30 days old or
 * older, and every Password Reset past its 5 days (ADR-0012), so teacher
 * emails are not kept longer than needed. Logs only how many went, never an
 * email.
 */
export class DeleteExpiredSignUpsUseCase implements DeleteExpiredSignUpsUseCasePort {
  readonly #pendingSignUpRepo: PendingSignUpRepositoryPort;
  readonly #passwordResetRepo: PasswordResetRepositoryPort | undefined;
  readonly #clock: ClockPort;

  public constructor(deps: DeleteExpiredSignUpsDependencies) {
    this.#pendingSignUpRepo = deps.pendingSignUpRepo;
    this.#passwordResetRepo = deps.passwordResetRepo;
    this.#clock = deps.clock;
  }

  public async execute(logger: LoggerPort = new SilentLogger()): Promise<DeleteExpiredSignUpsResult> {
    const now = this.#clock.now();
    const deleted = await this.#pendingSignUpRepo.deleteExpired(now);
    logger.info({ count: deleted }, "expired sign-ups deleted");
    const deletedPasswordResets = this.#passwordResetRepo
      ? await this.#passwordResetRepo.deleteExpired(now)
      : 0;
    if (this.#passwordResetRepo) {
      logger.info({ count: deletedPasswordResets }, "expired password resets deleted");
    }
    return { deleted, deletedPasswordResets };
  }
}
