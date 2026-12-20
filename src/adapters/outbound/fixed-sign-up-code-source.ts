import type { SignUpCodeSourcePort } from "../../application/ports/outbound/sign-up-code.port.js";
import { SignUpCode } from "../../domain/pending-sign-up/sign-up-code.js";

/**
 * Always the same codes, so tests can type them: K7PM4RX9 unless told
 * otherwise. Given several codes, hands them out in turn.
 */
export class FixedSignUpCodeSource implements SignUpCodeSourcePort {
  public static readonly DEFAULT_CODE = "K7PM4RX9";

  readonly #indexes: number[];
  #next = 0;

  public constructor(...codes: string[]) {
    const chosen = codes.length > 0
      ? codes
      : [FixedSignUpCodeSource.DEFAULT_CODE];
    this.#indexes = chosen.flatMap(code => [
      ...SignUpCode.parse(code).value,
    ].map(char => SignUpCode.ALPHABET.indexOf(char)));
  }

  public randomIndex(): number {
    const index = this.#indexes[this.#next % this.#indexes.length]!;
    this.#next++;
    return index;
  }
}
