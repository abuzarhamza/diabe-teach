import type { APIGatewayProxyResult } from "aws-lambda";
import type { AuthenticatedEvent } from "../../../src/adapters/inbound/http/middy/auth.middleware.js";
import type { ProductionDependencies } from "../../../src/app-runtime.types.js";
import { readJsonObjectBody } from "../../../src/adapters/inbound/http/json-object-body.js";
import { createApiHandler } from "../../../src/adapters/inbound/http/middy/api-handler.js";
import { requestLoggerOf } from "../../../src/adapters/inbound/http/request-logger.js";
import { AppRuntime } from "../../../src/app-runtime.js";
import { ConfirmPasswordResetUseCase } from "../../../src/application/use-cases/confirm-password-reset.use-case.js";

export type ConfirmPasswordResetHandlerDependencies = Partial<ProductionDependencies>;

/**
 * POST /api/v1/accounts/password-reset/confirm: the right emailed code and a
 * new password change the password and sign the teacher in (ADR-0012).
 */
export function createConfirmPasswordResetHandler(dependencies?: ConfirmPasswordResetHandlerDependencies) {
  const deps = {
    ...AppRuntime.getProductionDependencies(),
    ...dependencies,
  };
  const useCase = new ConfirmPasswordResetUseCase({
    accountRepo: deps.accountRepo,
    passwordReset: deps.passwordReset,
    passwordHasher: deps.passwordHasher!,
    accountTokenSigner: deps.accountTokenSigner!,
    emailSender: deps.emailSender!,
    clock: deps.clock!,
  });

  const rawHandler = async (
    event: AuthenticatedEvent,
  ): Promise<APIGatewayProxyResult> => {
    const body = readJsonObjectBody(event.body);
    const result = await useCase.execute({
      email: body.email,
      code: body.code,
      newPassword: body.newPassword,
    }, requestLoggerOf(event));

    return {
      statusCode: 200,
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
  }, "confirmPasswordReset");
}

export const lambdaHandler = createConfirmPasswordResetHandler();
