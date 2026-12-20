import { describe, expect, it } from "vitest";
import { CryptoSignUpCodeSource } from "../src/adapters/outbound/crypto-sign-up-code-source.js";
import { AppRuntime, DEV_ONLY_SIGN_UP_CODE } from "../src/app-runtime.js";
import { SignUpCode } from "../src/domain/pending-sign-up/sign-up-code.js";

const baseEnv = {
  LOG_LEVEL: "silent",
  MONGODB_URI: "mongodb://localhost:27017",
  SIGN_UP_CODE_SECRET: "a-configured-sign-up-code-secret",
} as const;

function codeFrom(source: { randomIndex: (size: number) => number }): string {
  return SignUpCode.generate(size => source.randomIndex(size)).value;
}

describe("appRuntime fixed local sign-up code (sign-up-verification-switch 01)", () => {
  it("is 88888888, a valid sign-up code", () => {
    expect(DEV_ONLY_SIGN_UP_CODE).toBe("88888888");
    expect(SignUpCode.parse("8888-8888").value).toBe(DEV_ONLY_SIGN_UP_CODE);
  });

  it("under netlify dev every sign-up code is 88888888", () => {
    const deps = AppRuntime.buildProductionDependencies({ ...baseEnv, NETLIFY_DEV: "true" });

    expect(codeFrom(deps.signUpCodeSource!)).toBe(DEV_ONLY_SIGN_UP_CODE);
    expect(codeFrom(deps.signUpCodeSource!)).toBe(DEV_ONLY_SIGN_UP_CODE);
  });

  it("outside netlify dev the code source is always the cryptographically secure one", () => {
    expect(AppRuntime.buildProductionDependencies(baseEnv).signUpCodeSource)
      .toBeInstanceOf(CryptoSignUpCodeSource);
    expect(AppRuntime.buildProductionDependencies({ ...baseEnv, NETLIFY_DEV: "false" }).signUpCodeSource)
      .toBeInstanceOf(CryptoSignUpCodeSource);
  });
});
