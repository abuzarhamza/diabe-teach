import { describe, expect, it } from "vitest";
import { OutboxEmailSender } from "../src/adapters/outbound/email/outbox-email-sender.js";
import { ResendEmailSender } from "../src/adapters/outbound/email/resend-email-sender.js";
import { AppRuntime } from "../src/app-runtime.js";
import { EmailDeliveryFailedError, EmailNotConfiguredError } from "../src/application/errors/email-errors.js";

const noYaml = { yamlFilePath: false } as const;

const resendEnv = {
  EMAIL_PROVIDER: "resend",
  RESEND_API_KEY: "re_test_not_a_real_key",
  EMAIL_FROM: "Concept Chain <no-reply@concept-chain.example>",
};

const message = {
  to: "teacher@school.example",
  subject: "Your sign-up code",
  text: "Your code is 482913.",
  html: "<p>482913</p>",
};

/** A deployed-like environment: MongoDB settings only, logs off. */
const base = { LOG_LEVEL: "silent", MONGODB_URI: "mongodb://localhost:27017" };

describe("appRuntime email provider (transactional-email 01)", () => {
  it("selects Resend with EMAIL_PROVIDER=resend, RESEND_API_KEY and EMAIL_FROM", () => {
    const config = AppRuntime.loadEnvConfig(resendEnv, noYaml);
    const deps = AppRuntime.buildProductionDependencies({
      ...base,
      ...resendEnv,
    });

    expect(config.email).toEqual({
      provider: "resend",
      resendApiKey: "re_test_not_a_real_key",
      from: "Concept Chain <no-reply@concept-chain.example>",
    });
    expect(deps.emailSender).toBeInstanceOf(ResendEmailSender);
  });

  it("refuses resend without RESEND_API_KEY or EMAIL_FROM, naming what is missing", () => {
    const noKey = () => AppRuntime.loadEnvConfig({ ...resendEnv, RESEND_API_KEY: " " }, noYaml);
    const noFrom = () => AppRuntime.loadEnvConfig({ ...resendEnv, EMAIL_FROM: "" }, noYaml);

    expect(noKey).toThrow(/RESEND_API_KEY/);
    expect(noFrom).toThrow(/EMAIL_FROM/);
  });

  it("refuses an unknown provider instead of falling back", () => {
    const load = () => AppRuntime.loadEnvConfig({ EMAIL_PROVIDER: "sendgrid" }, noYaml);

    expect(load).toThrow(/EMAIL_PROVIDER.*sendgrid/);
  });

  it("always uses the local outbox at .netlify/dev-outbox.jsonl under netlify dev, even with Resend configured", () => {
    const plain = AppRuntime.loadEnvConfig({ NETLIFY_DEV: "true" }, noYaml);
    const withResend = AppRuntime.loadEnvConfig({ NETLIFY_DEV: "true", ...resendEnv }, noYaml);
    const deps = AppRuntime.buildProductionDependencies({ ...base, NETLIFY_DEV: "true" });

    expect(plain.email).toEqual({ provider: "outbox", outboxPath: ".netlify/dev-outbox.jsonl" });
    expect(withResend.email).toEqual(plain.email);
    expect(deps.emailSender).toBeInstanceOf(OutboxEmailSender);
  });

  it("fails closed on a deployed site with no EMAIL_PROVIDER: every send is a clear configuration error", async () => {
    const config = AppRuntime.loadEnvConfig({}, noYaml);
    const deps = AppRuntime.buildProductionDependencies(base);

    expect(config.email).toEqual({ provider: "none" });
    const sending = deps.emailSender!.send(message);
    await expect(sending).rejects.toBeInstanceOf(EmailNotConfiguredError);
    await expect(sending).rejects.toBeInstanceOf(EmailDeliveryFailedError);
    await expect(sending).rejects.toThrow(/EMAIL_PROVIDER/);
  });
});
