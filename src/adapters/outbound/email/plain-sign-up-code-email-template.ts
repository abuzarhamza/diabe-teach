import type {
  SignUpCodeEmailContent,
  SignUpCodeEmailInput,
  SignUpCodeEmailTemplatePort,
} from "../../../application/ports/outbound/sign-up-code-email-template.port.js";

/**
 * The plain sign-up code email: one sentence with the code, how long it
 * works, and what to do if unexpected. The text keeps "sign-up code is
 * XXXXXXXX", which the BDD teacher journey reads from the dev outbox.
 */
export class PlainSignUpCodeEmailTemplate implements SignUpCodeEmailTemplatePort {
  public static readonly SUBJECT = "Your Concept Chain sign-up code";

  public render(input: SignUpCodeEmailInput): SignUpCodeEmailContent {
    const { code, validForDays } = input;
    const works = `Type it on the sign-up page to create your account. It works for ${validForDays} days, until you use it.`;
    const text = [
      `Your Concept Chain sign-up code is ${code}.`,
      "",
      works,
      "",
      "If you did not ask for this, ignore this email.",
    ].join("\n");
    const html = [
      `<p>Your Concept Chain sign-up code is <strong style="font-size:1.4em;letter-spacing:0.15em">${code}</strong>.</p>`,
      `<p>${works}</p>`,
      "<p>If you did not ask for this, ignore this email.</p>",
    ].join("\n");
    return {
      subject: PlainSignUpCodeEmailTemplate.SUBJECT,
      text,
      html,
    };
  }
}
