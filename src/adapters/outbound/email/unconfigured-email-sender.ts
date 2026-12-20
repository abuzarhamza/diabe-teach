import type { EmailSenderPort, EmailSent } from "../../../application/ports/outbound/email-sender.port.js";
import { EmailNotConfiguredError } from "../../../application/errors/email-errors.js";

/**
 * The sender of a deployed site with no `EMAIL_PROVIDER`: every send rejects
 * with `EmailNotConfiguredError`, so email-dependent use cases fail closed
 * instead of pretending to send.
 */
export class UnconfiguredEmailSender implements EmailSenderPort {
  public async send(): Promise<EmailSent> {
    throw new EmailNotConfiguredError();
  }
}
