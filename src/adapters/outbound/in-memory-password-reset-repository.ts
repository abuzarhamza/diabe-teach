import type { PasswordResetRepositoryPort } from "../../application/ports/outbound/persistence/password-reset-repository.port.js";
import { PasswordResetChangedError } from "../../domain/errors/domain-errors.js";
import { PasswordReset } from "../../domain/password-reset/password-reset.js";

/** Keeps copies of each Password Reset, with the same version guard as the stores. */
export class InMemoryPasswordResetRepository implements PasswordResetRepositoryPort {
  readonly #byEmail = new Map<string, PasswordReset>();

  public async findByEmail(email: string): Promise<PasswordReset | null> {
    const stored = this.#byEmail.get(email);
    return stored
      ? InMemoryPasswordResetRepository.#copy(stored, stored.version)
      : null;
  }

  public async create(passwordReset: PasswordReset): Promise<void> {
    if (this.#byEmail.has(passwordReset.email)) {
      throw new PasswordResetChangedError();
    }
    this.#byEmail.set(passwordReset.email, InMemoryPasswordResetRepository.#copy(passwordReset, 0));
  }

  public async update(passwordReset: PasswordReset): Promise<void> {
    const stored = this.#byEmail.get(passwordReset.email);
    if (!stored || stored.version !== passwordReset.version) {
      throw new PasswordResetChangedError();
    }
    this.#byEmail.set(
      passwordReset.email,
      InMemoryPasswordResetRepository.#copy(passwordReset, passwordReset.version + 1),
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

  static #copy(passwordReset: PasswordReset, version: number): PasswordReset {
    return PasswordReset.rehydrate({
      ...passwordReset.toProps(),
      version,
    });
  }
}
