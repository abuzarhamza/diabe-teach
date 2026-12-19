import type { SignUpCodeSourcePort } from "../../application/ports/outbound/sign-up-code.port.js";

/** Always the same code, so tests can type it: 48210937 unless told otherwise. */
export class FixedSignUpCodeSource implements SignUpCodeSourcePort {
  public static readonly DEFAULT_CODE = "48210937";

  readonly #value: number;

  public constructor(code: string = FixedSignUpCodeSource.DEFAULT_CODE) {
    this.#value = Number(code);
  }

  public nextRandomNumber(): number {
    return this.#value;
  }
}
