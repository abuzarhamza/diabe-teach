import type { APIGatewayProxyResult } from "aws-lambda";
import type { AuthenticatedEvent } from "../../../src/adapters/inbound/http/middy/auth.middleware.js";
import type { ProductionDependencies } from "../../../src/app-runtime.types.js";
import { readJsonObjectBody } from "../../../src/adapters/inbound/http/json-object-body.js";
import { createApiHandler } from "../../../src/adapters/inbound/http/middy/api-handler.js";
import { requestLoggerOf } from "../../../src/adapters/inbound/http/request-logger.js";
import { AppRuntime } from "../../../src/app-runtime.js";
import { StartSignUpUseCase } from "../../../src/application/use-cases/start-sign-up.use-case.js";

export type SignUpHandlerDependencies = Partial<ProductionDependencies>;

/**
 * POST /api/v1/accounts/sign-up: stores a Pending Sign-up and emails its
 * 8-character code (ADR-0011). No account and no Account Token until verify.
 */
export function createSignUpHandler(dependencies?: SignUpHandlerDependencies) {
  const deps = {
    ...AppRuntime.getProductionDependencies(),
    ...dependencies,
  };
  const useCase = new StartSignUpUseCase({
    accountRepo: deps.accountRepo,
    pendingSignUpRepo: deps.pendingSignUpRepo!,
    passwordHasher: deps.passwordHasher!,
    signUpCodeSource: deps.signUpCodeSource!,
    signUpCodeCipher: deps.signUpCodeCipher!,
    emailSender: deps.emailSender!,
    signUpCodeEmailTemplate: deps.signUpCodeEmailTemplate!,
    clock: deps.clock!,
  });

  const rawHandler = async (
    event: AuthenticatedEvent,
  ): Promise<APIGatewayProxyResult> => {
    const body = readJsonObjectBody(event.body);
    const result = await useCase.execute({
      email: body.email,
      password: body.password,
    }, requestLoggerOf(event));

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
  }, "signUpInstructor");
}

export const lambdaHandler = createSignUpHandler();
