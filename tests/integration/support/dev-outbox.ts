import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Reads the local outbox that `netlify dev` writes instead of sending email
 * (`OutboxEmailSender`, `.netlify/dev-outbox.jsonl`, one JSON line per
 * message), so BDD can type the sign-up code a teacher would read.
 */
export class DevOutbox {
  /** The dev server runs from the repo root, as does cucumber. */
  public static readonly PATH = join(process.cwd(), ".netlify/dev-outbox.jsonl");

  /** Every message sent to `email` (compared trimmed and lower-cased), oldest first. */
  public static messagesTo(email: string): ReadonlyArray<{ readonly to: string; readonly text: string }> {
    if (!existsSync(DevOutbox.PATH)) {
      return [];
    }
    const wanted = email.trim().toLowerCase();
    return readFileSync(DevOutbox.PATH, "utf8")
      .split("\n")
      .filter(line => line.trim().length > 0)
      .map(line => JSON.parse(line) as { to: string; text: string })
      .filter(message => message.to === wanted);
  }

  /** The 8-digit code in the last message sent to `email`; throws when there is none. */
  public static lastSignUpCodeFor(email: string): string {
    const last = DevOutbox.messagesTo(email).at(-1);
    const code = last
      ? /\b(\d{8})\b/.exec(last.text)?.[1]
      : undefined;
    if (!code) {
      throw new Error(`No sign-up code was emailed to the scenario's teacher in ${DevOutbox.PATH}.`);
    }
    return code;
  }
}
