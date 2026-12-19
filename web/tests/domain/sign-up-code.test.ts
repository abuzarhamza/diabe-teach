import { describe, expect, it } from "vitest";
import {
  CODE_SHAPE_SENTENCE,
  normaliseSignUpCode,
  resendSentence,
  signUpCodeErrorView,
  verifyProblem,
} from "../../src/domain/sign-up-code.ts";

function refusal(code: string, details: Record<string, unknown> | null = null) {
  return { code, message: `server says ${code}`, details };
}

describe("sign-up code rules", () => {
  it("reads a typed code in any case, ignoring spaces and dashes", () => {
    expect(normaliseSignUpCode(" k7pm-4rx9 ")).toBe("K7PM4RX9");
    expect(normaliseSignUpCode("K7PM 4RX9")).toBe("K7PM4RX9");
  });

  it("refuses an email that is not shaped like one before the code", () => {
    expect(verifyProblem("teacher@aku", "K7PM4RX9")).toEqual({
      sentence: "Enter a valid email address, like name@school.org.",
      focusField: "email",
    });
  });

  it("refuses a code that is not 8 characters of the code alphabet", () => {
    for (const code of [
      "",
      "K7PM4RX",
      "K7PM4RX9A",
      "K7PM4RX0",
      "K7PO4RX9",
      "K7PM4RX1",
      "K7PI4RX9",
    ]) {
      expect(verifyProblem("rahman.s@aku.edu", code)).toEqual({
        sentence: CODE_SHAPE_SENTENCE,
        focusField: "code",
      });
    }
  });

  it("accepts a good email and code", () => {
    expect(verifyProblem(" rahman.s@aku.edu ", "k7pm-4rx9")).toBeNull();
  });
});

describe("sign-up code refusals in teacher words", () => {
  it("a wrong code says how many tries are left and focuses the code", () => {
    expect(signUpCodeErrorView(refusal("SIGN_UP_CODE_WRONG", { triesLeft: 3 }))).toEqual({
      sentence: "That code is not right. 3 tries left.",
      focusField: "code",
    });
    expect(signUpCodeErrorView(refusal("SIGN_UP_CODE_WRONG", { triesLeft: 1 })).sentence).toBe("That code is not right. 1 try left.");
  });

  it("no waiting sign-up says to create the account again", () => {
    expect(signUpCodeErrorView(refusal("SIGN_UP_NOT_FOUND"))).toEqual({
      sentence: "No sign-up is waiting for this email: it ended after 30 days or too many wrong codes. Create your account again.",
      focusField: "email",
    });
  });

  it("too soon says how long to wait, in seconds or minutes", () => {
    expect(signUpCodeErrorView(refusal("RESEND_TOO_SOON", { retryAfterSec: 42 })).sentence).toBe("Wait 42 seconds before asking again.");
    expect(signUpCodeErrorView(refusal("RESEND_TOO_SOON", { retryAfterSec: 1 })).sentence).toBe("Wait 1 second before asking again.");
    expect(signUpCodeErrorView(refusal("RESEND_TOO_SOON", { retryAfterSec: 1500 })).sentence).toBe("Wait 25 minutes before asking again.");
    expect(signUpCodeErrorView(refusal("RESEND_TOO_SOON", { retryAfterSec: 61 })).sentence).toBe("Wait 2 minutes before asking again.");
  });

  it("an email that could not be sent says to try again later", () => {
    expect(signUpCodeErrorView(refusal("EMAIL_NOT_SENT")).sentence).toBe("We couldn't send the email. Try again in a few minutes.");
  });

  it("an already registered email says to sign in", () => {
    expect(signUpCodeErrorView(refusal("EMAIL_ALREADY_REGISTERED"))).toEqual({
      sentence: "That email is already registered. Sign in instead.",
      focusField: "email",
    });
  });

  it("a field the server refuses names that field", () => {
    expect(signUpCodeErrorView(refusal("INVALID_REQUEST_BODY", { field: "code" }))).toEqual({
      sentence: CODE_SHAPE_SENTENCE,
      focusField: "code",
    });
    expect(signUpCodeErrorView(refusal("INVALID_REQUEST_BODY", { field: "email" })).focusField).toBe("email");
  });

  it("anything else falls back to the shared login wording", () => {
    expect(signUpCodeErrorView(refusal("NETWORK_ERROR")).sentence).toBe("Can't reach the API. Start it with `npm run dev:local`.");
    expect(signUpCodeErrorView(refusal("SOMETHING_ELSE")).sentence).toBe("server says SOMETHING_ELSE");
  });

  it("the re-sent sentence", () => {
    expect(resendSentence()).toBe("We emailed the code again.");
  });
});
