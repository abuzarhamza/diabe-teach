import type { APIGatewayProxyResult } from "aws-lambda";
import type { AuthenticatedEvent } from "../../../src/adapters/inbound/http/middy/auth.middleware.js";
import type { ProductionDependencies } from "../../../src/app-runtime.types.js";
import { readJsonObjectBody } from "../../../src/adapters/inbound/http/json-object-body.js";
import { createApiHandler } from "../../../src/adapters/inbound/http/middy/api-handler.js";
import { requestLoggerOf } from "../../../src/adapters/inbound/http/request-logger.js";
import { AppRuntime } from "../../../src/app-runtime.js";
import { SignUpWithoutVerificationUseCase } from "../../../src/application/use-cases/sign-up-without-verification.use-case.js";
import { StartSignUpUseCase } from "../../../src/application/use-cases/start-sign-up.use-case.js";

export type SignUpHandlerDependencies = Partial<ProductionDependencies>;

const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8" };

/**
 * POST /api/v1/accounts/sign-up. SIGN_UP_EMAIL_VERIFICATION picks the use
 * case: `on` (the default) stores a Pending Sign-up and emails its
 * 8-character code, 202 (ADR-0011); `off` creates the Instructor Account at
 * once, 201 with the account and Account Token (the same body as verify's).
 */
export function createSignUpHandler(dependencies?: SignUpHandlerDependencies) {
  const deps = {
    ...AppRuntime.getProductionDependencies(),
    ...dependencies,
  };

  const rawHandler = deps.signUpEmailVerification === "off"
    ? createAccountAtOnce(deps)
    : startEmailedCodeSignUp(deps);

  return createApiHandler(rawHandler, {
    bearerScheme: "none",
    apiKey: deps.apiKey,
    requireApiKey: deps.requireApiKey,
  }, "signUpInstructor", { humanCheck: deps.humanCheck });
}

function startEmailedCodeSignUp(deps: SignUpHandlerDependencies) {
  const useCase = new StartSignUpUseCase({
    accountRepo: deps.accountRepo!,
    pendingSignUpRepo: deps.pendingSignUpRepo!,
    passwordHasher: deps.passwordHasher!,
    signUpCodeSource: deps.signUpCodeSource!,
    signUpCodeCipher: deps.signUpCodeCipher!,
    emailSender: deps.emailSender!,
    signUpCodeEmailTemplate: deps.signUpCodeEmailTemplate!,
    clock: deps.clock!,
  });

  return async (event: AuthenticatedEvent): Promise<APIGatewayProxyResult> => {
    const body = readJsonObjectBody(event.body);
    const result = await useCase.execute({
      email: body.email,
      password: body.password,
    }, requestLoggerOf(event));

    return {
      statusCode: 202,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        status: result.status,
        resendAfterSec: result.resendAfterSec,
      }),
    };
  };
}

function createAccountAtOnce(deps: SignUpHandlerDependencies) {
  const useCase = new SignUpWithoutVerificationUseCase({
    accountRepo: deps.accountRepo!,
    passwordHasher: deps.passwordHasher!,
    accountTokenSigner: deps.accountTokenSigner!,
    idGenerator: deps.idGenerator!,
    clock: deps.clock!,
  });

  return async (event: AuthenticatedEvent): Promise<APIGatewayProxyResult> => {
    const body = readJsonObjectBody(event.body);
    const result = await useCase.execute({
      email: body.email,
      password: body.password,
    }, requestLoggerOf(event));

    return {
      statusCode: 201,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        accountId: result.accountId,
        email: result.email,
        accountToken: result.accountToken,
        expiresAt: result.expiresAt.toISOString(),
      }),
    };
  };
}

export const lambdaHandler = createSignUpHandler();
