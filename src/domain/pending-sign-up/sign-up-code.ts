import { InvalidSignUpCodeError } from "../errors/domain-errors.js";

/**
 * The 8-character code emailed at sign-up: capital letters and digits, without
 * 0, O, 1 and I, which are easy to mistake for each other (the Room Code
 * alphabet). Exists in plain form only while it is emailed or checked; the
 * Pending Sign-up stores it scrambled.
 */
export class SignUpCode {
  public static readonly LENGTH = 8;
  /** 32 characters, so 32^8 (about 1.1 trillion) codes. */
  public static readonly ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  static readonly #SHAPE = /^[A-HJ-NP-Z2-9]{8}$/;
  /** Spaces and dashes a teacher may type between the characters. */
  static readonly #SEPARATORS = /[\s-]/g;

  public readonly value: string;

  private constructor(value: string) {
    this.value = value;
    Object.freeze(this);
  }

  /**
   * A new code. `pick(size)` must return a whole number from 0 to size - 1
   * from a cryptographically secure source; it is called once per character.
   */
  public static generate(pick: (size: number) => number): SignUpCode {
    const size = SignUpCode.ALPHABET.length;
    let value = "";
    for (let i = 0; i < SignUpCode.LENGTH; i++) {
      const index = pick(size);
      if (!Number.isInteger(index) || index < 0 || index >= size) {
        throw new RangeError(`A sign-up code needs whole numbers from 0 to ${size - 1}.`);
      }
      value += SignUpCode.ALPHABET[index];
    }
    return new SignUpCode(value);
  }

  /** Reads a typed code in any case, ignoring spaces and dashes; throws InvalidSignUpCodeError. */
  public static parse(raw: unknown): SignUpCode {
    if (typeof raw !== "string") {
      throw new InvalidSignUpCodeError();
    }
    const value = raw.replace(SignUpCode.#SEPARATORS, "").toUpperCase();
    if (!SignUpCode.#SHAPE.test(value)) {
      throw new InvalidSignUpCodeError();
    }
    return new SignUpCode(value);
  }
}
