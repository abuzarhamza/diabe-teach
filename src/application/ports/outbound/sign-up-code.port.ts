import type { ScrambledSignUpCode } from "../../../domain/pending-sign-up/pending-sign-up.types.js";

/**
 * Where sign-up codes come from: a cryptographically secure random source in
 * production, a fixed one in tests.
 */
export interface SignUpCodeSourcePort {
  /** A whole number from 0 to size - 1; the domain turns 8 of them into a code. */
  randomIndex: (size: number) => number;
}

/**
 * Scrambles sign-up codes with SIGN_UP_CODE_SECRET, which never reaches the
 * database: an HMAC-SHA-256 to check a typed code and an AES-256-GCM
 * ciphertext to email the same code again.
 */
export interface SignUpCodeCipherPort {
  scramble: (code: string) => ScrambledSignUpCode;
  /** True when `code` is the one `hash` was made from; compared in constant time. */
  matches: (code: string, hash: string) => boolean;
  /** The plain code back from a ciphertext made by `scramble`. */
  reveal: (ciphertext: string) => string;
}
