import type { EmailSenderPort } from "../../src/application/ports/outbound/email-sender.port.js";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { OutboxEmailSender } from "../../src/adapters/outbound/email/outbox-email-sender.js";
import { EmailDeliveryFailedError } from "../../src/application/errors/email-errors.js";

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function outboxPath(): string {
  const dir = mkdtempSync(join(tmpdir(), "diabe-teach-outbox-"));
  tempDirs.push(dir);
  return join(dir, ".netlify", "dev-outbox.jsonl");
}

describe("outboxEmailSender (transactional-email 01)", () => {
  it("appends one JSON line per message, creating the folder, and returns each line's message id", async () => {
    const filePath = outboxPath();
    const sender: EmailSenderPort = new OutboxEmailSender({ filePath });

    const first = await sender.send({
      to: "first@school.example",
      subject: "Your sign-up code",
      text: "Your code is 111111.",
      html: "<p>111111</p>",
    });
    const second = await sender.send({
      to: "second@school.example",
      subject: "Your sign-up code",
      text: "Your code is 222222.",
      html: "<p>222222</p>",
    });

    const lines = readFileSync(filePath, "utf8").trimEnd().split("\n").map(line => JSON.parse(line) as Record<string, unknown>);
    expect(lines).toEqual([
      expect.objectContaining({
        messageId: first.messageId,
        to: "first@school.example",
        subject: "Your sign-up code",
        text: "Your code is 111111.",
        html: "<p>111111</p>",
      }),
      expect.objectContaining({
        messageId: second.messageId,
        to: "second@school.example",
        text: "Your code is 222222.",
      }),
    ]);
    expect(first.messageId).toMatch(/^outbox-/);
    expect(second.messageId).not.toBe(first.messageId);
  });

  it("reports a file it cannot write as EmailDeliveryFailedError, like any other sender", async () => {
    const dir = mkdtempSync(join(tmpdir(), "diabe-teach-outbox-"));
    tempDirs.push(dir);
    writeFileSync(join(dir, "not-a-folder"), "");
    const sender = new OutboxEmailSender({
      filePath: join(dir, "not-a-folder", "dev-outbox.jsonl"),
    });

    await expect(sender.send({
      to: "a@school.example",
      subject: "s",
      text: "t",
      html: "<p>h</p>",
    }))
      .rejects
      .toBeInstanceOf(EmailDeliveryFailedError);
  });
});
