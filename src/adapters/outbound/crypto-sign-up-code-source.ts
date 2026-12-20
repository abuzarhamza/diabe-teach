import type { SignUpCodeSourcePort } from "../../application/ports/outbound/sign-up-code.port.js";
import { randomInt } from "node:crypto";

/** Sign-up codes from Node's cryptographically secure random generator. */
export class CryptoSignUpCodeSource implements SignUpCodeSourcePort {
  /** Every index from 0 to size - 1 equally likely (randomInt has no modulo bias). */
  public randomIndex(size: number): number {
    return randomInt(0, size);
  }
}
