import type { PendingSignUpRepositoryPort } from "../../../application/ports/outbound/persistence/pending-sign-up-repository.port.js";
import type { PostgresDatabase, PostgresDatabaseSource } from "./postgres-database.types.js";
import { and, eq, lte } from "drizzle-orm";
import { PendingSignUpChangedError } from "../../../domain/errors/domain-errors.js";
import { PendingSignUp } from "../../../domain/pending-sign-up/pending-sign-up.js";
import { PENDING_SIGN_UPS_PKEY, pendingSignUps } from "./schema.js";

const UNIQUE_VIOLATION = "23505";
const NUL = "\u0000";

type PendingSignUpRow = typeof pendingSignUps.$inferSelect;

/** Pending Sign-ups in the `pending_sign_ups` table (one row each, keyed by email). */
export class PostgresPendingSignUpRepository implements PendingSignUpRepositoryPort {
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

  public async findByEmail(email: string): Promise<PendingSignUp | null> {
    // Postgres `text` cannot hold NUL, so no stored email has one.
    if (email.includes(NUL)) {
      return null;
    }
    const rows = await this.#db.select().from(pendingSignUps).where(eq(pendingSignUps.email, email));
    const row = rows[0];
    return row
      ? PostgresPendingSignUpRepository.#toDomain(row)
      : null;
  }

  public async create(pendingSignUp: PendingSignUp): Promise<void> {
    try {
      await this.#db.insert(pendingSignUps).values(PostgresPendingSignUpRepository.#toRow(pendingSignUp, 0));
    }
    catch (error) {
      if (PostgresPendingSignUpRepository.#isDuplicateEmail(error)) {
        throw new PendingSignUpChangedError();
      }
      throw error;
    }
  }

  /** One version-guarded `UPDATE … RETURNING`; no row back means it changed or is gone. */
  public async update(pendingSignUp: PendingSignUp): Promise<void> {
    const { email, ...changes } = PostgresPendingSignUpRepository.#toRow(pendingSignUp, pendingSignUp.version + 1);
    const updated = await this.#db
      .update(pendingSignUps)
      .set(changes)
      .where(and(eq(pendingSignUps.email, email), eq(pendingSignUps.version, pendingSignUp.version)))
      .returning({ email: pendingSignUps.email });
    if (updated.length === 0) {
      throw new PendingSignUpChangedError();
    }
  }

  public async delete(email: string): Promise<void> {
    if (email.includes(NUL)) {
      return;
    }
    await this.#db.delete(pendingSignUps).where(eq(pendingSignUps.email, email));
  }

  /** Uses the `expires_at` index. */
  public async deleteExpired(now: Date): Promise<number> {
    const deleted = await this.#db
      .delete(pendingSignUps)
      .where(lte(pendingSignUps.expiresAt, now))
      .returning({ email: pendingSignUps.email });
    return deleted.length;
  }

  /** Drizzle wraps the driver's error, so walk the `cause` chain for the SQLSTATE. */
  static #isDuplicateEmail(error: unknown): boolean {
    let current: unknown = error;
    while (typeof current === "object" && current !== null) {
      const candidate = current as { code?: unknown; constraint?: unknown; cause?: unknown };
      if (candidate.code === UNIQUE_VIOLATION) {
        return candidate.constraint === PENDING_SIGN_UPS_PKEY;
      }
      current = candidate.cause;
    }
    return false;
  }

  static #toRow(pendingSignUp: PendingSignUp, version: number): PendingSignUpRow {
    const props = pendingSignUp.toProps();
    return {
      email: props.email,
      passwordHash: props.passwordHash,
      codeHash: props.codeHash,
      codeCiphertext: props.codeCiphertext,
      wrongTries: props.wrongTries,
      sentAt: [...props.sentAt],
      lastSentAt: props.lastSentAt,
      lastMessageId: props.lastMessageId,
      createdAt: props.createdAt,
      expiresAt: props.expiresAt,
      version,
    };
  }

  static #toDomain(row: PendingSignUpRow): PendingSignUp {
    return PendingSignUp.rehydrate({
      email: row.email,
      passwordHash: row.passwordHash,
      codeHash: row.codeHash,
      codeCiphertext: row.codeCiphertext,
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
