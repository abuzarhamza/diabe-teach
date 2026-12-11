import type { APIGatewayProxyResult } from "aws-lambda";
import type { AuthenticatedEvent } from "../../../src/adapters/inbound/http/middy/auth.middleware.js";
import type { GetPackByIdHandlerDependencies } from "./get-pack-by-id.js";
import { createApiHandler } from "../../../src/adapters/inbound/http/middy/api-handler.js";
import { AppRuntime } from "../../../src/app-runtime.js";
import { GetCurriculumPackByIdUseCase } from "../../../src/application/use-cases/get-curriculum-pack-by-id.use-case.js";
import { PackNotFoundError } from "../../../src/domain/errors/domain-errors.js";

/** Same dependencies and auth as the pack-by-id read. */
export type GetPackVersionHandlerDependencies = GetPackByIdHandlerDependencies;

/**
 * GET /api/v1/packs/{packId}/versions/{version}: the exact Pack Version, e.g. the one a Game Session
 * is pinned to, in the same redacted `CurriculumPackDetail` shape as `GET /packs/{packId}`.
 */
export function createGetPackVersionHandler(
  dependencies?: GetPackVersionHandlerDependencies,
) {
  const deps = dependencies ?? AppRuntime.getProductionDependencies();
  const useCase = new GetCurriculumPackByIdUseCase(deps);

  const rawHandler = async (
    event: AuthenticatedEvent,
  ): Promise<APIGatewayProxyResult> => {
    const rawPackId = event.pathParameters?.packId;
    const rawVersion = event.pathParameters?.version;
    if (!rawPackId || typeof rawPackId !== "string" || !rawVersion || typeof rawVersion !== "string") {
      throw new PackNotFoundError(rawPackId ?? "", rawVersion ?? "");
    }

    const result = await useCase.execute({
      packId: decodeURIComponent(rawPackId),
      version: decodeURIComponent(rawVersion),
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
  }, "getCurriculumPackVersion");
}

export const lambdaHandler = createGetPackVersionHandler();
