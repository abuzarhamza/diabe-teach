/**
 * Sends one sign-up code email (the default template, with a sample code)
 * through Resend, so the owner can see the real email (sign-up-code-email-template 03).
 *
 *   RESEND_API_KEY=... EMAIL_FROM="Concept Chain <onboarding@resend.dev>" npm run email:test-sign-up-code
 *   npm run email:test-sign-up-code -- --to you@example.com
 *
 * Reads RESEND_API_KEY, EMAIL_FROM and the optional SITE_URL from the shell
 * only (no env file). The recipient defaults to delivered@resend.dev, which
 * accepts and discards the message. Prints the recipient and the message id,
 * never the key.
 */
import type { ResendEmailsClient } from "../src/adapters/outbound/email/resend-email-sender.types.js";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { Resend } from "resend";
import { ConceptChainSignUpCodeEmailTemplate } from "../src/adapters/outbound/email/concept-chain-sign-up-code-email-template.js";
import { ResendEmailSender } from "../src/adapters/outbound/email/resend-email-sender.js";
import { SignUpCodeEmail } from "../src/application/services/sign-up-code-email.js";

/** Resend's test inbox: accepts the message and discards it. */
export const DEFAULT_TEST_RECIPIENT = "delivered@resend.dev";
/** A valid code from the sign-up code alphabet (no 0, O, 1 or I). */
export const SAMPLE_SIGN_UP_CODE = "K7MPQ2RX";

export interface TestSendOutput {
  readonly log: (line: string) => void;
  readonly error: (line: string) => void;
}

export interface TestSendOptions {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly args: readonly string[];
  readonly createClient: (apiKey: string) => ResendEmailsClient;
  readonly output: TestSendOutput;
}

/** Sends the test email; resolves to the process exit code (0 when sent). */
export async function sendTestSignUpCodeEmail(options: TestSendOptions): Promise<number> {
  const { env, output } = options;
  let to: string;
  try {
    const { values } = parseArgs({
      args: [...options.args],
      options: {
        to: { type: "string" },
      },
      strict: true,
      allowPositionals: false,
    });
    to = values.to?.trim() || DEFAULT_TEST_RECIPIENT;
  }
  catch (error) {
    output.error(`❌ ${error instanceof Error
      ? error.message
      : String(error)}\n   Usage: npm run email:test-sign-up-code -- [--to <address>]`);
    return 2;
  }

  const apiKey = env.RESEND_API_KEY?.trim() ?? "";
  const from = env.EMAIL_FROM?.trim() ?? "";
  const missing = [
    ...(apiKey
      ? []
      : ["RESEND_API_KEY"]),
    ...(from
      ? []
      : ["EMAIL_FROM"]),
  ];
  if (missing.length > 0) {
    output.error(`❌ Set ${missing.join(" and ")} in the shell first (no env file is read). Nothing was sent.`);
    return 1;
  }

  const siteUrl = env.SITE_URL?.trim() || undefined;
  const content = new ConceptChainSignUpCodeEmailTemplate({ siteUrl })
    .render({ code: SAMPLE_SIGN_UP_CODE, validForDays: SignUpCodeEmail.VALID_FOR_DAYS });
  const sender = new ResendEmailSender({
    client: options.createClient(apiKey),
    from,
  });
  try {
    const { messageId } = await sender.send({ to, ...content });
    output.log(`✅ Sent to ${to}`);
    output.log(`   Message id: ${messageId}`);
    return 0;
  }
  catch (error) {
    const reason = describeFailure(error).replaceAll(apiKey, "[redacted]");
    output.error(`❌ Email not sent: ${reason}`);
    return 1;
  }
}

/** One line from Resend's error (name and message) or the thrown error's message; never a stack. */
function describeFailure(error: unknown): string {
  const cause: unknown = error instanceof Error && error.cause !== undefined
    ? error.cause
    : error;
  if (typeof cause === "object" && cause !== null && "message" in cause) {
    const name = "name" in cause && typeof cause.name === "string" && cause.name !== "Error"
      ? `${cause.name}: `
      : "";
    return `${name}${String(cause.message)}`;
  }
  return String(cause);
}

const isDirectExecution = process.argv[1] !== undefined
  && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  process.exitCode = await sendTestSignUpCodeEmail({
    env: process.env,
    args: process.argv.slice(2),
    createClient: apiKey => new Resend(apiKey),
    output: {
      log: line => console.log(line),
      error: line => console.error(line),
    },
  });
}
