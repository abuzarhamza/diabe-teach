import type { SignUpCodeCipherPort } from "../../application/ports/outbound/sign-up-code.port.js";
import type { ScrambledSignUpCode } from "../../domain/pending-sign-up/pending-sign-up.types.js";

/**
 * A deployed site with no SIGN_UP_CODE_SECRET: sign-up and verify fail
 * closed with this error (a 500, logged) instead of storing codes no secret
 * protects. Every other route works as usual.
 */
export class UnconfiguredSignUpCodeCipher implements SignUpCodeCipherPort {
  public static readonly MESSAGE
    = "SIGN_UP_CODE_SECRET is not set: generate one with `openssl rand -base64 48` and set it in the site's environment.";

  public scramble(_code: string): ScrambledSignUpCode {
    throw new Error(UnconfiguredSignUpCodeCipher.MESSAGE);
  }

  public matches(_code: string, _hash: string): boolean {
    throw new Error(UnconfiguredSignUpCodeCipher.MESSAGE);
  }

  public reveal(_ciphertext: string): string {
    throw new Error(UnconfiguredSignUpCodeCipher.MESSAGE);
  }
}
