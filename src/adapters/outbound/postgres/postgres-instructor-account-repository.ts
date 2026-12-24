import type { InstructorAccountRepositoryPort } from "../../../application/ports/outbound/persistence/instructor-account-repository.port.js";
import type { PostgresDatabase, PostgresDatabaseSource } from "./postgres-database.types.js";
import { and, eq, isNull, lte, or, sql } from "drizzle-orm";
import { EmailAlreadyRegisteredError } from "../../../domain/errors/domain-errors.js";
import { InstructorAccount } from "../../../domain/instructor-account/instructor-account.js";
import { INSTRUCTOR_ACCOUNTS_EMAIL_UNIQUE, instructorAccounts } from "./schema.js";

const UNIQUE_VIOLATION = "23505";
const NUL = "\u0000";

type InstructorAccountRow = typeof instructorAccounts.$inferSelect;

/** Instructor Accounts in the `instructor_accounts` table (one row each). */
export class PostgresInstructorAccountRepository implements InstructorAccountRepositoryPort {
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

  public async create(account: InstructorAccount): Promise<void> {
    const props = account.toProps();
    try {
      await this.#db.insert(instructorAccounts).values({
        id: props.accountId,
        email: props.email,
        passwordHash: props.passwordHash,
        failedSignInCount: props.failedSignInCount,
        lockedUntil: props.lockedUntil,
        createdAt: props.createdAt,
        passwordChangedAt: props.passwordChangedAt ?? null,
      });
    }
    catch (error) {
      if (PostgresInstructorAccountRepository.#isDuplicateEmail(error)) {
        throw new EmailAlreadyRegisteredError();
      }
      throw error;
    }
  }

  public async findById(accountId: string): Promise<InstructorAccount | null> {
    if (!PostgresInstructorAccountRepository.#isStorableText(accountId)) {
      return null;
    }
    const rows = await this.#db
      .select()
      .from(instructorAccounts)
      .where(eq(instructorAccounts.id, accountId));
    return PostgresInstructorAccountRepository.#firstToDomain(rows);
  }

  public async findByEmail(email: string): Promise<InstructorAccount | null> {
    if (!PostgresInstructorAccountRepository.#isStorableText(email)) {
      return null;
    }
    const rows = await this.#db
      .select()
      .from(instructorAccounts)
      .where(eq(instructorAccounts.email, email));
    return PostgresInstructorAccountRepository.#firstToDomain(rows);
  }

  public async saveSignInCounters(account: InstructorAccount): Promise<void> {
    await this.#db
      .update(instructorAccounts)
      .set({
        failedSignInCount: account.failedSignInCount,
        lockedUntil: account.lockedUntil,
      })
      .where(eq(instructorAccounts.id, account.accountId));
  }

  public async savePassword(account: InstructorAccount): Promise<void> {
    await this.#db
      .update(instructorAccounts)
      .set({
        passwordHash: account.passwordHash,
        failedSignInCount: account.failedSignInCount,
        lockedUntil: account.lockedUntil,
        passwordChangedAt: account.passwordChangedAt,
      })
      .where(eq(instructorAccounts.id, account.accountId));
  }

  /**
   * One atomic `UPDATE … RETURNING`. The WHERE skips an account locked at
   * `now` (nothing is counted while locked). The right-hand sides read the
   * row's old count: one more, and when that reaches the limit, the 15-minute
   * lock and a restarted count (InstructorAccount.recordFailedSignIn's rule).
   * Under READ COMMITTED a concurrent UPDATE waits for this one, then
   * re-checks the WHERE against the new row, so none is lost or locks twice.
   */
  public async recordFailedSignIn(accountId: string, now: Date): Promise<InstructorAccount | null> {
    if (!PostgresInstructorAccountRepository.#isStorableText(accountId)) {
      return null;
    }
    const nextCount = sql`${instructorAccounts.failedSignInCount} + 1`;
    const reachesLimit = sql`${nextCount} >= ${InstructorAccount.MAX_FAILED_SIGN_INS}`;
    const lockUntil = new Date(now.getTime() + InstructorAccount.LOCK_DURATION_MS);
    const updated = await this.#db
      .update(instructorAccounts)
      .set({
        failedSignInCount: sql`case when ${reachesLimit} then 0 else ${nextCount} end`,
        lockedUntil: sql`case when ${reachesLimit} then ${lockUntil}::timestamptz else null end`,
      })
      .where(and(
        eq(instructorAccounts.id, accountId),
        or(isNull(instructorAccounts.lockedUntil), lte(instructorAccounts.lockedUntil, now)),
      ))
      .returning();
    const account = PostgresInstructorAccountRepository.#firstToDomain(updated);
    // No row back: locked at `now` (nothing counted), or no such account.
    return account ?? this.findById(accountId);
  }

  /**
   * Postgres `text` cannot hold a NUL character (it raises 22021 instead), so
   * no stored id or email contains one: a lookup by such a value is "not
   * found" without asking the database. The domain does not refuse it, since
   * sign-in only trims and lower-cases the email it looks up.
   */
  static #isStorableText(value: string): boolean {
    return !value.includes(NUL);
  }

  /**
   * Drizzle wraps the driver's error (node-postgres and Neon both carry the
   * SQLSTATE `code` and the `constraint` name), so walk the `cause` chain.
   */
  static #isDuplicateEmail(error: unknown): boolean {
    let current: unknown = error;
    while (typeof current === "object" && current !== null) {
      const candidate = current as { code?: unknown; constraint?: unknown; cause?: unknown };
      if (candidate.code === UNIQUE_VIOLATION) {
        return candidate.constraint === INSTRUCTOR_ACCOUNTS_EMAIL_UNIQUE;
      }
      current = candidate.cause;
    }
    return false;
  }

  static #firstToDomain(rows: ReadonlyArray<InstructorAccountRow>): InstructorAccount | null {
    const row = rows[0];
    return row
      ? PostgresInstructorAccountRepository.#toDomain(row)
      : null;
  }

  static #toDomain(row: InstructorAccountRow): InstructorAccount {
    return InstructorAccount.rehydrate({
      accountId: row.id,
      email: row.email,
      passwordHash: row.passwordHash,
      failedSignInCount: row.failedSignInCount,
      lockedUntil: row.lockedUntil,
      createdAt: row.createdAt,
      passwordChangedAt: row.passwordChangedAt,
    });
  }
}
