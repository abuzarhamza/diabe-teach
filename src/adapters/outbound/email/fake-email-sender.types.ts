import type { EmailMessage, EmailSent } from "../../../application/ports/outbound/email-sender.port.js";

/** A message the fake accepted, with the id it answered. */
export type FakeSentEmail = EmailMessage & EmailSent;
