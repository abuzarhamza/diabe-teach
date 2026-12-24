import type { PasswordResetRepositoryPort } from "../../../application/ports/outbound/persistence/password-reset-repository.port.js";
import type { PostgresDatabase, PostgresDatabaseSource } from "./postgres-database.types.js";
import { and, eq, lte } from "drizzle-orm";
import { PasswordResetChangedError } from "../../../domain/errors/domain-errors.js";
import { PasswordReset } from "../../../domain/password-reset/password-reset.js";
import { PASSWORD_RESETS_PKEY, passwordResets } from "./schema.js";

const UNIQUE_VIOLATION = "23505";
const NUL = "\u0000";

type PasswordResetRow = typeof passwordResets.$inferSelect;

/** Password Resets in the `password_resets` table (one row each, keyed by email). */
export class PostgresPasswordResetRepository implements PasswordResetRepositoryPort {
  readonly #source: () => PostgresDatabase;

  public constructor(db: PostgresDatabaseSource) {
    this.#source = typeof db === "function"
      ? db
      : () => db;
  }

  /** The current database, read per call so a reopened pool is picked up. */
  get #db(): PostgresDatabase {
    return this.#source();
  }

  public async findByEmail(email: string): Promise<PasswordReset | null> {
    // Postgres `text` cannot hold NUL, so no stored email has one.
    if (email.includes(NUL)) {
      return null;
    }
    const rows = await this.#db.select().from(passwordResets).where(eq(passwordResets.email, email));
    const row = rows[0];
    return row
      ? PostgresPasswordResetRepository.#toDomain(row)
      : null;
  }

  public async create(passwordReset: PasswordReset): Promise<void> {
    try {
      await this.#db.insert(passwordResets).values(PostgresPasswordResetRepository.#toRow(passwordReset, 0));
    }
    catch (error) {
      if (PostgresPasswordResetRepository.#isDuplicateEmail(error)) {
        throw new PasswordResetChangedError();
      }
      throw error;
    }
  }

  /** One version-guarded `UPDATE … RETURNING`; no row back means it changed or is gone. */
  public async update(passwordReset: PasswordReset): Promise<void> {
    const { email, ...changes } = PostgresPasswordResetRepository.#toRow(passwordReset, passwordReset.version + 1);
    const updated = await this.#db
      .update(passwordResets)
      .set(changes)
      .where(and(eq(passwordResets.email, email), eq(passwordResets.version, passwordReset.version)))
      .returning({ email: passwordResets.email });
    if (updated.length === 0) {
      throw new PasswordResetChangedError();
    }
  }

  public async delete(email: string): Promise<void> {
    if (email.includes(NUL)) {
      return;
    }
    await this.#db.delete(passwordResets).where(eq(passwordResets.email, email));
  }

  /** Uses the `expires_at` index. */
  public async deleteExpired(now: Date): Promise<number> {
    const deleted = await this.#db
      .delete(passwordResets)
      .where(lte(passwordResets.expiresAt, now))
      .returning({ email: passwordResets.email });
    return deleted.length;
  }

  /** Drizzle wraps the driver's error, so walk the `cause` chain for the SQLSTATE. */
  static #isDuplicateEmail(error: unknown): boolean {
    let current: unknown = error;
    while (typeof current === "object" && current !== null) {
      const candidate = current as { code?: unknown; constraint?: unknown; cause?: unknown };
      if (candidate.code === UNIQUE_VIOLATION) {
        return candidate.constraint === PASSWORD_RESETS_PKEY;
      }
      current = candidate.cause;
    }
    return false;
  }

  static #toRow(passwordReset: PasswordReset, version: number): PasswordResetRow {
    const props = passwordReset.toProps();
    return {
      email: props.email,
      accountId: props.accountId,
      codeHash: props.codeHash,
      wrongTries: props.wrongTries,
      sentAt: [...props.sentAt],
      lastSentAt: props.lastSentAt,
      lastMessageId: props.lastMessageId,
      createdAt: props.createdAt,
      expiresAt: props.expiresAt,
      version,
    };
  }

  static #toDomain(row: PasswordResetRow): PasswordReset {
    return PasswordReset.rehydrate({
      email: row.email,
      accountId: row.accountId,
      codeHash: row.codeHash,
      wrongTries: row.wrongTries,
      // timestamptz[] may come back as Date objects or as text, by driver.
      sentAt: row.sentAt.map(value => new Date(value)),
      lastSentAt: row.lastSentAt,
      lastMessageId: row.lastMessageId,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
      version: row.version,
    });
  }
}
