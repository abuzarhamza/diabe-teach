/** The code as stored: never the plain code. */
export interface ScrambledSignUpCode {
  /** HMAC-SHA-256 of the code with SIGN_UP_CODE_SECRET, compared in constant time. */
  readonly hash: string;
  /** The code encrypted (AES-256-GCM, key from SIGN_UP_CODE_SECRET), so it can be re-sent. */
  readonly ciphertext: string;
}

/** Everything stored for a Pending Sign-up. Never holds the plain password or code. */
export interface PendingSignUpProps {
  /** Trimmed and lower-cased; one Pending Sign-up per email. */
  readonly email: string;
  /** An argon2id hash of the password chosen at sign-up. */
  readonly passwordHash: string;
  readonly codeHash: string;
  readonly codeCiphertext: string;
  /** Wrong codes entered so far. */
  readonly wrongTries: number;
  /** When the code was emailed, oldest first: the re-send window. */
  readonly sentAt: readonly Date[];
  readonly lastSentAt: Date | null;
  /** The email service's id for the last message, to trace a missing email. */
  readonly lastMessageId: string | null;
  readonly createdAt: Date;
  /** createdAt + 30 days; the code stops working then. */
  readonly expiresAt: Date;
  /** The stored version this was loaded at (0 when new); saves are guarded by it. */
  readonly version: number;
}

export interface StartPendingSignUpInput {
  readonly email: string;
  readonly passwordHash: string;
  readonly code: ScrambledSignUpCode;
  readonly now: Date;
}

/**
 * What checking a code found. `ended`: five wrong codes (this one or
 * earlier); `expired`: 30 days have passed. Both mean it can no longer be
 * verified.
 */
export type PendingSignUpVerifyResult
  = | { readonly outcome: "verified" }
    | { readonly outcome: "wrong-code"; readonly triesLeft: number }
    | { readonly outcome: "ended" }
    | { readonly outcome: "expired" };

/** Whether the code may be emailed now; if not, how many seconds to wait. */
export type PendingSignUpSendPermission
  = | { readonly allowed: true }
    | { readonly allowed: false; readonly retryAfterSec: number };
