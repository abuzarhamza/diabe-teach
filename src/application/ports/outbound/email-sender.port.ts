/** One transactional email: a recipient, a subject, and both a plain-text and an HTML body. */
export interface EmailMessage {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
  readonly html: string;
}

/** What a sender answers once the provider has accepted the message. */
export interface EmailSent {
  /** The provider's id for the message; callers store it. */
  readonly messageId: string;
}

/**
 * Outbound port for sending transactional email (Resend when deployed, a local
 * outbox file under netlify dev, in memory in tests). Any failure, including a
 * site with no email configured, rejects with `EmailDeliveryFailedError`.
 */
export interface EmailSenderPort {
  send: (message: EmailMessage) => Promise<EmailSent>;
}
