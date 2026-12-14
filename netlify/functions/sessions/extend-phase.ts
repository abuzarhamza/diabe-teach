import type { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import type { ExtendSessionPhaseCommand } from "../../../src/application/ports/inbound/extend-session-phase.port.js";
import type { CapabilityTokenPort, VerifiedCapability } from "../../../src/application/ports/outbound/capability-token.port.js";
import type { ClockPort } from "../../../src/application/ports/outbound/clock.port.js";
import type { GameSessionRepositoryPort } from "../../../src/application/ports/outbound/persistence/game-session-repository.port.js";
import type { WriteConflictBackoffPort } from "../../../src/application/ports/outbound/write-conflict-backoff.port.js";
import { readOptionalJsonObjectBody } from "../../../src/adapters/inbound/http/json-object-body.js";
import { createApiHandler } from "../../../src/adapters/inbound/http/middy/api-handler.js";
import { requestLoggerOf } from "../../../src/adapters/inbound/http/request-logger.js";
import { AppRuntime } from "../../../src/app-runtime.js";
import { ExtendSessionPhaseUseCase } from "../../../src/application/use-cases/extend-session-phase.use-case.js";
import { ForbiddenRoleError, UnauthorizedTokenError } from "../../../src/domain/errors/domain-errors.js";

export interface ExtendPhaseHandlerDependencies {
  readonly sessionRepo: GameSessionRepositoryPort;
  readonly tokenVerifier: CapabilityTokenPort;
  readonly clock?: ClockPort;
  readonly apiKey?: string;
  readonly requireApiKey?: boolean;
  readonly writeConflictBackoff?: WriteConflictBackoffPort;
}

export function createExtendPhaseHandler(
  dependencies?: ExtendPhaseHandlerDependencies,
) {
  const prodDeps = AppRuntime.getProductionDependencies();
  const deps: ExtendPhaseHandlerDependencies = dependencies ?? {
    sessionRepo: prodDeps.sessionRepo!,
    tokenVerifier: prodDeps.tokenVerifier!,
    apiKey: prodDeps.apiKey,
    requireApiKey: prodDeps.requireApiKey,
    writeConflictBackoff: prodDeps.writeConflictBackoff,
  };

  const useCase = new ExtendSessionPhaseUseCase({
    sessionRepo: deps.sessionRepo,
    writeConflictBackoff: deps.writeConflictBackoff,
    clock: deps.clock ?? prodDeps.clock!,
  });

  const rawHandler = async (
    event: APIGatewayProxyEvent & { auth?: VerifiedCapability },
  ): Promise<APIGatewayProxyResult> => {
    const sessionId = event.pathParameters?.sessionId;

    if (!sessionId) {
      throw new UnauthorizedTokenError("Missing sessionId parameter.");
    }

    if (!event.auth) {
      throw new UnauthorizedTokenError("Authentication required.");
    }

    if (event.auth.sessionId !== sessionId) {
      throw new ForbiddenRoleError(
        "Token session does not match requested session.",
      );
    }

    // The request schema has already required an integer `seconds` from 1 to 600.
    const body = readOptionalJsonObjectBody(event.body) as Pick<ExtendSessionPhaseCommand, "seconds">;

    const result = await useCase.execute({
      sessionId,
      verifiedCapability: event.auth,
      seconds: body.seconds,
    }, requestLoggerOf(event));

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
  }, "extendSessionPhase");
}

export const lambdaHandler = createExtendPhaseHandler();
