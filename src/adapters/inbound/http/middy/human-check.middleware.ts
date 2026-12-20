import type { MiddlewareObj } from "@middy/core";
import type { HumanCheckPort } from "../../../../application/ports/outbound/human-check.port.js";
import { HumanCheckFailedError, HumanCheckUnavailableError } from "../../../../application/errors/human-check-errors.js";
import { requestLoggerOf } from "../request-logger.js";

/** The body field Cloudflare Turnstile's widget names its token. */
export const HUMAN_CHECK_FIELD = "cf-turnstile-response";

/**
 * The bot check on Teacher sign in, Create account and Send the code again
 * (teacher-bot-check spec). Runs after the schema step, so a malformed body
 * never costs a call to Cloudflare, and before the use case, so a refused
 * request hashes no password, reads no database and sends no email.
 *
 * Takes `cf-turnstile-response` out of the body (the use case never sees it)
 * and asks the port. No token or a refused one is 400 HUMAN_CHECK_FAILED; a
 * provider that cannot answer is 503 HUMAN_CHECK_UNAVAILABLE. Logs the outcome
 * and the provider's codes, never the token.
 */
export function humanCheckMiddleware(humanCheck: HumanCheckPort): MiddlewareObj<any, any> {
  return {
    before: async (request) => {
      const { event } = request;
      const body = (event.body ?? {}) as Record<string, unknown>;
      const token = body[HUMAN_CHECK_FIELD];
      delete body[HUMAN_CHECK_FIELD];

      const remoteIp: unknown = event.requestContext?.identity?.sourceIp;
      const verdict = typeof token === "string" && token.length > 0
        ? await humanCheck.verify({
            token,
            ...(typeof remoteIp === "string" && remoteIp.length > 0
              ? { remoteIp }
              : {}),
          })
        : {
            outcome: "failed" as const,
            reasons: ["missing-input-response"],
          };

      if (verdict.outcome === "passed")
        return;
      requestLoggerOf(event).warn({ outcome: verdict.outcome, reasons: verdict.reasons }, "human check refused");
      throw verdict.outcome === "unavailable"
        ? new HumanCheckUnavailableError()
        : new HumanCheckFailedError();
    },
  };
}
