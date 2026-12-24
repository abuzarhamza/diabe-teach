/** Everything stored for a Password Reset. Never holds the plain code or a password. */
export interface PasswordResetProps {
  /** The Instructor Account's email, trimmed and lower-cased; one Password Reset per email. */
  readonly email: string;
  /** The Instructor Account whose password the right code changes. */
  readonly accountId: string;
  /** HMAC-SHA-256 of the latest code (key derived from SIGN_UP_CODE_SECRET). */
  readonly codeHash: string;
  /** Wrong codes entered against the latest code. */
  readonly wrongTries: number;
  /** When a code was emailed, oldest first: the send window. */
  readonly sentAt: readonly Date[];
  readonly lastSentAt: Date | null;
  /** The email service's id for the last message, to trace a missing email. */
  readonly lastMessageId: string | null;
  readonly createdAt: Date;
  /** 5 days after the latest code was made; it stops working then. */
  readonly expiresAt: Date;
  /** The stored version this was loaded at (0 when new); saves are guarded by it. */
  readonly version: number;
}

export interface StartPasswordResetInput {
  readonly email: string;
  readonly accountId: string;
  /** The scrambled code (never the plain code). */
  readonly codeHash: string;
  readonly now: Date;
}

/**
 * What checking a code found. `ended`: five wrong codes (this one or
 * earlier); `expired`: 5 days have passed. Both mean the code can no longer
 * be used.
 */
export type PasswordResetConfirmResult
  = | { readonly outcome: "confirmed" }
    | { readonly outcome: "wrong-code"; readonly triesLeft: number }
    | { readonly outcome: "ended" }
    | { readonly outcome: "expired" };

/** Whether a code may be emailed now; if not, how many seconds to wait. */
export type PasswordResetSendPermission
  = | { readonly allowed: true }
    | { readonly allowed: false; readonly retryAfterSec: number };
