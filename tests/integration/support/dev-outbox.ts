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

  /** The sign-up code in an email's text ("Your Concept Chain sign-up code is K7PM4RX9."). */
  public static readonly CODE_IN_TEXT = /sign-up code is ([A-Z2-9]{8})\b/;

  /** The code in one email's text, or undefined. */
  public static codeIn(text: string): string | undefined {
    return DevOutbox.CODE_IN_TEXT.exec(text)?.[1];
  }

  /** The password reset code in an email's text ("Your Concept Chain password reset code is K7PM4RX9."). */
  public static readonly RESET_CODE_IN_TEXT = /password reset code is ([A-Z2-9]{8})\b/;

  /** The password reset code in the last reset email sent to `email`; throws when there is none. */
  public static lastPasswordResetCodeFor(email: string): string {
    const code = DevOutbox.messagesTo(email)
      .map(message => DevOutbox.RESET_CODE_IN_TEXT.exec(message.text)?.[1])
      .filter((found): found is string => found !== undefined)
      .at(-1);
    if (!code) {
      throw new Error(`No password reset code was emailed to the scenario's teacher in ${DevOutbox.PATH}.`);
    }
    return code;
  }

  /** The 8-character code in the last message sent to `email`; throws when there is none. */
  public static lastSignUpCodeFor(email: string): string {
    const last = DevOutbox.messagesTo(email).at(-1);
    const code = last
      ? DevOutbox.codeIn(last.text)
      : undefined;
    if (!code) {
      throw new Error(`No sign-up code was emailed to the scenario's teacher in ${DevOutbox.PATH}.`);
    }
    return code;
  }
}
