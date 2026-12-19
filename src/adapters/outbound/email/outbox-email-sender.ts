import type { EmailMessage, EmailSenderPort, EmailSent } from "../../../application/ports/outbound/email-sender.port.js";
import type { OutboxEmailSenderOptions } from "./outbox-email-sender.types.js";
import { randomUUID } from "node:crypto";
import { appendFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { EmailDeliveryFailedError } from "../../../application/errors/email-errors.js";

/** Where `netlify dev` puts sent messages; `.netlify/` is git-ignored. */
export const DEV_OUTBOX_PATH = ".netlify/dev-outbox.jsonl";

/**
 * Never sends: appends each message as one JSON line to a local file, so
 * `netlify dev` needs no email account and BDD can read codes and links back.
 * The file holds recipients and bodies, which is why it stays git-ignored.
 */
export class OutboxEmailSender implements EmailSenderPort {
  readonly #filePath: string;

  public constructor(options: OutboxEmailSenderOptions) {
    this.#filePath = options.filePath;
  }

  public async send(message: EmailMessage): Promise<EmailSent> {
    const messageId = `outbox-${randomUUID()}`;
    const line = JSON.stringify({
      messageId,
      sentAt: new Date().toISOString(),
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
    try {
      await mkdir(dirname(this.#filePath), { recursive: true });
      await appendFile(this.#filePath, `${line}\n`, "utf8");
    }
    catch (error) {
      throw new EmailDeliveryFailedError(undefined, { cause: error });
    }
    return { messageId };
  }
}
