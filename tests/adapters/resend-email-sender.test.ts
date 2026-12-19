import type { ResendEmailsClient } from "../../src/adapters/outbound/email/resend-email-sender.types.js";
import type { EmailMessage, EmailSenderPort } from "../../src/application/ports/outbound/email-sender.port.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ResendEmailSender } from "../../src/adapters/outbound/email/resend-email-sender.js";
import { PinoLogger } from "../../src/adapters/outbound/pino-logger.js";
import { EmailDeliveryFailedError } from "../../src/application/errors/email-errors.js";
import { InMemoryLogSink } from "../support/in-memory-log-sink.js";

const message: EmailMessage = {
  to: "teacher@school.example",
  subject: "Your sign-up code",
  text: "Your code is 482913.",
  html: "<p>Your code is <b>482913</b>.</p>",
};

const FROM = "Concept Chain <no-reply@concept-chain.example>";

interface StubCall {
  readonly payload: Record<string, unknown>;
}

function stubClient(answer: () => ReturnType<ResendEmailsClient["emails"]["send"]>): {
  client: ResendEmailsClient;
  calls: StubCall[];
} {
  const calls: StubCall[] = [];
  return {
    calls,
    client: {
      emails: {
        send: async (payload) => {
          calls.push({
            payload: { ...payload },
          });
          return answer();
        },
      },
    },
  };
}

function senderWith(client: ResendEmailsClient, sink = new InMemoryLogSink()): EmailSenderPort {
  return new ResendEmailSender({
    client,
    from: FROM,
    logger: PinoLogger.create({ level: "debug", destination: sink }),
  });
}

describe("resendEmailSender (transactional-email 01)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("sends from EMAIL_FROM with both bodies and returns Resend's message id", async () => {
    const { client, calls } = stubClient(async () => ({
      data: { id: "re_msg_123" },
      error: null,
      headers: null,
    }));

    const sent = await senderWith(client).send(message);

    expect(sent).toEqual({ messageId: "re_msg_123" });
    expect(calls).toEqual([
      {
        payload: {
          from: FROM,
          to: "teacher@school.example",
          subject: "Your sign-up code",
          text: "Your code is 482913.",
          html: "<p>Your code is <b>482913</b>.</p>",
        },
      },
    ]);
  });

  it("turns a Resend error answer into EmailDeliveryFailedError", async () => {
    const { client } = stubClient(async () => ({
      data: null,
      error: { name: "daily_quota_exceeded", message: "Daily quota exceeded", statusCode: 429 },
      headers: null,
    }));

    await expect(senderWith(client).send(message)).rejects.toBeInstanceOf(EmailDeliveryFailedError);
  });

  it("turns a thrown client error (network failure) into EmailDeliveryFailedError", async () => {
    const { client } = stubClient(async () => {
      throw new TypeError("fetch failed");
    });

    await expect(senderWith(client).send(message)).rejects.toBeInstanceOf(EmailDeliveryFailedError);
  });

  it("gives up after 10 s with EmailDeliveryFailedError when Resend does not answer", async () => {
    vi.useFakeTimers();
    const { client } = stubClient(() => new Promise(() => {}));
    const outcome = senderWith(client).send(message).then(
      () => "resolved",
      (error: unknown) => error,
    );

    await vi.advanceTimersByTimeAsync(9_999);
    let settled: unknown = "pending";
    void outcome.then((value) => {
      settled = value;
    });
    await Promise.resolve();
    expect(settled).toBe("pending");

    await vi.advanceTimersByTimeAsync(1);
    expect(await outcome).toBeInstanceOf(EmailDeliveryFailedError);
  });

  it("logs only the message id and outcome, never the recipient, subject or bodies", async () => {
    const sink = new InMemoryLogSink();
    const ok = stubClient(async () => ({
      data: { id: "re_msg_456" },
      error: null,
      headers: null,
    }));
    const refused = stubClient(async () => ({
      data: null,
      error: { name: "validation_error", message: `Invalid \`to\`: ${message.to}`, statusCode: 422 },
      headers: null,
    }));

    await senderWith(ok.client, sink).send(message);
    await senderWith(refused.client, sink).send(message).catch(() => undefined);

    expect(sink.lines().map(({ msg, messageId, outcome, providerError }) => ({
      msg,
      messageId,
      outcome,
      providerError,
    }))).toEqual([
      {
        msg: "email sent",
        messageId: "re_msg_456",
        outcome: "sent",
        providerError: undefined,
      },
      {
        msg: "email not sent",
        messageId: undefined,
        outcome: "failed",
        providerError: "validation_error",
      },
    ]);
    for (const secret of [
      message.to,
      "teacher@",
      message.subject,
      "482913",
    ]) {
      expect(sink.raw).not.toContain(secret);
    }
  });
});
