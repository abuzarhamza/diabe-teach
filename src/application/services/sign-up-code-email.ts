import type { EmailMessage } from "../ports/outbound/email-sender.port.js";

/** The email that carries a sign-up code: the code, how long it works, and what to do if unexpected. */
export class SignUpCodeEmail {
  public static readonly SUBJECT = "Your Concept Chain sign-up code";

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
