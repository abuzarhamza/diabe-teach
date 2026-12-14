import type { SessionAnalyticsResponse } from "../../dtos/session-analytics.dto.js";
import type { VerifiedCapability } from "../outbound/capability-token.port.js";
import type { LoggerPort } from "../outbound/logger.port.js";
import type { CurriculumPackRepositoryPort } from "../outbound/persistence/curriculum-pack-repository.port.js";
import type { GameSessionRepositoryPort } from "../outbound/persistence/game-session-repository.port.js";

export interface GetSessionAnalyticsDependencies {
  readonly sessionRepo: GameSessionRepositoryPort;
  readonly packRepo: CurriculumPackRepositoryPort;
}

export interface GetSessionAnalyticsQuery {
  readonly sessionId: string;
  readonly verifiedCapability: VerifiedCapability;
}

export type GetSessionAnalyticsResult = SessionAnalyticsResponse;

export interface GetSessionAnalyticsUseCasePort {
  execute: (query: GetSessionAnalyticsQuery, logger?: LoggerPort) => Promise<GetSessionAnalyticsResult>;
}
