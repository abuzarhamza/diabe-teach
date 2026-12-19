import { describe, expect, it } from "vitest";
import {
  InvalidAccountEmailError,
  InvalidSignUpCodeError,
} from "../../src/domain/errors/domain-errors.js";
import { PendingSignUp } from "../../src/domain/pending-sign-up/pending-sign-up.js";
import { SignUpCode } from "../../src/domain/pending-sign-up/sign-up-code.js";

const NOW = new Date("2026-12-19T09:00:00.000Z");

function started(): PendingSignUp {
  return PendingSignUp.start({
    email: "  Rahman.S@AKU.edu ",
    passwordHash: "$argon2id$hash",
    code: { hash: "code-hash", ciphertext: "code-ciphertext" },
    now: NOW,
  });
}

describe("sign-up code", () => {
  it("zero-pads a random number to 8 digits", () => {
    expect(SignUpCode.fromRandomNumber(4821).value).toBe("00004821");
    expect(SignUpCode.fromRandomNumber(99_999_999).value).toBe("99999999");
  });

  it("refuses a random number that does not fit in 8 digits", () => {
    expect(() => SignUpCode.fromRandomNumber(100_000_000)).toThrow(RangeError);
    expect(() => SignUpCode.fromRandomNumber(-1)).toThrow(RangeError);
    expect(() => SignUpCode.fromRandomNumber(1.5)).toThrow(RangeError);
  });

  it("reads a typed code, ignoring spaces and dashes", () => {
    expect(SignUpCode.parse("4821 0937").value).toBe("48210937");
    expect(SignUpCode.parse("4821-0937").value).toBe("48210937");
    expect(SignUpCode.parse(" 48210937 ").value).toBe("48210937");
  });

  it("refuses a typed code that is not 8 digits", () => {
    for (const raw of [
      "1234567",
      "123456789",
      "abcdefgh",
      "",
      undefined,
      48210937,
    ]) {
      expect(() => SignUpCode.parse(raw)).toThrow(InvalidSignUpCodeError);
    }
  });
});

describe("pending sign-up", () => {
  it("starts with the normalised email, no wrong tries, no email sent yet, and a 30-day expiry", () => {
    const pending = started();

    expect(pending.toProps()).toEqual({
      email: "rahman.s@aku.edu",
      passwordHash: "$argon2id$hash",
      codeHash: "code-hash",
      codeCiphertext: "code-ciphertext",
      wrongTries: 0,
      sentAt: [],
      lastSentAt: null,
      lastMessageId: null,
      createdAt: NOW,
      expiresAt: new Date("2027-01-18T09:00:00.000Z"),
      version: 0,
    });
  });

  it("refuses an email that is not shaped like one", () => {
    expect(() => PendingSignUp.start({
      email: "not-an-email",
      passwordHash: "h",
      code: { hash: "c", ciphertext: "x" },
      now: NOW,
    })).toThrow(InvalidAccountEmailError);
  });

  it("records the sent email's message id and asks for a minute before the next send", () => {
    const pending = started();

    pending.recordSent("msg-1", NOW);

    expect(pending.lastMessageId).toBe("msg-1");
    expect(pending.toProps().sentAt).toEqual([NOW]);
    expect(pending.toProps().lastSentAt).toEqual(NOW);
    expect(pending.resendAfterSec(NOW)).toBe(60);
    expect(pending.resendAfterSec(new Date(NOW.getTime() + 20_000))).toBe(40);
    expect(pending.resendAfterSec(new Date(NOW.getTime() + 90_000))).toBe(0);
  });

  it("accepts the right code", () => {
    const pending = started();

    expect(pending.verify(true)).toEqual({ outcome: "verified" });
    expect(pending.wrongTries).toBe(0);
  });

  it("counts a wrong code and reports the tries left", () => {
    const pending = started();

    expect(pending.verify(false)).toEqual({ outcome: "wrong-code", triesLeft: 4 });
    expect(pending.verify(false)).toEqual({ outcome: "wrong-code", triesLeft: 3 });
    expect(pending.wrongTries).toBe(2);
  });

  it("restores a stored pending sign-up exactly", () => {
    const pending = started();
    pending.recordSent("msg-1", NOW);
    pending.verify(false);

    const restored = PendingSignUp.rehydrate({
      ...pending.toProps(),
      version: 3,
    });

    expect(restored.toProps()).toEqual({
      ...pending.toProps(),
      version: 3,
    });
    expect(restored.version).toBe(3);
  });
});
