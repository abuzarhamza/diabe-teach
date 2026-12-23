import type { APIGatewayProxyResult } from "aws-lambda";
import type { AuthenticatedEvent } from "../../../src/adapters/inbound/http/middy/auth.middleware.js";
import type { ProductionDependencies } from "../../../src/app-runtime.types.js";
import { readJsonObjectBody } from "../../../src/adapters/inbound/http/json-object-body.js";
import { createApiHandler } from "../../../src/adapters/inbound/http/middy/api-handler.js";
import { requestLoggerOf } from "../../../src/adapters/inbound/http/request-logger.js";
import { AppRuntime } from "../../../src/app-runtime.js";
import { ResendSignUpCodeUseCase } from "../../../src/application/use-cases/resend-sign-up-code.use-case.js";

export type ResendSignUpCodeHandlerDependencies = Partial<ProductionDependencies>;

/**
 * POST /api/v1/accounts/sign-up/resend: emails the same sign-up code again,
 * at most once a minute and five times an hour (ADR-0011).
 */
export function createResendSignUpCodeHandler(dependencies?: ResendSignUpCodeHandlerDependencies) {
  const deps = {
    ...AppRuntime.getProductionDependencies(),
    ...dependencies,
  };
  const useCase = new ResendSignUpCodeUseCase({
    pendingSignUpRepo: deps.pendingSignUpRepo!,
    signUpCodeCipher: deps.signUpCodeCipher!,
    emailSender: deps.emailSender!,
    signUpCodeEmailTemplate: deps.signUpCodeEmailTemplate!,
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
  }, "resendSignUpCode", { humanCheck: deps.humanCheck });
}

export const lambdaHandler = createResendSignUpCodeHandler();
