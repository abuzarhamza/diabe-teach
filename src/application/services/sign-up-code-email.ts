import type { EmailMessage, EmailSenderPort, EmailSent } from "../ports/outbound/email-sender.port.js";
import type { LoggerPort } from "../ports/outbound/logger.port.js";
import { EmailDeliveryFailedError } from "../errors/email-errors.js";

/** The email that carries a sign-up code: the code, how long it works, and what to do if unexpected. */
export class SignUpCodeEmail {
  public static readonly SUBJECT = "Your Concept Chain sign-up code";

  /**
   * Emails the code. When the email service refuses or does not answer, logs
   * "sign-up code not sent" (with the error code only: never the email, the
   * code or the provider's error) and rethrows, so the caller records no send.
   */
  public static async send(
    emailSender: EmailSenderPort,
    to: string,
    code: string,
    logger: LoggerPort,
  ): Promise<EmailSent> {
    try {
      return await emailSender.send(SignUpCodeEmail.compose(to, code));
    }
    catch (error) {
      if (error instanceof EmailDeliveryFailedError) {
        logger.warn({ errorCode: error.code }, "sign-up code not sent");
      }
      throw error;
    }
  }

  public static compose(to: string, code: string): EmailMessage {
    const text = [
      `Your Concept Chain sign-up code is ${code}.`,
      "",
      "Type it on the sign-up page to create your account. It works for 30 days, until you use it.",
      "",
      "If you did not ask for this, ignore this email.",
    ].join("\n");
    const html = [
      `<p>Your Concept Chain sign-up code is <strong style="font-size:1.4em;letter-spacing:0.15em">${code}</strong>.</p>`,
      "<p>Type it on the sign-up page to create your account. It works for 30 days, until you use it.</p>",
      "<p>If you did not ask for this, ignore this email.</p>",
    ].join("\n");
    return {
      to,
      subject: SignUpCodeEmail.SUBJECT,
      text,
      html,
    };
  }
}
