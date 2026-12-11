import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PostgresCurriculumPackRepository } from "../../src/adapters/outbound/postgres/postgres-curriculum-pack-repository.js";
import { PostgresSystemPackSeeder } from "../../src/adapters/outbound/postgres/postgres-system-pack-seeder.js";
import { CurriculumPack } from "../../src/domain/curriculum-pack/curriculum-pack.js";
import { DIABE_TEACH_PACK } from "../../src/domain/curriculum-pack/diabe-teach-pack.js";
import { PackId } from "../../src/domain/curriculum-pack/pack-id.js";
import { PackAlreadyExistsError } from "../../src/domain/errors/domain-errors.js";
import {
  clearPostgresTestDatabase,
  getPostgresTestDatabaseForAdapters,
  stopPostgresTestServer,
} from "../integration/support/postgres-test-server.js";

/** Diabe-teach's content under another id and version, with the given overrides. */
function variant(overrides: Partial<Parameters<typeof CurriculumPack.create>[0]>): CurriculumPack {
  return CurriculumPack.create({
    ...DIABE_TEACH_PACK,
    id: "variant-pack",
    version: "1.0.0",
    isSystemPack: false,
    ...overrides,
  });
}

describe("postgresCurriculumPackRepository (Postgres-specific)", () => {
  let repo: PostgresCurriculumPackRepository;

  beforeAll(async () => {
    repo = new PostgresCurriculumPackRepository(await getPostgresTestDatabaseForAdapters());
  }, 60_000);

  beforeEach(clearPostgresTestDatabase);

  afterAll(stopPostgresTestServer);

  it("round-trips the System Pack unchanged", async () => {
    await repo.create(DIABE_TEACH_PACK);

    const stored = await repo.findByIdAndVersion(PackId.create("diabe-teach"), DIABE_TEACH_PACK.version);

    expect(stored).toEqual(DIABE_TEACH_PACK);
    expect(await repo.findById(PackId.create("diabe-teach"))).toEqual(DIABE_TEACH_PACK);
  });

  it("keeps no assessment and no survey apart from empty ones, and no calibration board apart from one with empty rows", async () => {
    const { calibrationBoardCardIds: _omitted, ...rubricWithoutBoard } = DIABE_TEACH_PACK.adjudicationRubric;
    const without = variant({
      id: "without-extras",
      assessmentInstrument: null,
      perceptionSurvey: null,
      adjudicationRubric: { ...rubricWithoutBoard, calibrationExamples: [] },
    });
    const empty = variant({
      id: "empty-extras",
      assessmentInstrument: { questions: [] },
      perceptionSurvey: { items: [] },
      adjudicationRubric: {
        ...rubricWithoutBoard,
        calibrationBoardCardIds: [
          [],
          ["glucose"],
        ],
        chainContinuityCriteria: [],
      },
    });
    await repo.create(without);
    await repo.create(empty);

    const storedWithout = await repo.findById(PackId.create("without-extras"));
    const storedEmpty = await repo.findById(PackId.create("empty-extras"));

    expect(storedWithout).toEqual(without);
    expect(storedWithout?.adjudicationRubric).not.toHaveProperty("calibrationBoardCardIds");
    expect(storedWithout?.assessmentInstrument).toBeNull();
    expect(storedEmpty).toEqual(empty);
    expect(storedEmpty?.adjudicationRubric.calibrationBoardCardIds).toEqual([
      [],
      ["glucose"],
    ]);
    expect(storedEmpty?.perceptionSurvey).toEqual({ items: [] });
  });

  it("refuses a second registration of the same Pack Version and keeps the first", async () => {
    await repo.create(variant({ title: "First" }));

    await expect(repo.create(variant({ title: "Second" }))).rejects.toBeInstanceOf(PackAlreadyExistsError);

    const stored = await repo.findByIdAndVersion(PackId.create("variant-pack"), "1.0.0");
    expect(stored).toEqual(variant({ title: "First" }));
  });

  it("archiving changes only the archive fields", async () => {
    const pack = variant({});
    await repo.create(pack);

    const archivedAt = new Date("2026-12-01T09:00:00.000Z");
    await repo.update(pack.archive(archivedAt, "account-a"));

    expect(await repo.findById(PackId.create("variant-pack"))).toEqual(pack.archive(archivedAt, "account-a"));
  });

  it("treats a version or pack id holding a NUL character as not found", async () => {
    await repo.create(variant({}));

    expect(await repo.findByIdAndVersion(PackId.create("variant-pack"), "1.0.0\u0000")).toBeNull();
    expect(await repo.existsByIdAndVersion("variant-pack\u0000", "1.0.0")).toBe(false);
    expect(await repo.existsByIdAndVersion("variant-pack", "\u0000")).toBe(false);
  });
});

describe("postgresSystemPackSeeder", () => {
  let repo: PostgresCurriculumPackRepository;
  let seeder: PostgresSystemPackSeeder;

  beforeAll(async () => {
    const db = await getPostgresTestDatabaseForAdapters();
    repo = new PostgresCurriculumPackRepository(db);
    seeder = new PostgresSystemPackSeeder(db);
  }, 60_000);

  beforeEach(clearPostgresTestDatabase);

  afterAll(stopPostgresTestServer);

  it("adds the System Pack when it is missing", async () => {
    const result = await seeder.seed();

    expect(result.seededPackIds).toEqual(["diabe-teach"]);
    expect(await repo.findById(PackId.create("diabe-teach"))).toEqual(DIABE_TEACH_PACK);
  });

  it("seeding twice leaves exactly one System Pack version and changes nothing", async () => {
    await seeder.seed();
    const archivedAt = new Date("2026-12-02T09:00:00.000Z");
    await repo.update(DIABE_TEACH_PACK.archive(archivedAt, "operator"));

    const second = await seeder.seed();

    expect(second.seededPackIds).toEqual([]);
    expect((await repo.findAll()).filter(pack => pack.id.value === "diabe-teach")).toHaveLength(1);
    expect(await repo.findByIdAndVersion(PackId.create("diabe-teach"), DIABE_TEACH_PACK.version))
      .toEqual(DIABE_TEACH_PACK.archive(archivedAt, "operator"));
  });

  it("never overwrites a stored version of the System Pack", async () => {
    const stored = CurriculumPack.create({ ...DIABE_TEACH_PACK, title: "Stored earlier" });
    await repo.create(stored);

    expect((await seeder.seed()).seededPackIds).toEqual([]);
    expect(await repo.findById(PackId.create("diabe-teach"))).toEqual(stored);
  });
});
