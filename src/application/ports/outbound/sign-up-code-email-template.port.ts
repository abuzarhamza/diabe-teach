/** What the template needs to write one sign-up code email. */
export interface SignUpCodeEmailInput {
  /** The plain 8-character code, exactly as the teacher types it. */
  readonly code: string;
  /** How many days the code works (the Pending Sign-up's lifetime). */
  readonly validForDays: number;
}

/** The content of one sign-up code email, without its recipient. */
export interface SignUpCodeEmailContent {
  readonly subject: string;
  readonly text: string;
  readonly html: string;
}

/**
 * Outbound port for the words and look of the sign-up code email (ADR-0011).
 * The use cases add the recipient and hand the result to `EmailSenderPort`,
 * so a different template (another language, a new brand) swaps in at one place.
 */
export interface SignUpCodeEmailTemplatePort {
  render: (input: SignUpCodeEmailInput) => SignUpCodeEmailContent;
}
