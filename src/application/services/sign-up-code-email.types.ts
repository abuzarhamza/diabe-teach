import type { EmailSenderPort } from "../ports/outbound/email-sender.port.js";
import type { SignUpCodeEmailTemplatePort } from "../ports/outbound/sign-up-code-email-template.port.js";

export interface SignUpCodeEmailDependencies {
  readonly emailSender: EmailSenderPort;
  readonly template: SignUpCodeEmailTemplatePort;
}
