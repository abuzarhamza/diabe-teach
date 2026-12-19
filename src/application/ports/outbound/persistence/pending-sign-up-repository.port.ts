import type { PendingSignUp } from "../../../../domain/pending-sign-up/pending-sign-up.js";

/**
 * Pending Sign-ups, one per (normalised) email, in MongoDB or PostgreSQL.
 * Writes are guarded by the version a Pending Sign-up was loaded at, like
 * Game Sessions, so two requests never silently overwrite each other.
 */
export interface PendingSignUpRepositoryPort {
  /** Looks up by an already-normalised (trimmed, lower-cased) email. */
  findByEmail: (email: string) => Promise<PendingSignUp | null>;
  /**
   * Stores a new Pending Sign-up (version 0) at version 0. Throws
   * PendingSignUpChangedError when one already exists for the email.
   */
  create: (pendingSignUp: PendingSignUp) => Promise<void>;
  /**
   * Replaces the stored Pending Sign-up and moves it to the next version,
   * only while it is still at the version this one was loaded at; otherwise
   * (changed, or gone) throws PendingSignUpChangedError and stores nothing.
   */
  update: (pendingSignUp: PendingSignUp) => Promise<void>;
  /** Removes the Pending Sign-up for the email, if there is one. */
  delete: (email: string) => Promise<void>;
  /**
   * Removes every Pending Sign-up whose `expiresAt` is at or before `now`
   * (the daily cleanup) and returns how many went.
   */
  deleteExpired: (now: Date) => Promise<number>;
}
