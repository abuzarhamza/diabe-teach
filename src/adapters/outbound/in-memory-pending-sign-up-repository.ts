import type { PendingSignUpRepositoryPort } from "../../application/ports/outbound/persistence/pending-sign-up-repository.port.js";
import { PendingSignUpChangedError } from "../../domain/errors/domain-errors.js";
import { PendingSignUp } from "../../domain/pending-sign-up/pending-sign-up.js";

/** Keeps copies of each Pending Sign-up, with the same version guard as the stores. */
export class InMemoryPendingSignUpRepository implements PendingSignUpRepositoryPort {
  readonly #byEmail = new Map<string, PendingSignUp>();

  public async findByEmail(email: string): Promise<PendingSignUp | null> {
    const stored = this.#byEmail.get(email);
    return stored
      ? InMemoryPendingSignUpRepository.#copy(stored, stored.version)
      : null;
  }

  public async create(pendingSignUp: PendingSignUp): Promise<void> {
    if (this.#byEmail.has(pendingSignUp.email)) {
      throw new PendingSignUpChangedError();
    }
    this.#byEmail.set(pendingSignUp.email, InMemoryPendingSignUpRepository.#copy(pendingSignUp, 0));
  }

  public async update(pendingSignUp: PendingSignUp): Promise<void> {
    const stored = this.#byEmail.get(pendingSignUp.email);
    if (!stored || stored.version !== pendingSignUp.version) {
      throw new PendingSignUpChangedError();
    }
    this.#byEmail.set(
      pendingSignUp.email,
      InMemoryPendingSignUpRepository.#copy(pendingSignUp, pendingSignUp.version + 1),
    );
  }

  public async delete(email: string): Promise<void> {
    this.#byEmail.delete(email);
  }

  public async deleteExpired(now: Date): Promise<number> {
    let deleted = 0;
    for (const [email, stored] of this.#byEmail) {
      if (stored.isExpired(now)) {
        this.#byEmail.delete(email);
        deleted += 1;
      }
    }
    return deleted;
  }

  static #copy(pendingSignUp: PendingSignUp, version: number): PendingSignUp {
    return PendingSignUp.rehydrate({
      ...pendingSignUp.toProps(),
      version,
    });
  }
}
