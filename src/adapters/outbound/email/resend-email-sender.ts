import type { EmailMessage, EmailSenderPort, EmailSent } from "../../../application/ports/outbound/email-sender.port.js";
import type { LoggerPort } from "../../../application/ports/outbound/logger.port.js";
import type { ResendEmailsClient, ResendEmailSenderOptions } from "./resend-email-sender.types.js";
import { EmailDeliveryFailedError } from "../../../application/errors/email-errors.js";
import { SilentLogger } from "../../../application/services/silent-logger.js";

/** Resend gets this long to accept a message before the send counts as failed. */
export const RESEND_TIMEOUT_MS = 10_000;

type ResendResponse = Awaited<ReturnType<ResendEmailsClient["emails"]["send"]>>;

class ResendTimeoutError extends Error {}

/**
 * Sends through Resend (the `resend` npm package, ADR-0005). Every failure
 * (an error answer, a thrown request, no answer within 10 s) becomes
 * `EmailDeliveryFailedError`. Logs carry only the message id and the outcome,
 * plus Resend's error name on failure: never the recipient, subject or bodies.
 */
export class ResendEmailSender implements EmailSenderPort {
  readonly #client: ResendEmailsClient;
  readonly #from: string;
  readonly #timeoutMs: number;
  readonly #logger: LoggerPort;

  public constructor(options: ResendEmailSenderOptions) {
    this.#client = options.client;
    this.#from = options.from;
    this.#timeoutMs = options.timeoutMs ?? RESEND_TIMEOUT_MS;
    this.#logger = options.logger ?? new SilentLogger();
  }

  public async send(message: EmailMessage): Promise<EmailSent> {
    let response: ResendResponse;
    try {
      response = await this.#withTimeout(this.#client.emails.send({
        from: this.#from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      }));
    }
    catch (error) {
      throw this.#failed(error instanceof ResendTimeoutError
        ? "timeout"
        : "request_failed", error);
    }
    if (response.error !== null) {
      throw this.#failed(response.error.name, response.error);
    }
    this.#logger.info({ messageId: response.data.id, outcome: "sent" }, "email sent");
    return { messageId: response.data.id };
  }

  #failed(providerError: string, cause: unknown): EmailDeliveryFailedError {
    this.#logger.warn({ outcome: "failed", providerError }, "email not sent");
    return new EmailDeliveryFailedError(undefined, { cause });
  }

  /** Rejects once the timeout passes; the timer is always cleared. */
  async #withTimeout<T>(pending: Promise<T>): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(
        () => reject(new ResendTimeoutError(`Resend did not answer within ${this.#timeoutMs} ms`)),
        this.#timeoutMs,
      );
    });
    try {
      return await Promise.race([pending, timeout]);
    }
    finally {
      clearTimeout(timer);
    }
  }
}
