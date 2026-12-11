import type { APIGatewayProxyResult } from "aws-lambda";
import type { AuthenticatedEvent } from "../../../src/adapters/inbound/http/middy/auth.middleware.js";
import type { ProductionDependencies } from "../../../src/app-runtime.types.js";
import { createApiHandler } from "../../../src/adapters/inbound/http/middy/api-handler.js";
import { AppRuntime } from "../../../src/app-runtime.js";
import { GetCurriculumPackByIdUseCase } from "../../../src/application/use-cases/get-curriculum-pack-by-id.use-case.js";
import { PackNotFoundError } from "../../../src/domain/errors/domain-errors.js";

/** Reading a pack needs no account lookup, so the account repository is not required. */
export type GetPackByIdHandlerDependencies = Omit<ProductionDependencies, "accountRepo">;

export function createGetPackByIdHandler(
  dependencies?: GetPackByIdHandlerDependencies,
) {
  const deps = dependencies ?? AppRuntime.getProductionDependencies();
  const useCase = new GetCurriculumPackByIdUseCase(deps);

  const rawHandler = async (
    event: AuthenticatedEvent,
  ): Promise<APIGatewayProxyResult> => {
    const rawPackId = event.pathParameters?.packId;
    if (!rawPackId || typeof rawPackId !== "string") {
      throw new PackNotFoundError("");
    }

    const packId = decodeURIComponent(rawPackId);

    const result = await useCase.execute({
      packId,
      verifiedCapability: event.auth ?? undefined,
      verifiedAccount: event.account ?? undefined,
    });

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
      },
      body: JSON.stringify(result),
    };
  };

  return createApiHandler(rawHandler, {
    bearerScheme: "BearerOrAccountAuth",
    tokenVerifier: deps.tokenVerifier,
    accountTokenVerifier: deps.accountTokenVerifier,
    apiKey: deps.apiKey,
    requireApiKey: deps.requireApiKey,
  }, "getCurriculumPackById");
}

export const lambdaHandler = createGetPackByIdHandler();
