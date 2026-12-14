import type {
  AdjudicationMode,
  PhaseIdentifier,
  SessionMode,
  SessionTimerConfig,
} from "../../../domain/game-session/game-session.types.js";
import type { BoardGridViewDto } from "../../dtos/board-grid-view.dto.js";
import type { SessionParticipantViewDto } from "../../dtos/session-participant-view.dto.js";
import type { CapabilityTokenSignerPort } from "../outbound/capability-token.port.js";
import type { ClockPort } from "../outbound/clock.port.js";
import type { LoggerPort } from "../outbound/logger.port.js";
import type { CurriculumPackRepositoryPort } from "../outbound/persistence/curriculum-pack-repository.port.js";
import type { GameSessionRepositoryPort } from "../outbound/persistence/game-session-repository.port.js";

export interface CreateGameSessionDependencies {
  readonly packRepo: CurriculumPackRepositoryPort;
  readonly sessionRepo: GameSessionRepositoryPort;
  readonly tokenSigner: CapabilityTokenSignerPort;
  readonly clock: ClockPort;
}

export interface CreateGameSessionCommand {
  readonly packId: string;
  readonly mode: SessionMode;
  readonly adjudicationMode: AdjudicationMode;
  readonly timerConfig?: Partial<SessionTimerConfig>;
  /** Seeds Round 1's board (unless the transition into Round 1 sends its own). */
  readonly seed?: string;
  /** Whether the game ends with the feedback survey; defaults to `true`. */
  readonly includeSurvey?: boolean;
  readonly creatorDisplayName?: string;
  /**
   * The Instructor Account whose Account Token came with the request, or
   * null without one. Every mode except solo requires it and stores it as
   * the session's owner; solo sessions ignore it and stay anonymous.
   */
  readonly ownerAccountId?: string | null;
}

export interface PublicSessionStateDto {
  readonly sessionId: string;
  readonly roomCode: string;
  readonly packId: string;
  /** The pinned Pack Version; `null` for sessions stored before pinning. */
  readonly packVersion: string | null;
  readonly mode: SessionMode;
  readonly adjudicationMode: AdjudicationMode;
  readonly currentPhase: PhaseIdentifier;
  readonly activeRoundNumber: 1 | 2 | null;
  readonly phaseStartedAt: string;
  /** `null` while the current phase is instructor-driven (no timer). */
  readonly phaseEndsAt: string | null;
  /** Learners whose `leftAt` is `null`. */
  readonly participantCount: number;
  /** Everyone who joined, in join order. */
  readonly participants: readonly SessionParticipantViewDto[];
  /** The active Gameplay Round's board; `null` outside the rounds. */
  readonly activeBoard: BoardGridViewDto | null;
  /** Whether the game ends with the feedback survey (chosen at create, default true). */
  readonly includeSurvey: boolean;
}

export interface CreateGameSessionResult {
  readonly sessionId: string;
  readonly roomCode: string;
  readonly instructorToken: string;
  readonly participantId: string | null;
  readonly participantToken: string | null;
  readonly state: PublicSessionStateDto;
}

export interface CreateGameSessionUseCasePort {
  execute: (command: CreateGameSessionCommand, logger?: LoggerPort) => Promise<CreateGameSessionResult>;
}
