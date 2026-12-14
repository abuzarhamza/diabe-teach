import type { CurriculumPack } from "../../domain/curriculum-pack/curriculum-pack.js";
import type {
  GetCurriculumPackByIdDependencies,
  GetCurriculumPackByIdQuery,
  GetCurriculumPackByIdResult,
  GetCurriculumPackByIdUseCasePort,
} from "../ports/inbound/get-curriculum-pack-by-id.port.js";
import type { CapabilityTokenPort } from "../ports/outbound/capability-token.port.js";
import type { CurriculumPackRepositoryPort } from "../ports/outbound/persistence/curriculum-pack-repository.port.js";
import { PackId } from "../../domain/curriculum-pack/pack-id.js";
import {
  PackNotFoundError,
  UnauthorizedTokenError,
} from "../../domain/errors/domain-errors.js";
import { CurriculumPackProjector } from "../dtos/curriculum-pack-projector.js";

export class GetCurriculumPackByIdUseCase
implements GetCurriculumPackByIdUseCasePort {
  readonly #packRepo: CurriculumPackRepositoryPort;
  readonly #tokenVerifier?: CapabilityTokenPort;

  public constructor(deps: GetCurriculumPackByIdDependencies) {
    this.#packRepo = deps.packRepo;
    this.#tokenVerifier = deps.tokenVerifier;
  }

  public async execute(
    query: GetCurriculumPackByIdQuery,
  ): Promise<GetCurriculumPackByIdResult> {
    const callerRole = await this.#resolveCallerRole(query);
    const pack = await this.#loadPack(query.packId, query.version);

    return {
      pack: CurriculumPackProjector.toPublicDto(pack, {
        includeAnswerKeys: callerRole === "instructor" || callerRole === "teacher",
        isArchived: query.version === undefined
          ? pack.isArchived
          : await this.#isArchived(pack),
      }),
    };
  }

  async #resolveCallerRole(
    query: GetCurriculumPackByIdQuery,
  ): Promise<"anonymous" | "participant" | "instructor" | "teacher"> {
    if (query.verifiedAccount) {
      return "teacher";
    }
    if (query.verifiedCapability) {
      return query.verifiedCapability.role;
    }
    if (query.bearerToken === undefined || query.bearerToken === null) {
      return "anonymous";
    }
    if (query.bearerToken.length === 0 || !this.#tokenVerifier) {
      throw new UnauthorizedTokenError(
        "Missing or unconfigured bearer capability token.",
      );
    }
    const verified = await this.#tokenVerifier.verifyToken(query.bearerToken);
    if (!verified) {
      throw new UnauthorizedTokenError(
        "Invalid or unrecognized bearer token.",
      );
    }
    return verified.role;
  }

  /**
   * Archiving marks only the latest Pack Version, so an older version's own
   * flag says nothing: the pack's state is its latest version's, as the list reports it.
   */
  async #isArchived(pack: CurriculumPack): Promise<boolean> {
    const latest = await this.#packRepo.findById(pack.id);
    return (latest ?? pack).isArchived;
  }

  /** The latest Pack Version, or with `version` that exact one (the version a session is pinned to). */
  async #loadPack(rawPackId: string, version?: string) {
    if (version === undefined) {
      const packId = PackId.create(rawPackId);
      const pack = await this.#packRepo.findById(packId);
      if (!pack) {
        throw new PackNotFoundError(packId.value);
      }
      return pack;
    }
    let pack = null;
    try {
      pack = await this.#packRepo.findByIdAndVersion(PackId.create(rawPackId), version);
    }
    catch (error) {
      // A malformed pack id is reported like any unknown one, with the version asked for.
      if (!(error instanceof PackNotFoundError)) {
        throw error;
      }
    }
    if (!pack) {
      throw new PackNotFoundError(rawPackId, version);
    }
    return pack;
  }
}
