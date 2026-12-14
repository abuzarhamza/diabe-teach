import type {
  GetGameSessionStateDependencies,
  GetGameSessionStateQuery,
  GetGameSessionStateResult,
  GetGameSessionStateUseCasePort,
} from "../ports/inbound/get-game-session-state.port.js";
import type { GameSessionRepositoryPort } from "../ports/outbound/persistence/game-session-repository.port.js";
import { SessionNotFoundError } from "../../domain/errors/domain-errors.js";
import { SessionId } from "../../domain/game-session/session-id.js";
import { PublicSessionStateProjector } from "../dtos/public-session-state-projector.js";
import { CapabilitySessionGuard } from "../services/capability-session-guard.js";

export class GetGameSessionStateUseCase
implements GetGameSessionStateUseCasePort {
  readonly #sessionRepo: GameSessionRepositoryPort;

  public constructor(deps: GetGameSessionStateDependencies) {
    this.#sessionRepo = deps.sessionRepo;
  }

  public async execute(
    query: GetGameSessionStateQuery,
  ): Promise<GetGameSessionStateResult> {
    CapabilitySessionGuard.assertMatchesSession(query.verifiedCapability, query.sessionId);
    const sessionId = SessionId.from(query.sessionId);
    const session = await this.#sessionRepo.findById(sessionId);

    if (!session) {
      throw new SessionNotFoundError(query.sessionId);
    }

    const state = PublicSessionStateProjector.toDto(session);

    return { state };
  }
}
