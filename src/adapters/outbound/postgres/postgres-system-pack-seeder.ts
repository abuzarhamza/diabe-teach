import type { CurriculumPack } from "../../../domain/curriculum-pack/curriculum-pack.js";
import type { PostgresDatabase } from "./postgres-database.types.js";
import { DIABE_TEACH_PACK } from "../../../domain/curriculum-pack/diabe-teach-pack.js";
import { PostgresCurriculumPackRepository } from "./postgres-curriculum-pack-repository.js";

export interface SystemPackSeedResult {
  /** The packs this run inserted; empty when every one was already stored. */
  readonly seededPackIds: readonly string[];
}

/**
 * Adds the System Packs, from their TypeScript definitions, to a Postgres
 * database that lacks them. Safe to run on every start: a Pack Version that
 * is already stored (with the same id and version) is never overwritten, so
 * its archive state survives restarts (spec Q10).
 */
export class PostgresSystemPackSeeder {
  readonly #repository: PostgresCurriculumPackRepository;
  readonly #packs: readonly CurriculumPack[];

  public constructor(db: PostgresDatabase, packs: readonly CurriculumPack[] = [DIABE_TEACH_PACK]) {
    this.#repository = new PostgresCurriculumPackRepository(db);
    this.#packs = packs;
  }

  public async seed(): Promise<SystemPackSeedResult> {
    const seededPackIds: string[] = [];
    for (const pack of this.#packs) {
      if (await this.#repository.createIfMissing(pack)) {
        seededPackIds.push(pack.id.value);
      }
    }
    return { seededPackIds };
  }
}
