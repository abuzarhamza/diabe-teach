import type { PasswordResetCodeHasherPort } from "../../application/ports/outbound/password-reset.port.js";
import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";

/**
 * Scrambles password reset codes (ADR-0012): an HMAC-SHA-256 keyed with a
 * key derived from SIGN_UP_CODE_SECRET by HKDF-SHA-256 under its own label,
 * so the same code never has the same hash as a sign-up code. Compared in
 * constant time.
 */
export class HmacPasswordResetCodeHasher implements PasswordResetCodeHasherPort {
  static readonly #KEY_INFO = "diabe-teach password reset code hmac-sha-256";

  readonly #key: Buffer;

  public constructor(secret: string) {
    if (!secret || secret.trim().length === 0) {
      throw new Error("HmacPasswordResetCodeHasher requires a non-empty SIGN_UP_CODE_SECRET.");
    }
    this.#key = Buffer.from(
      hkdfSync("sha256", Buffer.from(secret, "utf8"), Buffer.alloc(0), HmacPasswordResetCodeHasher.#KEY_INFO, 32),
    );
  }

  public hash(code: string): string {
    return createHmac("sha256", this.#key).update(code, "utf8").digest("base64url");
  }

  public matches(code: string, hash: string): boolean {
    const expected = Buffer.from(hash, "base64url");
    const actual = Buffer.from(this.hash(code), "base64url");
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }
}
