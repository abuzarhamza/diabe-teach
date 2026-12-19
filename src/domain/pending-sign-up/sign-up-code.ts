import { InvalidSignUpCodeError } from "../errors/domain-errors.js";

/**
 * The 8-digit code emailed at sign-up. Exists in plain form only while it is
 * emailed or checked; the Pending Sign-up stores it scrambled.
 */
export class SignUpCode {
  public static readonly DIGITS = 8;
  /** One more than the largest code (10^8). */
  public static readonly RANGE = 10 ** SignUpCode.DIGITS;

  static readonly #SHAPE = /^\d{8}$/;
  /** Spaces and dashes a teacher may type between the digits. */
  static readonly #SEPARATORS = /[\s-]/g;

  public readonly value: string;

  private constructor(value: string) {
    this.value = value;
    Object.freeze(this);
  }

  /** A whole number from 0 to 99 999 999, from a secure random source, zero-padded. */
  public static fromRandomNumber(n: number): SignUpCode {
    if (!Number.isInteger(n) || n < 0 || n >= SignUpCode.RANGE) {
      throw new RangeError(`A sign-up code needs a whole number from 0 to ${SignUpCode.RANGE - 1}.`);
    }
    return new SignUpCode(String(n).padStart(SignUpCode.DIGITS, "0"));
  }

  /** Reads a typed code, ignoring spaces and dashes; throws InvalidSignUpCodeError. */
  public static parse(raw: unknown): SignUpCode {
    if (typeof raw !== "string") {
      throw new InvalidSignUpCodeError();
    }
    const digits = raw.replace(SignUpCode.#SEPARATORS, "");
    if (!SignUpCode.#SHAPE.test(digits)) {
      throw new InvalidSignUpCodeError();
    }
    return new SignUpCode(digits);
  }
}
