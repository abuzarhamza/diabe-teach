import { describe, expect, it } from "vitest";
import { FakeEmailSender } from "../../src/adapters/outbound/email/fake-email-sender.js";
import { EmailDeliveryFailedError } from "../../src/application/errors/email-errors.js";

const message = {
  to: "teacher@school.example",
  subject: "Your sign-up code",
  text: "Your code is 482913.",
  html: "<p>482913</p>",
};

describe("fakeEmailSender (transactional-email 01)", () => {
  it("keeps every sent message in memory with the message id it returned", async () => {
    const sender = new FakeEmailSender();

    const first = await sender.send(message);
    const second = await sender.send({ ...message, to: "other@school.example" });

    expect(first.messageId).not.toBe(second.messageId);
    expect(sender.sent).toEqual([
      { ...message, messageId: first.messageId },
      { ...message, to: "other@school.example", messageId: second.messageId },
    ]);
  });

  it("can play an email service that is down, then recovers", async () => {
    const sender = new FakeEmailSender();

    sender.failing = true;
    await expect(sender.send(message)).rejects.toBeInstanceOf(EmailDeliveryFailedError);
    sender.failing = false;
    await sender.send(message);

    expect(sender.sent).toHaveLength(1);
  });
});
