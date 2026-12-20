import type { CreateEmailOptions, CreateEmailResponse } from "resend";
import type { ResendEmailsClient } from "../src/adapters/outbound/email/resend-email-sender.types.js";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_TEST_RECIPIENT,
  SAMPLE_SIGN_UP_CODE,
  sendTestSignUpCodeEmail,
} from "../scripts/send-test-sign-up-code-email.js";
import { ConceptChainSignUpCodeEmailTemplate } from "../src/adapters/outbound/email/concept-chain-sign-up-code-email-template.js";
import { SignUpCodeEmail } from "../src/application/services/sign-up-code-email.js";
import { SignUpCode } from "../src/domain/pending-sign-up/sign-up-code.js";

const API_KEY = "re_test_secret_key_123456";
const FROM = "Concept Chain <onboarding@resend.dev>";

interface Harness {
  readonly sent: CreateEmailOptions[];
  readonly keysSeen: string[];
  readonly lines: string[];
  readonly run: (env: Record<string, string | undefined>, args?: string[]) => Promise<number>;
}

function harness(response: CreateEmailResponse | Error = {
  data: { id: "msg_123" },
  error: null,
  headers: null,
}): Harness {
  const sent: CreateEmailOptions[] = [];
  const keysSeen: string[] = [];
  const lines: string[] = [];
  const createClient = (apiKey: string): ResendEmailsClient => {
    keysSeen.push(apiKey);
    return {
      emails: {
        send: async (payload) => {
          sent.push(payload);
          if (response instanceof Error) {
            throw response;
          }
          return response;
        },
      },
    };
  };
  const output = {
    log: (line: string) => lines.push(line),
    error: (line: string) => lines.push(line),
  };
  return {
    sent,
    keysSeen,
    lines,
    run: async (env, args = []) => sendTestSignUpCodeEmail({ env, args, createClient, output }),
  };
}

const FULL_ENV = { RESEND_API_KEY: API_KEY, EMAIL_FROM: FROM };

describe("npm run email:test-sign-up-code (sign-up-code-email-template 03)", () => {
  it("the sample code is a valid sign-up code", () => {
    expect(SignUpCode.parse(SAMPLE_SIGN_UP_CODE).value).toBe(SAMPLE_SIGN_UP_CODE);
  });

  it("sends to delivered@resend.dev by default, from EMAIL_FROM, with the key given to the client", async () => {
    const h = harness();
    expect(await h.run(FULL_ENV)).toBe(0);
    expect(DEFAULT_TEST_RECIPIENT).toBe("delivered@resend.dev");
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0]!.to).toBe("delivered@resend.dev");
    expect(h.sent[0]!.from).toBe(FROM);
    expect(h.keysSeen).toEqual([API_KEY]);
  });

  it("--to overrides the recipient", async () => {
    const h = harness();
    expect(await h.run(FULL_ENV, ["--to", "owner@example.com"])).toBe(0);
    expect(h.sent[0]!.to).toBe("owner@example.com");
  });

  it("sends the default template's subject, text and HTML for the sample code, with SITE_URL for the button", async () => {
    const h = harness();
    await h.run({ ...FULL_ENV, SITE_URL: "https://conceptchain.example" });
    const expected = new ConceptChainSignUpCodeEmailTemplate({ siteUrl: "https://conceptchain.example" })
      .render({ code: SAMPLE_SIGN_UP_CODE, validForDays: SignUpCodeEmail.VALID_FOR_DAYS });
    expect(h.sent[0]).toMatchObject({ subject: expected.subject, text: expected.text, html: expected.html });
    expect(h.sent[0]!.html).toContain("https://conceptchain.example/verify-email");
  });

  it("prints only the recipient and the message id on success, never the key", async () => {
    const h = harness();
    await h.run(FULL_ENV);
    const output = h.lines.join("\n");
    expect(output).toContain("delivered@resend.dev");
    expect(output).toContain("msg_123");
    expect(output).not.toContain(API_KEY);
    expect(output).not.toContain(SAMPLE_SIGN_UP_CODE);
  });

  it.each([
    [
      "RESEND_API_KEY",
      { EMAIL_FROM: FROM },
    ],
    [
      "EMAIL_FROM",
      { RESEND_API_KEY: API_KEY },
    ],
    [
      "RESEND_API_KEY",
      { RESEND_API_KEY: "  ", EMAIL_FROM: FROM },
    ],
  ])("a missing %s stops with a message naming it and sends nothing", async (name, env) => {
    const h = harness();
    expect(await h.run(env)).not.toBe(0);
    expect(h.sent).toHaveLength(0);
    expect(h.keysSeen).toHaveLength(0);
    expect(h.lines.join("\n")).toContain(name);
    expect(h.lines.join("\n")).not.toContain(API_KEY);
  });

  it("names both variables when both are missing", async () => {
    const h = harness();
    expect(await h.run({})).not.toBe(0);
    expect(h.lines.join("\n")).toMatch(/RESEND_API_KEY[\s\S]*EMAIL_FROM/);
  });

  it("an unknown option stops with a message and sends nothing", async () => {
    const h = harness();
    expect(await h.run(FULL_ENV, ["--bogus"])).not.toBe(0);
    expect(h.sent).toHaveLength(0);
  });

  it("a refused send exits non-zero with Resend's reason, never the key", async () => {
    const h = harness({
      data: null,
      error: { name: "invalid_api_key", message: `API key ${API_KEY} is invalid`, statusCode: 401 },
      headers: null,
    });
    expect(await h.run(FULL_ENV)).not.toBe(0);
    const output = h.lines.join("\n");
    expect(output).toContain("invalid_api_key");
    expect(output).not.toContain(API_KEY);
  });

  it("a thrown request exits non-zero without a stack or the key", async () => {
    const h = harness(new Error(`fetch failed for ${API_KEY}`));
    expect(await h.run(FULL_ENV)).not.toBe(0);
    const output = h.lines.join("\n");
    expect(output).toContain("not sent");
    expect(output).not.toContain(API_KEY);
    expect(output).not.toMatch(/\n\s+at /);
  });
});
