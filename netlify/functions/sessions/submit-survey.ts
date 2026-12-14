import type { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import type { CapabilityTokenPort, VerifiedCapability } from "../../../src/application/ports/outbound/capability-token.port.js";
import type { CurriculumPackRepositoryPort } from "../../../src/application/ports/outbound/persistence/curriculum-pack-repository.port.js";
import type { GameSessionRepositoryPort } from "../../../src/application/ports/outbound/persistence/game-session-repository.port.js";
import type { WriteConflictBackoffPort } from "../../../src/application/ports/outbound/write-conflict-backoff.port.js";
import type { LikertRating } from "../../../src/domain/game-session/game-session.types.js";
import { readOptionalJsonObjectBody } from "../../../src/adapters/inbound/http/json-object-body.js";
import { createApiHandler } from "../../../src/adapters/inbound/http/middy/api-handler.js";
import { requestLoggerOf } from "../../../src/adapters/inbound/http/request-logger.js";
import { AppRuntime } from "../../../src/app-runtime.js";
import { SubmitPerceptionSurveyUseCase } from "../../../src/application/use-cases/submit-perception-survey.use-case.js";
import { ForbiddenRoleError, UnauthorizedTokenError } from "../../../src/domain/errors/domain-errors.js";

export interface SubmitSurveyHandlerDependencies {
  readonly sessionRepo: GameSessionRepositoryPort;
  readonly packRepo: CurriculumPackRepositoryPort;
  readonly tokenVerifier: CapabilityTokenPort;
  readonly apiKey?: string;
  readonly requireApiKey?: boolean;
  readonly writeConflictBackoff?: WriteConflictBackoffPort;
}

interface SubmitSurveyRequestBody {
  readonly responses: Record<string, LikertRating>;
  readonly comments?: string;
}

export function createSubmitSurveyHandler(
  dependencies?: SubmitSurveyHandlerDependencies,
) {
  const prodDeps = AppRuntime.getProductionDependencies();
  const deps: SubmitSurveyHandlerDependencies = dependencies ?? {
    sessionRepo: prodDeps.sessionRepo!,
    packRepo: prodDeps.packRepo,
    tokenVerifier: prodDeps.tokenVerifier!,
    apiKey: prodDeps.apiKey,
    requireApiKey: prodDeps.requireApiKey,
    writeConflictBackoff: prodDeps.writeConflictBackoff,
  };

  const useCase = new SubmitPerceptionSurveyUseCase({
    sessionRepo: deps.sessionRepo,
    writeConflictBackoff: deps.writeConflictBackoff,
    packRepo: deps.packRepo,
  });

  const rawHandler = async (
    event: APIGatewayProxyEvent & { auth?: VerifiedCapability },
  ): Promise<APIGatewayProxyResult> => {
    const sessionId = event.pathParameters?.sessionId;

    if (!sessionId) {
      throw new UnauthorizedTokenError("Missing sessionId path parameter.");
    }

    if (!event.auth) {
      throw new UnauthorizedTokenError("Authentication required.");
    }

    if (event.auth.sessionId !== sessionId) {
      throw new ForbiddenRoleError(
        "Token session does not match requested session.",
      );
    }

    const body = readOptionalJsonObjectBody(event.body) as Partial<SubmitSurveyRequestBody>;

    if (!body.responses || typeof body.responses !== "object") {
      return {
        statusCode: 400,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
        },
        body: JSON.stringify({
          error: "INVALID_REQUEST_BODY",
          message: "Request body must contain a 'responses' object.",
        }),
      };
    }

    const result = await useCase.execute({
      sessionId,
      verifiedCapability: event.auth,
      responses: body.responses,
      comments: body.comments,
    }, requestLoggerOf(event));

    return {
      statusCode: 201,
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
  }, "submitPerceptionSurvey");
}

export const lambdaHandler = createSubmitSurveyHandler();
