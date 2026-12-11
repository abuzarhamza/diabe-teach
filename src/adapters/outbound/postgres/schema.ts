import { integer, pgTable, text, timestamp, unique } from "drizzle-orm/pg-core";

/**
 * The Postgres column schema (no JSONB), defined once for Drizzle. Migrations
 * under `drizzle/migrations/` are generated from this file with
 * `npm run db:generate` and committed; never edit an applied migration.
 *
 * Every id is `text`, never `uuid`: ids are not guaranteed to be UUIDs at the
 * boundary, and a malformed one must read as "not found", not fail. See the
 * research note §2 for the planned shape of the tables still to come.
 */
const timestampTz = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

/** The unique constraint a duplicate email violates (Postgres error 23505). */
export const INSTRUCTOR_ACCOUNTS_EMAIL_UNIQUE = "instructor_accounts_email_unique";

/** One row per Instructor Account; the email is stored already normalised. */
export const instructorAccounts = pgTable("instructor_accounts", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  passwordHash: text("password_hash").notNull(),
  failedSignInCount: integer("failed_sign_in_count").notNull().default(0),
  lockedUntil: timestampTz("locked_until"),
  createdAt: timestampTz("created_at").notNull(),
}, table => [
  unique(INSTRUCTOR_ACCOUNTS_EMAIL_UNIQUE).on(table.email),
]);
