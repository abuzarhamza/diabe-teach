/**
 * Removes the `user:pass@` (or `user@`) part of any `postgres://` or
 * `postgresql://` connection string inside a piece of text, such as a driver
 * error message, so the text can be logged. The twin of
 * `MongoCredentialStripper`: host, database and options stay.
 */
export class PostgresCredentialStripper {
  // The userinfo ends at the last `@` before the host; `/` and whitespace end
  // the authority, so the match never runs into later text.
  static readonly #CREDENTIALS = /(postgres(?:ql)?:\/\/)[^\s/]+@/gi;

  public static strip(text: string): string {
    return text.replace(PostgresCredentialStripper.#CREDENTIALS, "$1");
  }
}
