import { describe, expect, it } from "vitest";
import { loginErrorView } from "../../src/domain/login-errors.ts";
import { signUpCodeErrorView } from "../../src/domain/sign-up-code.ts";

function refusal(code: string) {
  return { code, message: `server says ${code}`, details: null };
}

describe("bot-check refusals in teacher words (teacher-bot-check-web)", () => {
  it("a refused check asks the teacher to try again", () => {
    expect(loginErrorView(refusal("HUMAN_CHECK_FAILED"))).toEqual({
      sentence: "We couldn't confirm you're a person. Try again.",
      focusField: null,
    });
  });

  it("cloudflare down says to try again in a few minutes", () => {
    expect(loginErrorView(refusal("HUMAN_CHECK_UNAVAILABLE")).sentence)
      .toBe("The check that you're a person isn't working right now. Try again in a few minutes.");
  });

  it("\"Enter your code\" uses the same sentences", () => {
    expect(signUpCodeErrorView(refusal("HUMAN_CHECK_FAILED")).sentence).toBe("We couldn't confirm you're a person. Try again.");
    expect(signUpCodeErrorView(refusal("HUMAN_CHECK_UNAVAILABLE")).focusField).toBeNull();
  });
});
