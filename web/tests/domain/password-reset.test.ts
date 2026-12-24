import { describe, expect, it } from "vitest";
import { FIELD_SENTENCES } from "../../src/domain/login-errors.ts";
import {
  confirmResetProblem,
  PASSWORD_RESET_UNAVAILABLE_SENTENCE,
  passwordResetErrorView,
  PASSWORDS_DIFFER_SENTENCE,
  requestResetProblem,
  RESET_NOT_FOUND_SENTENCE,
} from "../../src/domain/password-reset.ts";
import { CODE_SHAPE_SENTENCE } from "../../src/domain/sign-up-code.ts";

function refusal(code: string, details: Record<string, unknown> | null = null) {
  return {
    status: 400,
    code,
    message: `server says ${code}`,
    details,
  };
}

describe("requestResetProblem", () => {
  it("needs an email-shaped email", () => {
    expect(requestResetProblem("rahman.s@aku.edu")).toBeNull();
    expect(requestResetProblem("not-an-email")).toEqual({ sentence: FIELD_SENTENCES.email, focusField: "email" });
  });
});

describe("confirmResetProblem", () => {
  it("accepts a good email, a code with spaces and dashes in any case, and two matching passwords", () => {
    expect(confirmResetProblem("rahman.s@aku.edu", "k7pm-4rx9", "a brand new password", "a brand new password")).toBeNull();
  });

  it("checks the email, then the code, then the password length, then that the passwords match", () => {
    expect(confirmResetProblem("bad", "nope", "x", "y")?.focusField).toBe("email");
    expect(confirmResetProblem("rahman.s@aku.edu", "K7PM4RX0", "x", "y")).toEqual({ sentence: CODE_SHAPE_SENTENCE, focusField: "code" });
    expect(confirmResetProblem("rahman.s@aku.edu", "K7PM4RX9", "short", "short")).toEqual({ sentence: FIELD_SENTENCES.password, focusField: "newPassword" });
    expect(confirmResetProblem("rahman.s@aku.edu", "K7PM4RX9", "a brand new password", "a different password")).toEqual({ sentence: PASSWORDS_DIFFER_SENTENCE, focusField: "confirmPassword" });
  });
});

describe("passwordResetErrorView", () => {
  it("says how many tries are left for a wrong code", () => {
    expect(passwordResetErrorView(refusal("RESET_CODE_WRONG", { triesLeft: 3 }))).toEqual({ sentence: "That code is not right. 3 tries left.", focusField: "code" });
    expect(passwordResetErrorView(refusal("RESET_CODE_WRONG", { triesLeft: 1 })).sentence).toBe("That code is not right. 1 try left.");
  });

  it("explains an ended code, an unavailable site and a failed email", () => {
    expect(passwordResetErrorView(refusal("RESET_NOT_FOUND")).sentence).toBe(RESET_NOT_FOUND_SENTENCE);
    expect(passwordResetErrorView(refusal("PASSWORD_RESET_UNAVAILABLE")).sentence).toBe(PASSWORD_RESET_UNAVAILABLE_SENTENCE);
    expect(passwordResetErrorView(refusal("EMAIL_NOT_SENT")).sentence).toBe("We couldn't send the email. Try again in a few minutes.");
  });

  it("points at the field the server named", () => {
    expect(passwordResetErrorView(refusal("INVALID_REQUEST_BODY", { field: "newPassword" })).focusField).toBe("newPassword");
    expect(passwordResetErrorView(refusal("INVALID_REQUEST_BODY", { field: "code" })).focusField).toBe("code");
  });
});
