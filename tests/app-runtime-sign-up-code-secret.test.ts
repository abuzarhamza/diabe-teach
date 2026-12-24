import type { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { createSignUpHandler } from "../netlify/functions/accounts/sign-up.js";
import { Argon2PasswordHasher } from "../src/adapters/outbound/argon2-password-hasher.js";
import { FakeEmailSender } from "../src/adapters/outbound/email/fake-email-sender.js";
import { FakeClock } from "../src/adapters/outbound/fake-clock.js";
import { FixedSignUpCodeSource } from "../src/adapters/outbound/fixed-sign-up-code-source.js";
import { HmacAesSignUpCodeCipher } from "../src/adapters/outbound/hmac-aes-sign-up-code-cipher.js";
import { InMemoryInstructorAccountRepository } from "../src/adapters/outbound/in-memory-instructor-account-repository.js";
import { InMemoryPendingSignUpRepository } from "../src/adapters/outbound/in-memory-pending-sign-up-repository.js";
import { UnconfiguredSignUpCodeCipher } from "../src/adapters/outbound/unconfigured-sign-up-code-cipher.js";
import { AppRuntime, DEV_ONLY_SIGN_UP_CODE_SECRET } from "../src/app-runtime.js";

const noYaml = { yamlFilePath: false } as const;
const yamlDir = mkdtempSync(join(tmpdir(), "diabe-teach-sign-up-secret-"));

afterAll(() => {
  rmSync(yamlDir, { recursive: true, force: true });
});

function yamlWith(content: string): string {
  const path = join(yamlDir, `${Math.random().toString(36).slice(2)}.yaml`);
  writeFileSync(path, content);
  return path;
}

describe("appRuntime SIGN_UP_CODE_SECRET (sign-up-email-code 01)", () => {
  it("reads SIGN_UP_CODE_SECRET, which wins over auth.sign_up_code_secret", () => {
    const yamlFilePath = yamlWith("auth:\n  sign_up_code_secret: \"from-yaml\"\n");

    expect(AppRuntime.loadEnvConfig({ SIGN_UP_CODE_SECRET: " from-env " }, { yamlFilePath }).signUpCodeSecret)
      .toBe("from-env");
    expect(AppRuntime.loadEnvConfig({}, { yamlFilePath }).signUpCodeSecret).toBe("from-yaml");
  });

  it("uses the public dev-only secret under netlify dev when none is configured", () => {
    expect(AppRuntime.loadEnvConfig({ NETLIFY_DEV: "true" }, noYaml).signUpCodeSecret)
      .toBe(DEV_ONLY_SIGN_UP_CODE_SECRET);
  });

  it("has no secret on a deployed site without one, and never the dev default there", () => {
    expect(AppRuntime.loadEnvConfig({}, noYaml).signUpCodeSecret).toBeUndefined();
    expect(AppRuntime.loadEnvConfig({ SIGN_UP_CODE_SECRET: "  " }, noYaml).signUpCodeSecret).toBeUndefined();
  });

  it("builds the HMAC + AES cipher from the configured secret", () => {
    const deps = AppRuntime.buildProductionDependencies({
      LOG_LEVEL: "silent",
      MONGODB_URI: "mongodb://localhost:27017",
      SIGN_UP_CODE_SECRET: "a-configured-sign-up-code-secret",
    });

    const scrambled = deps.signUpCodeCipher!.scramble("K7PM4RX9");
    expect(deps.signUpCodeCipher).toBeInstanceOf(HmacAesSignUpCodeCipher);
    expect(new HmacAesSignUpCodeCipher("a-configured-sign-up-code-secret").matches("K7PM4RX9", scrambled.hash)).toBe(true);
  });

  it("with verification on but no secret, sign-up fails closed with a 500 and stores and sends nothing", async () => {
    const pendingSignUpRepo = new InMemoryPendingSignUpRepository();
    const emailSender = new FakeEmailSender();
    const handler = createSignUpHandler({
      signUpEmailVerification: "on",
      accountRepo: new InMemoryInstructorAccountRepository(),
      pendingSignUpRepo,
      emailSender,
      passwordHasher: new Argon2PasswordHasher(),
      signUpCodeSource: new FixedSignUpCodeSource(),
      signUpCodeCipher: new UnconfiguredSignUpCodeCipher(),
      clock: new FakeClock(),
      apiKey: undefined,
      requireApiKey: false,
    });

    const res = await handler({
      httpMethod: "POST",
      path: "/api/v1/accounts/sign-up",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "rahman.s@aku.edu", password: "correct horse battery" }),
    } as unknown as APIGatewayProxyEvent, {} as never) as APIGatewayProxyResult;

    expect(res.statusCode).toBe(500);
    expect(JSON.parse(res.body).code).toBe("INTERNAL_ERROR");
    expect(await pendingSignUpRepo.findByEmail("rahman.s@aku.edu")).toBeNull();
    expect(emailSender.sent).toHaveLength(0);
  });
});
