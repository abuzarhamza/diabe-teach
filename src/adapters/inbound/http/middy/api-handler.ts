import type { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import type { HumanCheckPort } from "../../../../application/ports/outbound/human-check.port.js";
import type { ApiOperationId } from "../request-schemas.generated.js";
import type { AuthMiddlewareOptions } from "./auth.middleware.js";
import middy from "@middy/core";
import { authMiddleware } from "./auth.middleware.js";
import { domainErrorMiddleware } from "./domain-error.middleware.js";
import { humanCheckMiddleware } from "./human-check.middleware.js";
import { jsonObjectBodyMiddleware } from "./json-object-body.middleware.js";
import { requestBodySchemaMiddleware } from "./request-body-schema.middleware.js";
import { requestSizeLimitMiddleware } from "./request-size-limit.middleware.js";
import { unexpectedErrorMiddleware } from "./unexpected-error.middleware.js";

/**
 * The one middleware chain every `/api/v1` route uses. `before` steps run in
 * order, `onError` steps in reverse:
 *
 * 1. `authMiddleware`: x-api-key and bearer token. A route with
 *    `tokenRequired` refuses a missing token here, so a caller without a
 *    valid token gets 401 whatever its body.
 * 2. `requestSizeLimitMiddleware`: a raw body over 256 KB (bytes, not
 *    characters) is 413 `PAYLOAD_TOO_LARGE`, before anything parses it.
 * 3. `jsonObjectBodyMiddleware`: `@middy/http-json-body-parser`, then "must
 *    be a JSON object". Anything else is 400 `INVALID_REQUEST_BODY`.
 * 4. `requestBodySchemaMiddleware`: the body against the request schema of
 *    the route's `operationId`, generated from docs/api/openapi.yaml. A
 *    missing field, wrong type or unknown enum value is 400
 *    `INVALID_REQUEST_BODY` naming the field. Skipped for operations with no
 *    request body.
 * 5. `humanCheckMiddleware`, only on routes that pass `humanCheck` (sign-up,
 *    sign-in, resend) and only when the site's bot check is on: the
 *    `cf-turnstile-response` token, checked with Cloudflare. 400
 *    `HUMAN_CHECK_FAILED` or 503 `HUMAN_CHECK_UNAVAILABLE`.
 * 6. `domainErrorMiddleware` (onError): DomainError to its status code.
 * 7. `unexpectedErrorMiddleware` (onError, last): anything else is a generic
 *    500; the stack is only logged.
 *
 * Every route passes the OpenAPI `operationId` it implements, so a new
 * route's body is validated without extra work.
 */
export interface ApiHandlerOptions {
  /** The bot check; undefined when the site has none (no TURNSTILE_SECRET_KEY) or the route takes none. */
  readonly humanCheck?: HumanCheckPort;
}

export function createApiHandler<TEvent extends APIGatewayProxyEvent>(
  rawHandler: (event: TEvent) => Promise<APIGatewayProxyResult>,
  authOptions: AuthMiddlewareOptions,
  operationId: ApiOperationId,
  options?: ApiHandlerOptions,
) {
  const handler = middy(rawHandler)
    .use(unexpectedErrorMiddleware())
    .use(domainErrorMiddleware())
    .use(authMiddleware(authOptions))
    .use(requestSizeLimitMiddleware())
    .use(jsonObjectBodyMiddleware())
    .use(requestBodySchemaMiddleware(operationId));
  return options?.humanCheck
    ? handler.use(humanCheckMiddleware(options.humanCheck))
    : handler;
}
