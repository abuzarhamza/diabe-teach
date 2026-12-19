import type { CreateEmailOptions, CreateEmailResponse } from "resend";
import type { LoggerPort } from "../../../application/ports/outbound/logger.port.js";

/** The one part of the `resend` client the sender uses; tests pass a stub. */
export interface ResendEmailsClient {
  readonly emails: {
    send: (payload: CreateEmailOptions) => Promise<CreateEmailResponse>;
  };
}

export interface ResendEmailSenderOptions {
  readonly client: ResendEmailsClient;
  /** EMAIL_FROM, for example `Concept Chain <no-reply@your-domain>`. */
  readonly from: string;
  readonly logger?: LoggerPort;
  /** How long to wait for Resend; 10 s by default. */
  readonly timeoutMs?: number;
}
