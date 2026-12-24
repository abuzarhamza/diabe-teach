import type { PasswordReset } from "../../../../domain/password-reset/password-reset.js";

/**
 * Password Resets, one per (normalised) email, in MongoDB or PostgreSQL.
 * Writes are guarded by the version a Password Reset was loaded at, like
 * Pending Sign-ups, so two requests never silently overwrite each other.
 */
export interface PasswordResetRepositoryPort {
  /** Looks up by an already-normalised (trimmed, lower-cased) email. */
  findByEmail: (email: string) => Promise<PasswordReset | null>;
  /**
   * Stores a new Password Reset at version 0. Throws
   * PasswordResetChangedError when one already exists for the email.
   */
  create: (passwordReset: PasswordReset) => Promise<void>;
  /**
   * Replaces the stored Password Reset and moves it to the next version,
   * only while it is still at the version this one was loaded at; otherwise
   * (changed, or gone) throws PasswordResetChangedError and stores nothing.
   */
  update: (passwordReset: PasswordReset) => Promise<void>;
  /** Removes the Password Reset for the email, if there is one. */
  delete: (email: string) => Promise<void>;
  /** Removes every Password Reset whose `expiresAt` is at or before `now`; returns how many went. */
  deleteExpired: (now: Date) => Promise<number>;
}
