import type {
  UnarchiveCurriculumPackDependencies,
  UnarchiveCurriculumPackInput,
  UnarchiveCurriculumPackResult,
  UnarchiveCurriculumPackUseCasePort,
} from "../ports/inbound/unarchive-curriculum-pack.port.js";
import type { ClockPort } from "../ports/outbound/clock.port.js";
import type { LoggerPort } from "../ports/outbound/logger.port.js";
import type { CurriculumPackRepositoryPort } from "../ports/outbound/persistence/curriculum-pack-repository.port.js";
import { PackId } from "../../domain/curriculum-pack/pack-id.js";
import {
  PackNotArchivedError,
  PackNotFoundError,
} from "../../domain/errors/domain-errors.js";
import { SilentLogger } from "../services/silent-logger.js";

export class UnarchiveCurriculumPackUseCase
implements UnarchiveCurriculumPackUseCasePort {
  readonly #packRepo: CurriculumPackRepositoryPort;
  readonly #clock: ClockPort;

  public constructor(deps: UnarchiveCurriculumPackDependencies) {
    this.#packRepo = deps.packRepo;
    this.#clock = deps.clock ?? {
      now: () => new Date(),
    };
  }

  public async execute(
    input: UnarchiveCurriculumPackInput,
    logger: LoggerPort = new SilentLogger(),
  ): Promise<UnarchiveCurriculumPackResult> {
    const packId = PackId.create(input.packId);
    const pack = await this.#packRepo.findById(packId);

    if (!pack) {
      throw new PackNotFoundError(input.packId);
    }

    if (!pack.isArchived) {
      throw new PackNotArchivedError(input.packId);
    }

    const unarchivedAt = this.#clock.now();
    const unarchivedPack = pack.unarchive(unarchivedAt, input.accountId);

    await this.#packRepo.update(unarchivedPack);
    logger.info({ packId: unarchivedPack.id.value, accountId: input.accountId }, "pack unarchived");

    return {
      packId: unarchivedPack.id.value,
      isArchived: unarchivedPack.isArchived,
      unarchivedAt,
      unarchivedBy: input.accountId,
    };
  }
}
