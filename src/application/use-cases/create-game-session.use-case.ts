import type {
  CreateGameSessionCommand,
  CreateGameSessionDependencies,
  CreateGameSessionResult,
  CreateGameSessionUseCasePort,
} from "../ports/inbound/create-game-session.port.js";
import type { CapabilityTokenSignerPort } from "../ports/outbound/capability-token.port.js";
import type { ClockPort } from "../ports/outbound/clock.port.js";
import type { LoggerPort } from "../ports/outbound/logger.port.js";
import type { CurriculumPackRepositoryPort } from "../ports/outbound/persistence/curriculum-pack-repository.port.js";
import type { GameSessionRepositoryPort } from "../ports/outbound/persistence/game-session-repository.port.js";
import { PackId } from "../../domain/curriculum-pack/pack-id.js";
import { PackCannotFillBoardError, PackNotFoundError, UnauthorizedTokenError } from "../../domain/errors/domain-errors.js";
import { GameSession } from "../../domain/game-session/game-session.js";
import { PublicSessionStateProjector } from "../dtos/public-session-state-projector.js";
import { SilentLogger } from "../services/silent-logger.js";

export class CreateGameSessionUseCase implements CreateGameSessionUseCasePort {
  readonly #packRepo: CurriculumPackRepositoryPort;
  readonly #sessionRepo: GameSessionRepositoryPort;
  readonly #tokenSigner: CapabilityTokenSignerPort;
  readonly #clock: ClockPort;

  public constructor(deps: CreateGameSessionDependencies) {
    this.#packRepo = deps.packRepo;
    this.#sessionRepo = deps.sessionRepo;
    this.#tokenSigner = deps.tokenSigner;
    this.#clock = deps.clock;
  }

  public async execute(
    command: CreateGameSessionCommand,
    logger: LoggerPort = new SilentLogger(),
  ): Promise<CreateGameSessionResult> {
    const isSolo = command.mode === "solo";
    const ownerAccountId = isSolo
      ? null
      : command.ownerAccountId ?? null;
    if (!isSolo && !ownerAccountId) {
      throw new UnauthorizedTokenError(
        "Starting a classroom Game Session requires an Account Token. Sign in first.",
      );
    }

    const packId = PackId.create(command.packId);
    const pack = await this.#packRepo.findById(packId);

    if (!pack) {
      throw new PackNotFoundError(command.packId);
    }

    const { rows, cols } = pack.boardConfig;
    if (pack.cards.length < rows * cols) {
      throw new PackCannotFillBoardError(command.packId, pack.cards.length, rows, cols);
    }

    const now = this.#clock.now();
    const session = GameSession.create({
      packId: command.packId,
      packVersion: pack.version,
      ownerAccountId,
      mode: command.mode,
      adjudicationMode: command.adjudicationMode,
      timerConfig: command.timerConfig,
      creationSeed: command.seed ?? null,
      includeSurvey: command.includeSurvey ?? true,
      phaseStartedAt: now,
      createdAt: now,
    });

    let participantId: string | null = null;
    let participantToken: string | null = null;

    if (isSolo) {
      const participant = session.addParticipant(
        command.creatorDisplayName ?? "Player",
      );
      participantId = participant.participantId;
      participantToken = await this.#tokenSigner.signToken({
        role: "participant",
        sessionId: session.sessionId.value,
        participantId: participant.participantId,
      });
    }

    await this.#sessionRepo.create(session);
    logger.info(
      {
        sessionId: session.sessionId.value,
        mode: command.mode,
        packId: pack.id.value,
        packVersion: pack.version,
      },
      "session created",
    );

    const instructorToken = await this.#tokenSigner.signToken({
      role: "instructor",
      sessionId: session.sessionId.value,
    });

    const state = PublicSessionStateProjector.toDto(session);

    return {
      sessionId: session.sessionId.value,
      roomCode: session.roomCode.value,
      instructorToken,
      participantId,
      participantToken,
      state,
    };
  }
}
