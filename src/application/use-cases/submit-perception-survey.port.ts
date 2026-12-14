import type { LikertRating } from "../../domain/game-session/game-session.types.js";
import type { VerifiedCapability } from "../ports/outbound/capability-token.port.js";
import type { LoggerPort } from "../ports/outbound/logger.port.js";
import type { CurriculumPackRepositoryPort } from "../ports/outbound/persistence/curriculum-pack-repository.port.js";
import type { GameSessionRepositoryPort } from "../ports/outbound/persistence/game-session-repository.port.js";
import type { WriteConflictBackoffPort } from "../ports/outbound/write-conflict-backoff.port.js";

export interface SubmitPerceptionSurveyDependencies {
  readonly sessionRepo: GameSessionRepositoryPort;
  readonly packRepo: CurriculumPackRepositoryPort;
  /** Waits between write-conflict retries; without one the retrier retries at once. */
  readonly writeConflictBackoff?: WriteConflictBackoffPort;
}

export interface SubmitPerceptionSurveyCommand {
  readonly sessionId: string;
  readonly verifiedCapability: VerifiedCapability;
  readonly responses: Readonly<Record<string, LikertRating>>;
  readonly comments?: string;
}

export interface SurveySubmissionReceipt {
  readonly participantId: string;
  readonly recordedItemCount: number;
  readonly submittedAt: string;
}

export interface SubmitPerceptionSurveyUseCasePort {
  execute: (command: SubmitPerceptionSurveyCommand, logger?: LoggerPort) => Promise<SurveySubmissionReceipt>;
}
