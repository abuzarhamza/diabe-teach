import type { SignUpCodeSourcePort } from "../../application/ports/outbound/sign-up-code.port.js";
import { randomInt } from "node:crypto";

/** Sign-up codes from Node's cryptographically secure random generator. */
export class CryptoSignUpCodeSource implements SignUpCodeSourcePort {
  /** 10^8: every 8-digit code, 00000000 to 99999999, equally likely. */
  static readonly #RANGE = 100_000_000;

  public nextRandomNumber(): number {
    return randomInt(0, CryptoSignUpCodeSource.#RANGE);
  }
}
