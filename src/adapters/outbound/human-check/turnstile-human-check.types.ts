/** The part of `fetch` the Turnstile check uses; tests pass a stub. */
export type SiteverifyFetch = (url: string, init: {
  method: "POST";
  headers: Record<string, string>;
  body: string;
  signal: AbortSignal;
}) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

export interface TurnstileHumanCheckOptions {
  /** TURNSTILE_SECRET_KEY. */
  readonly secretKey: string;
  /** Defaults to the global `fetch`. */
  readonly fetch?: SiteverifyFetch;
  /** Defaults to TURNSTILE_TIMEOUT_MS. */
  readonly timeoutMs?: number;
}
