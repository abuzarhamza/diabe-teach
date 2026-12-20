/** What the request offers as proof a person is there. */
export interface HumanCheckRequest {
  /** The widget's token (Cloudflare Turnstile's `cf-turnstile-response`). */
  readonly token: string;
  /** The caller's IP address, when known; passed on to the provider. */
  readonly remoteIp?: string;
}

/**
 * The provider's answer. `reasons` are the provider's short error codes (or
 * our own), safe to log; never the token.
 * - `passed`: a person, go on.
 * - `failed`: the token is missing, used, expired or refused: 400.
 * - `unavailable`: the provider could not answer: 503, try again later.
 */
export type HumanCheckVerdict
  = | { readonly outcome: "passed" }
    | { readonly outcome: "failed"; readonly reasons: readonly string[] }
    | { readonly outcome: "unavailable"; readonly reasons: readonly string[] };

/**
 * Outbound port for the bot check on Teacher sign in, Create account and
 * Send the code again (Cloudflare Turnstile when `TURNSTILE_SECRET_KEY` is
 * set; absent otherwise, and the routes skip the check). Never rejects: every
 * failure is a verdict.
 */
export interface HumanCheckPort {
  verify: (request: HumanCheckRequest) => Promise<HumanCheckVerdict>;
}
