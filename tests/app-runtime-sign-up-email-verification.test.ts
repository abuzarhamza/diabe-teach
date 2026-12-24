import type { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import { describe, expect, it } from "vitest";
import { createSignUpHandler } from "../netlify/functions/accounts/sign-up.js";
import { Argon2PasswordHasher } from "../src/adapters/outbound/argon2-password-hasher.js";
import { UnconfiguredEmailSender } from "../src/adapters/outbound/email/unconfigured-email-sender.js";
import { FakeClock } from "../src/adapters/outbound/fake-clock.js";
import { HmacAccountTokenAdapter } from "../src/adapters/outbound/hmac-account-token-adapter.js";
import { InMemoryInstructorAccountRepository } from "../src/adapters/outbound/in-memory-instructor-account-repository.js";
import { InMemoryPendingSignUpRepository } from "../src/adapters/outbound/in-memory-pending-sign-up-repository.js";
import { UnconfiguredSignUpCodeCipher } from "../src/adapters/outbound/unconfigured-sign-up-code-cipher.js";
import { AppRuntime } from "../src/app-runtime.js";

const noYaml = { yamlFilePath: false } as const;

/** A deployed-like environment: MongoDB settings only, logs off, no email and no sign-up code secret. */
const base = { LOG_LEVEL: "silent", MONGODB_URI: "mongodb://localhost:27017" };

describe("appRuntime SIGN_UP_EMAIL_VERIFICATION (sign-up-verification-switch 02)", () => {
  it("is off when unset or blank, so a new site signs teachers up before email is set up", () => {
    expect(AppRuntime.loadEnvConfig({}, noYaml).signUpEmailVerification).toBe("off");
    expect(AppRuntime.loadEnvConfig({ SIGN_UP_EMAIL_VERIFICATION: "  " }, noYaml).signUpEmailVerification).toBe("off");
  });

  it("reads on and off, trimmed and whatever the capitals", () => {
    expect(AppRuntime.loadEnvConfig({ SIGN_UP_EMAIL_VERIFICATION: "on" }, noYaml).signUpEmailVerification).toBe("on");
    expect(AppRuntime.loadEnvConfig({ SIGN_UP_EMAIL_VERIFICATION: " OFF " }, noYaml).signUpEmailVerification).toBe("off");
  });

  it.each(["false", "no", "0", "of"])("stops start-up with a clear error for %s", (value) => {
    expect(() => AppRuntime.loadEnvConfig({ SIGN_UP_EMAIL_VERIFICATION: value }, noYaml))
      .toThrow(`SIGN_UP_EMAIL_VERIFICATION "${value}" is not supported: use "off" (the default) or "on".`);
  });

  it("hands the mode to the routes through the production dependencies", () => {
    expect(AppRuntime.buildProductionDependencies(base).signUpEmailVerification).toBe("off");
    expect(AppRuntime.buildProductionDependencies({ ...base, SIGN_UP_EMAIL_VERIFICATION: "on" }).signUpEmailVerification)
      .toBe("on");
  });

  it.each([
    [
      "set to off",
      { SIGN_UP_EMAIL_VERIFICATION: "off" },
    ],
    ["unset (the default)", {}],
  ])("%s needs no SIGN_UP_CODE_SECRET and no EMAIL_PROVIDER: sign-up still answers 201", async (_label, flag) => {
    const deps = AppRuntime.buildProductionDependencies({
      ...base,
      ...flag,
    });
    expect(deps.signUpEmailVerification).toBe("off");
    expect(deps.emailSender).toBeInstanceOf(UnconfiguredEmailSender);
    const clock = new FakeClock();
    const accountTokens = new HmacAccountTokenAdapter("test-account-token-secret", clock);
    const handler = createSignUpHandler({
      signUpEmailVerification: deps.signUpEmailVerification,
      emailSender: deps.emailSender,
      signUpCodeCipher: new UnconfiguredSignUpCodeCipher(),
      accountRepo: new InMemoryInstructorAccountRepository(),
      pendingSignUpRepo: new InMemoryPendingSignUpRepository(),
      passwordHasher: new Argon2PasswordHasher(),
      accountTokenSigner: accountTokens,
      idGenerator: {
        generate: () => "account-1",
      },
      clock,
      apiKey: undefined,
      requireApiKey: false,
    });

    const res = await handler({
      httpMethod: "POST",
      path: "/api/v1/accounts/sign-up",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "rahman.s@aku.edu", password: "correct horse battery" }),
    } as unknown as APIGatewayProxyEvent, {} as never) as APIGatewayProxyResult;

    expect(res.statusCode).toBe(201);
    expect(JSON.parse(res.body)).toMatchObject({ accountId: "account-1", email: "rahman.s@aku.edu" });
  });
});
