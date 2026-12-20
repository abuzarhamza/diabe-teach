import { describe, expect, it } from "vitest";
import { TurnstileHumanCheck } from "../src/adapters/outbound/human-check/turnstile-human-check.js";
import { AppRuntime } from "../src/app-runtime.js";

const noYaml = { yamlFilePath: false } as const;
const base = { LOG_LEVEL: "silent", MONGODB_URI: "mongodb://localhost:27017" };

describe("appRuntime TURNSTILE_SECRET_KEY (teacher-bot-check 01)", () => {
  it("reads the secret, trimmed; unset or blank leaves the check off", () => {
    expect(AppRuntime.loadEnvConfig({ TURNSTILE_SECRET_KEY: " secret " }, noYaml).turnstileSecretKey).toBe("secret");
    expect(AppRuntime.loadEnvConfig({}, noYaml).turnstileSecretKey).toBeUndefined();
    expect(AppRuntime.loadEnvConfig({ TURNSTILE_SECRET_KEY: "  " }, noYaml).turnstileSecretKey).toBeUndefined();
  });

  it("builds the Turnstile check when the secret is set, under netlify dev too", () => {
    expect(AppRuntime.buildProductionDependencies({ ...base, TURNSTILE_SECRET_KEY: "secret" }).humanCheck)
      .toBeInstanceOf(TurnstileHumanCheck);
    expect(AppRuntime.buildProductionDependencies({ ...base, NETLIFY_DEV: "true", TURNSTILE_SECRET_KEY: "secret" }).humanCheck)
      .toBeInstanceOf(TurnstileHumanCheck);
  });

  it("has no check without the secret", () => {
    expect(AppRuntime.buildProductionDependencies(base).humanCheck).toBeUndefined();
  });
});
