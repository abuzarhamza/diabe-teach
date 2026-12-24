import type { APIGatewayProxyResult } from "aws-lambda";
import type { AuthenticatedEvent } from "../../../src/adapters/inbound/http/middy/auth.middleware.js";
import type { ProductionDependencies } from "../../../src/app-runtime.types.js";
import { readJsonObjectBody } from "../../../src/adapters/inbound/http/json-object-body.js";
import { createApiHandler } from "../../../src/adapters/inbound/http/middy/api-handler.js";
import { requestLoggerOf } from "../../../src/adapters/inbound/http/request-logger.js";
import { AppRuntime } from "../../../src/app-runtime.js";
import { RequestPasswordResetUseCase } from "../../../src/application/use-cases/request-password-reset.use-case.js";

export type RequestPasswordResetHandlerDependencies = Partial<ProductionDependencies>;

/**
 * POST /api/v1/accounts/password-reset: emails a password reset code to an
 * email with an Instructor Account. Always the same 202, so it never
 * reveals who has an account (ADR-0012).
 */
export function createRequestPasswordResetHandler(dependencies?: RequestPasswordResetHandlerDependencies) {
  const deps = {
    ...AppRuntime.getProductionDependencies(),
    ...dependencies,
  };
  const useCase = new RequestPasswordResetUseCase({
    accountRepo: deps.accountRepo,
    passwordReset: deps.passwordReset,
    codeSource: deps.signUpCodeSource!,
    emailSender: deps.emailSender!,
    clock: deps.clock!,
  });

  const rawHandler = async (
    event: AuthenticatedEvent,
  ): Promise<APIGatewayProxyResult> => {
    const body = readJsonObjectBody(event.body);
    const result = await useCase.execute({ email: body.email }, requestLoggerOf(event));

    return {
      statusCode: 202,
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        status: result.status,
        resendAfterSec: result.resendAfterSec,
      }),
    };
  };

  return createApiHandler(rawHandler, {
    bearerScheme: "none",
    apiKey: deps.apiKey,
    requireApiKey: deps.requireApiKey,
  }, "requestPasswordReset", { humanCheck: deps.humanCheck });
}

export const lambdaHandler = createRequestPasswordResetHandler();
