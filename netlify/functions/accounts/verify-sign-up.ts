import type { APIGatewayProxyResult } from "aws-lambda";
import type { AuthenticatedEvent } from "../../../src/adapters/inbound/http/middy/auth.middleware.js";
import type { ProductionDependencies } from "../../../src/app-runtime.types.js";
import { readJsonObjectBody } from "../../../src/adapters/inbound/http/json-object-body.js";
import { createApiHandler } from "../../../src/adapters/inbound/http/middy/api-handler.js";
import { requestLoggerOf } from "../../../src/adapters/inbound/http/request-logger.js";
import { AppRuntime } from "../../../src/app-runtime.js";
import { VerifySignUpUseCase } from "../../../src/application/use-cases/verify-sign-up.use-case.js";

export type VerifySignUpHandlerDependencies = Partial<ProductionDependencies>;

/**
 * POST /api/v1/accounts/sign-up/verify: the right emailed code creates the
 * Instructor Account and signs it in (ADR-0011).
 */
export function createVerifySignUpHandler(dependencies?: VerifySignUpHandlerDependencies) {
  const deps = {
    ...AppRuntime.getProductionDependencies(),
    ...dependencies,
  };
  const useCase = new VerifySignUpUseCase({
    accountRepo: deps.accountRepo,
    pendingSignUpRepo: deps.pendingSignUpRepo!,
    signUpCodeCipher: deps.signUpCodeCipher!,
    accountTokenSigner: deps.accountTokenSigner!,
    idGenerator: deps.idGenerator!,
    clock: deps.clock!,
  });

  const rawHandler = async (
    event: AuthenticatedEvent,
  ): Promise<APIGatewayProxyResult> => {
    const body = readJsonObjectBody(event.body);
    const result = await useCase.execute({
      email: body.email,
      code: body.code,
    }, requestLoggerOf(event));

    return {
      statusCode: 201,
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        accountId: result.accountId,
        email: result.email,
        accountToken: result.accountToken,
        expiresAt: result.expiresAt.toISOString(),
      }),
    };
  };

  return createApiHandler(rawHandler, {
    bearerScheme: "none",
    apiKey: deps.apiKey,
    requireApiKey: deps.requireApiKey,
  }, "verifySignUp");
}

export const lambdaHandler = createVerifySignUpHandler();
