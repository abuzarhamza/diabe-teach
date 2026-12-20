import type { SignUpCodeCipherPort } from "../../application/ports/outbound/sign-up-code.port.js";
import type { ScrambledSignUpCode } from "../../domain/pending-sign-up/pending-sign-up.types.js";
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

/**
 * Scrambles sign-up codes with SIGN_UP_CODE_SECRET (ADR-0011): an
 * HMAC-SHA-256 of the code keyed with the secret, and an AES-256-GCM
 * ciphertext under a key derived from the secret with HKDF-SHA-256. The
 * ciphertext is `v1.<iv>.<tag>.<data>` in base64url.
 */
export class HmacAesSignUpCodeCipher implements SignUpCodeCipherPort {
  static readonly #VERSION = "v1";
  static readonly #IV_BYTES = 12;
  static readonly #KEY_INFO = "diabe-teach sign-up code aes-256-gcm";

  readonly #hmacKey: Buffer;
  readonly #aesKey: Buffer;

  public constructor(secret: string) {
    if (!secret || secret.trim().length === 0) {
      throw new Error("HmacAesSignUpCodeCipher requires a non-empty SIGN_UP_CODE_SECRET.");
    }
    this.#hmacKey = Buffer.from(secret, "utf8");
    this.#aesKey = Buffer.from(
      hkdfSync("sha256", this.#hmacKey, Buffer.alloc(0), HmacAesSignUpCodeCipher.#KEY_INFO, 32),
    );
  }

  public scramble(code: string): ScrambledSignUpCode {
    const iv = randomBytes(HmacAesSignUpCodeCipher.#IV_BYTES);
    const cipher = createCipheriv("aes-256-gcm", this.#aesKey, iv);
    const data = Buffer.concat([
      cipher.update(code, "utf8"),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();
    return {
      hash: this.#hash(code),
      ciphertext: [
        HmacAesSignUpCodeCipher.#VERSION,
        iv.toString("base64url"),
        tag.toString("base64url"),
        data.toString("base64url"),
      ].join("."),
    };
  }

  public matches(code: string, hash: string): boolean {
    const expected = Buffer.from(hash, "base64url");
    const actual = Buffer.from(this.#hash(code), "base64url");
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }

  public reveal(ciphertext: string): string {
    const [version, iv, tag, data] = ciphertext.split(".");
    if (version !== HmacAesSignUpCodeCipher.#VERSION || !iv || !tag || data === undefined) {
      throw new Error("Not a sign-up code ciphertext.");
    }
    const decipher = createDecipheriv("aes-256-gcm", this.#aesKey, Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(data, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  }

  #hash(code: string): string {
    return createHmac("sha256", this.#hmacKey).update(code, "utf8").digest("base64url");
  }
}
