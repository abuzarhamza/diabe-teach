import { describe, expect, it } from "vitest";
import { InstructorAccount } from "../../src/domain/instructor-account/instructor-account.js";
import { PasswordReset } from "../../src/domain/password-reset/password-reset.js";

const T0 = new Date("2026-12-23T09:00:00.000Z");
const DAY_MS = 24 * 60 * 60 * 1000;

function at(msAfterStart: number): Date {
  return new Date(T0.getTime() + msAfterStart);
}

function newReset(): PasswordReset {
  return PasswordReset.start({
    email: "  Rahman.S@AKU.edu ",
    accountId: "account-1",
    codeHash: "hash-1",
    now: T0,
  });
}

describe("passwordReset.start", () => {
  it("stores the normalised email, the account and the code hash, with no tries, no sends and 5 days to live", () => {
    expect(newReset().toProps()).toEqual({
      email: "rahman.s@aku.edu",
      accountId: "account-1",
      codeHash: "hash-1",
      wrongTries: 0,
      sentAt: [],
      lastSentAt: null,
      lastMessageId: null,
      createdAt: T0,
      expiresAt: at(5 * DAY_MS),
      version: 0,
    });
  });
});

describe("passwordReset.confirm", () => {
  it("confirms the right code", () => {
    expect(newReset().confirm(true, T0)).toEqual({ outcome: "confirmed" });
  });

  it("counts wrong codes with the tries left, and the fifth ends it so even the right code fails", () => {
    const reset = newReset();
    for (const triesLeft of [4, 3, 2, 1]) {
      expect(reset.confirm(false, T0)).toEqual({ outcome: "wrong-code", triesLeft });
    }
    expect(reset.confirm(false, T0)).toEqual({ outcome: "ended" });
    expect(reset.isEnded).toBe(true);
    expect(reset.confirm(true, T0)).toEqual({ outcome: "ended" });
    expect(reset.wrongTries).toBe(5);
  });

  it("the right code works one millisecond before 5 days, and not at 5 days, which counts no try", () => {
    expect(newReset().confirm(true, at(5 * DAY_MS - 1))).toEqual({ outcome: "confirmed" });
    const expired = newReset();
    expect(expired.confirm(true, at(5 * DAY_MS))).toEqual({ outcome: "expired" });
    expect(expired.confirm(false, at(5 * DAY_MS))).toEqual({ outcome: "expired" });
    expect(expired.wrongTries).toBe(0);
  });
});

describe("passwordReset.renew", () => {
  it("replaces the code, clears the wrong tries and gives 5 days from now, keeping the send history", () => {
    const reset = newReset();
    reset.recordSent("message-1", T0);
    reset.confirm(false, T0);
    reset.confirm(false, T0);

    reset.renew("hash-2", at(DAY_MS));

    expect(reset.toProps()).toMatchObject({
      codeHash: "hash-2",
      wrongTries: 0,
      expiresAt: at(6 * DAY_MS),
      sentAt: [T0],
      lastMessageId: "message-1",
      createdAt: T0,
    });
  });

  it("renewing after five wrong codes makes it usable again", () => {
    const reset = newReset();
    for (let i = 0; i < 5; i++) {
      reset.confirm(false, T0);
    }
    reset.renew("hash-2", T0);
    expect(reset.confirm(true, T0)).toEqual({ outcome: "confirmed" });
  });
});

describe("passwordReset.canSend", () => {
  it("allows the first email, then refuses for 60 seconds with the seconds to wait", () => {
    const reset = newReset();
    expect(reset.canSend(T0)).toEqual({ allowed: true });
    reset.recordSent("message-1", T0);
    expect(reset.canSend(at(59_000))).toEqual({ allowed: false, retryAfterSec: 1 });
    expect(reset.canSend(at(60_000))).toEqual({ allowed: true });
  });

  it("refuses a sixth email within an hour until the first is an hour old", () => {
    const reset = newReset();
    for (let minute = 0; minute < 5; minute++) {
      reset.recordSent(`message-${minute}`, at(minute * 60_000));
    }
    expect(reset.canSend(at(10 * 60_000))).toEqual({ allowed: false, retryAfterSec: 50 * 60 });
    expect(reset.canSend(at(60 * 60_000))).toEqual({ allowed: true });
  });
});

describe("instructorAccount.changePassword", () => {
  it("replaces the hash, clears the wrong-password count and the lock, and records when", () => {
    const account = InstructorAccount.register({
      accountId: "account-1",
      email: "rahman.s@aku.edu",
      passwordHash: "old-hash",
      createdAt: T0,
    });
    for (let i = 0; i < InstructorAccount.MAX_FAILED_SIGN_INS; i++) {
      account.recordFailedSignIn(T0);
    }
    expect(account.isLockedAt(T0)).toBe(true);
    expect(account.passwordChangedAt).toBeNull();

    account.changePassword("new-hash", at(60_000));

    expect(account.passwordHash).toBe("new-hash");
    expect(account.failedSignInCount).toBe(0);
    expect(account.isLockedAt(at(60_000))).toBe(false);
    expect(account.passwordChangedAt).toEqual(at(60_000));
  });
});
