/**
 * Rewrites `sslmode=prefer`, `require` or `verify-ca` in a `postgres://`
 * connection string to `sslmode=verify-full`.
 *
 * pg 8 already treats those three modes as `verify-full` (check the
 * certificate and the host name) and warns on every cold start that pg 9 will
 * give them the weaker libpq meaning. Naming `verify-full` keeps today's
 * protection after that upgrade and silences the warning. Hosted URLs such as
 * Neon's carry `sslmode=require`; any other mode, or none (a local server),
 * is left alone. A string that is not a URL is returned as it is.
 */
export class PostgresSslModePinner {
  static readonly #ALIASES_OF_VERIFY_FULL = new Set(["prefer", "require", "verify-ca"]);

  public static pin(connectionString: string): string {
    let url: URL;
    try {
      url = new URL(connectionString);
    }
    catch {
      return connectionString;
    }
    const mode = url.searchParams.get("sslmode");
    if (mode === null || !PostgresSslModePinner.#ALIASES_OF_VERIFY_FULL.has(mode.toLowerCase()))
      return connectionString;
    url.searchParams.set("sslmode", "verify-full");
    return url.href;
  }
}
