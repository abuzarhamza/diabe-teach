import type { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import type { CapabilityTokenPort, VerifiedCapability } from "../../../src/application/ports/outbound/capability-token.port.js";
import type { GameSessionRepositoryPort } from "../../../src/application/ports/outbound/persistence/game-session-repository.port.js";
import { createApiHandler } from "../../../src/adapters/inbound/http/middy/api-handler.js";
import { AppRuntime } from "../../../src/app-runtime.js";
import { GetRoundStandingsUseCase } from "../../../src/application/use-cases/get-round-standings.use-case.js";
import {
  ForbiddenRoleError,
  MalformedRequestBodyError,
  UnauthorizedTokenError,
} from "../../../src/domain/errors/domain-errors.js";

export interface GetStandingsHandlerDependencies {
  readonly sessionRepo: GameSessionRepositoryPort;
  readonly tokenVerifier: CapabilityTokenPort;
  readonly apiKey?: string;
  readonly requireApiKey?: boolean;
}

function parseRoundNumber(value: string): 1 | 2 {
  if (value === "1")
    return 1;
  if (value === "2")
    return 2;
  throw new MalformedRequestBodyError("roundNumber must be 1 or 2.", {
    field: "roundNumber",
    reason: "must be one of: 1, 2",
  });
}

export function createGetStandingsHandler(
  dependencies?: GetStandingsHandlerDependencies,
) {
  const prodDeps = AppRuntime.getProductionDependencies();
  const deps = dependencies ?? {
    sessionRepo: prodDeps.sessionRepo!,
    tokenVerifier: prodDeps.tokenVerifier!,
    apiKey: prodDeps.apiKey,
    requireApiKey: prodDeps.requireApiKey,
  };

  const useCase = new GetRoundStandingsUseCase({
    sessionRepo: deps.sessionRepo,
  });

  const rawHandler = async (
    event: APIGatewayProxyEvent & { auth?: VerifiedCapability },
  ): Promise<APIGatewayProxyResult> => {
    const sessionId = event.pathParameters?.sessionId;
    const roundNumberStr = event.pathParameters?.roundNumber;

    if (!sessionId || !roundNumberStr) {
      throw new UnauthorizedTokenError("Missing path parameters.");
    }

    if (!event.auth) {
      throw new UnauthorizedTokenError("Authentication required.");
    }

    if (event.auth.sessionId !== sessionId) {
      throw new ForbiddenRoleError(
        "Token session does not match requested session.",
      );
    }

    const result = await useCase.execute({
      sessionId,
      roundNumber: parseRoundNumber(roundNumberStr),
      verifiedCapability: event.auth,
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
    tokenVerifier: deps.tokenVerifier,
    apiKey: deps.apiKey,
    requireApiKey: deps.requireApiKey ?? false,
    tokenRequired: true,
    missingTokenMessage: "Authentication required.",
  }, "getRoundStandings");
}

export const lambdaHandler = createGetStandingsHandler();
