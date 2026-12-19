import { describe, expect, it } from "vitest";
import {
  InvalidAccountEmailError,
  InvalidSignUpCodeError,
  SignUpNotFoundError,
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

    expect(pending.verify(true, NOW)).toEqual({ outcome: "verified" });
    expect(pending.wrongTries).toBe(0);
  });

  it("counts wrong codes with the tries left from 4 down to 1", () => {
    const pending = started();

    expect(pending.verify(false, NOW)).toEqual({ outcome: "wrong-code", triesLeft: 4 });
    expect(pending.verify(false, NOW)).toEqual({ outcome: "wrong-code", triesLeft: 3 });
    expect(pending.verify(false, NOW)).toEqual({ outcome: "wrong-code", triesLeft: 2 });
    expect(pending.verify(false, NOW)).toEqual({ outcome: "wrong-code", triesLeft: 1 });
    expect(pending.wrongTries).toBe(4);
  });

  it("the fifth wrong code ends it, and after that even the right code finds it ended", () => {
    const pending = started();
    for (let i = 0; i < 4; i++) {
      pending.verify(false, NOW);
    }

    expect(pending.verify(false, NOW)).toEqual({ outcome: "ended" });
    expect(pending.wrongTries).toBe(5);
    expect(pending.verify(true, NOW)).toEqual({ outcome: "ended" });
    expect(pending.verify(false, NOW)).toEqual({ outcome: "ended" });
    expect(pending.wrongTries).toBe(5);
  });

  it("the right code still works one millisecond before 30 days", () => {
    const pending = started();
    const justBefore = new Date("2027-01-18T08:59:59.999Z");

    expect(pending.isExpired(justBefore)).toBe(false);
    expect(pending.verify(true, justBefore)).toEqual({ outcome: "verified" });
  });

  it("expires at exactly 30 days: no code works and no wrong try is counted", () => {
    const pending = started();
    const thirtyDays = new Date("2027-01-18T09:00:00.000Z");

    expect(pending.isExpired(thirtyDays)).toBe(true);
    expect(pending.verify(true, thirtyDays)).toEqual({ outcome: "expired" });
    expect(pending.verify(false, thirtyDays)).toEqual({ outcome: "expired" });
    expect(pending.wrongTries).toBe(0);
  });

  it("restarting replaces the password hash and keeps the code, the expiry and the wrong tries", () => {
    const pending = started();
    pending.recordSent("msg-1", NOW);
    pending.verify(false, NOW);
    const before = pending.toProps();
    const later = new Date("2027-01-10T12:00:00.000Z");

    pending.restart("$argon2id$new-hash", later);

    expect(pending.toProps()).toEqual({
      ...before,
      passwordHash: "$argon2id$new-hash",
    });
    expect(pending.codeCiphertext).toBe("code-ciphertext");
  });

  it("refuses to restart once expired: an expired one is replaced by a new sign-up", () => {
    const pending = started();

    expect(() => pending.restart("$argon2id$new-hash", new Date("2027-01-18T09:00:00.000Z")))
      .toThrow(SignUpNotFoundError);
    expect(pending.passwordHash).toBe("$argon2id$hash");
  });

  it("restores a stored pending sign-up exactly", () => {
    const pending = started();
    pending.recordSent("msg-1", NOW);
    pending.verify(false, NOW);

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

  describe("may the code be emailed (canSend)", () => {
    const at = (seconds: number) => new Date(NOW.getTime() + seconds * 1000);

    it("allows the first email of a new sign-up", () => {
      expect(started().canSend(NOW)).toEqual({ allowed: true });
    });

    it("refuses 59 seconds after the last email, with 1 second to wait, and allows at 60 seconds", () => {
      const pending = started();
      pending.recordSent("msg-1", NOW);

      expect(pending.canSend(at(1))).toEqual({ allowed: false, retryAfterSec: 59 });
      expect(pending.canSend(at(59))).toEqual({ allowed: false, retryAfterSec: 1 });
      expect(pending.canSend(at(60))).toEqual({ allowed: true });
    });

    it("refuses a sixth email within an hour until the first of the five is an hour old", () => {
      const pending = started();
      for (const seconds of [0, 60, 120, 180, 240]) {
        pending.recordSent(`msg-${seconds}`, at(seconds));
      }

      expect(pending.canSend(at(300))).toEqual({ allowed: false, retryAfterSec: 3300 });
      expect(pending.resendAfterSec(at(300))).toBe(3300);
      expect(pending.canSend(at(3599))).toEqual({ allowed: false, retryAfterSec: 1 });
      expect(pending.canSend(at(3600))).toEqual({ allowed: true });
    });

    it("counts only the emails of the last hour, so the window rolls", () => {
      const pending = started();
      for (const seconds of [0, 1000, 1060, 1120, 1180]) {
        pending.recordSent(`msg-${seconds}`, at(seconds));
      }

      // The email at 0 s has left the window: four remain in the last hour.
      expect(pending.canSend(at(3600))).toEqual({ allowed: true });
      pending.recordSent("msg-3600", at(3600));
      // Five again (1000 s to 3600 s): wait until the one at 1000 s is an hour old.
      expect(pending.canSend(at(3660))).toEqual({ allowed: false, retryAfterSec: 940 });
      expect(pending.canSend(at(4600))).toEqual({ allowed: true });
    });

    it("never changes the 30-day expiry", () => {
      const pending = started();
      const { expiresAt } = pending.toProps();
      pending.recordSent("msg-1", NOW);
      pending.recordSent("msg-2", at(60));

      expect(pending.toProps().expiresAt).toEqual(expiresAt);
    });
  });
});
