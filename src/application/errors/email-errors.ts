import { DomainError } from "../../domain/errors/domain-errors.js";

/**
 * An email could not be handed to the provider: it refused, failed, or did
 * not answer in time. Domain-neutral, so every email-sending use case reports
 * failure the same way. The message is safe to show; the provider's own error
 * stays in `cause` and is never sent to the client.
 */
export class EmailDeliveryFailedError extends DomainError {
  public readonly code: string = "EMAIL_NOT_SENT";

  public constructor(
    message = "The email could not be sent. Try again later.",
    options?: { readonly cause?: unknown },
  ) {
    super(message);
    if (options?.cause !== undefined) {
      this.cause = options.cause;
    }
  }
}

/**
 * A deployed site has no email provider configured (no `EMAIL_PROVIDER`), so
 * email-dependent actions fail closed instead of pretending to send.
 */
export class EmailNotConfiguredError extends EmailDeliveryFailedError {
  public constructor() {
    super(
      "Email is not configured on this site: set EMAIL_PROVIDER (for example \"resend\") with its settings.",
    );
  }
}
