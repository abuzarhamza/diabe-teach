import type { HumanCheckPort, HumanCheckRequest, HumanCheckVerdict } from "../../../application/ports/outbound/human-check.port.js";
import type { SiteverifyFetch, TurnstileHumanCheckOptions } from "./turnstile-human-check.types.js";

export const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** Cloudflare gets this long to answer before the check counts as unavailable. */
export const TURNSTILE_TIMEOUT_MS = 10_000;

/** Cloudflare's own limit on a token's length; a longer one is refused without asking. */
export const MAX_TURNSTILE_TOKEN_LENGTH = 2048;

/** Cloudflare's code for a failure on its side: not the caller's fault. */
const CLOUDFLARE_INTERNAL_ERROR = "internal-error";

/** Keeps only short, plain codes from Cloudflare's answer, so logs never carry odd text. */
function errorCodesOf(body: Record<string, unknown>): string[] {
  const codes = body["error-codes"];
  if (!Array.isArray(codes))
    return [];
  return codes
    .filter((code): code is string => typeof code === "string" && /^[\w-]{1,64}$/.test(code))
    .slice(0, 5);
}

/**
 * Cloudflare Turnstile server-side check (Siteverify). The widget alone
 * protects nothing: each token is checked here once, and Cloudflare refuses a
 * second use or one older than 300 seconds. Uses the platform `fetch`; there
 * is no official Node client, and the call is one JSON POST.
 */
export class TurnstileHumanCheck implements HumanCheckPort {
  readonly #secretKey: string;
  readonly #fetch: SiteverifyFetch;
  readonly #timeoutMs: number;

  public constructor(options: TurnstileHumanCheckOptions) {
    this.#secretKey = options.secretKey;
    this.#fetch = options.fetch ?? (globalThis.fetch as unknown as SiteverifyFetch);
    this.#timeoutMs = options.timeoutMs ?? TURNSTILE_TIMEOUT_MS;
  }

  public async verify(request: HumanCheckRequest): Promise<HumanCheckVerdict> {
    if (request.token.length === 0) {
      return {
        outcome: "failed",
        reasons: ["missing-input-response"],
      };
    }
    if (request.token.length > MAX_TURNSTILE_TOKEN_LENGTH) {
      return {
        outcome: "failed",
        reasons: ["token-too-long"],
      };
    }

    let body: unknown;
    try {
      const response = await this.#fetch(SITEVERIFY_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          secret: this.#secretKey,
          response: request.token,
          ...(request.remoteIp
            ? { remoteip: request.remoteIp }
            : {}),
        }),
        signal: AbortSignal.timeout(this.#timeoutMs),
      });
      if (!response.ok) {
        return {
          outcome: "unavailable",
          reasons: [`http-${response.status}`],
        };
      }
      body = await response.json();
    }
    catch (error) {
      const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
      return {
        outcome: "unavailable",
        reasons: [
          timedOut
            ? "timeout"
            : "request-failed",
        ],
      };
    }

    if (typeof body !== "object" || body === null) {
      return {
        outcome: "unavailable",
        reasons: ["unreadable-answer"],
      };
    }
    const answer = body as Record<string, unknown>;
    if (answer.success === true)
      return { outcome: "passed" };
    const reasons = errorCodesOf(answer);
    if (reasons.includes(CLOUDFLARE_INTERNAL_ERROR))
      return { outcome: "unavailable", reasons };
    return { outcome: "failed", reasons };
  }
}
