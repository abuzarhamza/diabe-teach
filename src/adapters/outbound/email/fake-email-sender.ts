import type { EmailMessage, EmailSenderPort, EmailSent } from "../../../application/ports/outbound/email-sender.port.js";
import type { FakeSentEmail } from "./fake-email-sender.types.js";
import { EmailDeliveryFailedError } from "../../../application/errors/email-errors.js";

/**
 * In-memory sender for unit and handler tests: keeps what was sent, and can
 * play a service that is down (`failing = true`) until it recovers.
 */
export class FakeEmailSender implements EmailSenderPort {
  public failing = false;
  readonly #sent: FakeSentEmail[] = [];

  public get sent(): readonly FakeSentEmail[] {
    return this.#sent;
  }

  public async send(message: EmailMessage): Promise<EmailSent> {
    if (this.failing) {
      throw new EmailDeliveryFailedError();
    }
    const messageId = `fake-${this.#sent.length + 1}`;
    this.#sent.push({ ...message, messageId });
    return { messageId };
  }
}
