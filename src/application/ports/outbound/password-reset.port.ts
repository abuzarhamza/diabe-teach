import type { PasswordResetRepositoryPort } from "./persistence/password-reset-repository.port.js";

/**
 * Scrambles password reset codes with a key derived from SIGN_UP_CODE_SECRET
 * under its own label, so a sign-up code hash never works as a reset code.
 * Only a hash: asking again makes a new code, so none is ever re-sent.
 */
export interface PasswordResetCodeHasherPort {
  hash: (code: string) => string;
  /** True when `code` is the one `hash` was made from; compared in constant time. */
  matches: (code: string, hash: string) => boolean;
}

/** What the template needs to write the reset code email. */
export interface PasswordResetCodeEmailInput {
  /** The plain 8-character code, exactly as the teacher types it. */
  readonly code: string;
  /** How many days the code works (the Password Reset's lifetime). */
  readonly validForDays: number;
}

/** The content of one email, without its recipient. */
export interface PasswordResetEmailContent {
  readonly subject: string;
  readonly text: string;
  readonly html: string;
}

/**
 * Outbound port for the words and look of the two password reset emails:
 * the code, and the notice that the password was changed.
 */
export interface PasswordResetEmailTemplatePort {
  renderCode: (input: PasswordResetCodeEmailInput) => PasswordResetEmailContent;
  renderPasswordChanged: (input: { readonly changedAt: Date }) => PasswordResetEmailContent;
}

/**
 * Everything password reset needs beyond the account store and email
 * sender. AppRuntime provides it only when the site can send email and has
 * SIGN_UP_CODE_SECRET; when it is absent both reset routes answer 503
 * PASSWORD_RESET_UNAVAILABLE.
 */
export interface PasswordResetServices {
  readonly repo: PasswordResetRepositoryPort;
  readonly codeHasher: PasswordResetCodeHasherPort;
  readonly emailTemplate: PasswordResetEmailTemplatePort;
}
