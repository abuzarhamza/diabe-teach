import type { EmailSenderPort, EmailSent } from "../ports/outbound/email-sender.port.js";
import type { LoggerPort } from "../ports/outbound/logger.port.js";
import type { SignUpCodeEmailTemplatePort } from "../ports/outbound/sign-up-code-email-template.port.js";
import type { SignUpCodeEmailDependencies } from "./sign-up-code-email.types.js";
import { PendingSignUp } from "../../domain/pending-sign-up/pending-sign-up.js";
import { EmailDeliveryFailedError } from "../errors/email-errors.js";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Sends the email that carries a sign-up code: the injected template writes
 * its content, this adds the recipient and hands it to the email sender.
 */
export class SignUpCodeEmail {
  /** How long a code works, in whole days (the Pending Sign-up's lifetime). */
  public static readonly VALID_FOR_DAYS = Math.round(PendingSignUp.LIFETIME_MS / MS_PER_DAY);

  readonly #emailSender: EmailSenderPort;
  readonly #template: SignUpCodeEmailTemplatePort;

  public constructor(deps: SignUpCodeEmailDependencies) {
    this.#emailSender = deps.emailSender;
    this.#template = deps.template;
  }

  /**
   * Emails the code. When the email service refuses or does not answer, logs
   * "sign-up code not sent" (with the error code only: never the email, the
   * code or the provider's error) and rethrows, so the caller records no send.
   */
  public async send(to: string, code: string, logger: LoggerPort): Promise<EmailSent> {
    const content = this.#template.render({ code, validForDays: SignUpCodeEmail.VALID_FOR_DAYS });
    try {
      return await this.#emailSender.send({ to, ...content });
    }
    catch (error) {
      if (error instanceof EmailDeliveryFailedError) {
        logger.warn({ errorCode: error.code }, "sign-up code not sent");
      }
      throw error;
    }
  }
}
