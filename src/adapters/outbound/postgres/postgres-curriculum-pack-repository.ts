import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type { CurriculumPackRepositoryPort } from "../../../application/ports/outbound/persistence/curriculum-pack-repository.port.js";
import type {
  AdjudicationRubric,
  AssessmentQuestion,
  CalibrationExample,
} from "../../../domain/curriculum-pack/curriculum-pack.types.js";
import type { PackId } from "../../../domain/curriculum-pack/pack-id.js";
import type { PostgresDatabase, PostgresDatabaseSource } from "./postgres-database.types.js";
import { and, asc, eq } from "drizzle-orm";
import { CurriculumPack } from "../../../domain/curriculum-pack/curriculum-pack.js";
import { PackAlreadyExistsError } from "../../../domain/errors/domain-errors.js";
import { PackVersionOrder } from "../pack-version-order.js";
import {
  PACK_VERSIONS_PKEY,
  packAssessmentQuestions,
  packCalibrationBoardCells,
  packCalibrationExamplePath,
  packCalibrationExamples,
  packCards,
  packDomains,
  packRubricCriteria,
  packSurveyItems,
  packVersions,
} from "./schema.js";

const UNIQUE_VIOLATION = "23505";
const NUL = "\u0000";

type PackVersionRow = typeof packVersions.$inferSelect;

/** The key of one Pack Version. */
interface PackVersionKey {
  readonly packId: string;
  readonly version: string;
}

/**
 * Curriculum Packs in plain tables: one `pack_versions` row per Pack Version
 * and one child table per list in it (domains, cards, rubric criteria,
 * calibration board cells, calibration examples and their paths, assessment
 * questions, survey items), ordered by `position`. A version's rows are
 * written together in one transaction; afterwards only its archive columns
 * change. "Latest" is chosen by {@link PackVersionOrder}, as on MongoDB.
 */
export class PostgresCurriculumPackRepository implements CurriculumPackRepositoryPort {
  readonly #source: () => PostgresDatabase;

  public constructor(db: PostgresDatabaseSource) {
    this.#source = typeof db === "function"
      ? db
      : () => db;
  }

  /** The current database, read per call so a reopened pool is picked up. */
  get #db(): PostgresDatabase {
    return this.#source();
  }

  public async findById(packId: PackId): Promise<CurriculumPack | null> {
    const versions = await this.#db
      .select({ packId: packVersions.packId, version: packVersions.version })
      .from(packVersions)
      .where(eq(packVersions.packId, packId.value));
    const latest = PackVersionOrder.latest(versions);
    return latest
      ? this.#load(latest)
      : null;
  }

  public async findByIdAndVersion(packId: PackId, version: string): Promise<CurriculumPack | null> {
    if (!PostgresCurriculumPackRepository.#isStorableText(version)) {
      return null;
    }
    return this.#load({ packId: packId.value, version });
  }

  public async findAll(): Promise<readonly CurriculumPack[]> {
    const versions = await this.#db
      .select({ packId: packVersions.packId, version: packVersions.version })
      .from(packVersions)
      .orderBy(asc(packVersions.createdAt), asc(packVersions.packId));
    const versionsByPack = new Map<string, PackVersionKey[]>();
    for (const key of versions) {
      versionsByPack.set(key.packId, [
        ...(versionsByPack.get(key.packId) ?? []),
        key,
      ]);
    }
    const packs: CurriculumPack[] = [];
    for (const keys of versionsByPack.values()) {
      const latest = PackVersionOrder.latest(keys);
      const pack = latest
        ? await this.#load(latest)
        : null;
      if (pack) {
        packs.push(pack);
      }
    }
    return packs;
  }

  public async findAllActive(): Promise<readonly CurriculumPack[]> {
    return (await this.findAll()).filter(pack => !pack.isArchived);
  }

  /** Registers a new Pack Version; a second one with the same id and version is refused. */
  public async create(pack: CurriculumPack): Promise<void> {
    try {
      await this.#db.transaction(async (tx) => {
        await tx.insert(packVersions).values(PostgresCurriculumPackRepository.#toVersionRow(pack));
        await PostgresCurriculumPackRepository.#insertContent(tx, pack);
      });
    }
    catch (error) {
      if (PostgresCurriculumPackRepository.#isDuplicateVersion(error)) {
        throw new PackAlreadyExistsError(pack.id.value, pack.version);
      }
      throw error;
    }
  }

  /**
   * Registers the Pack Version unless one with the same id and version is
   * already stored, which is then left exactly as it is. Safe to run
   * concurrently: the insert of the version row decides, in one statement.
   * @returns whether the version was inserted.
   */
  public async createIfMissing(pack: CurriculumPack): Promise<boolean> {
    return this.#db.transaction(async (tx) => {
      const inserted = await tx
        .insert(packVersions)
        .values(PostgresCurriculumPackRepository.#toVersionRow(pack))
        .onConflictDoNothing()
        .returning({ packId: packVersions.packId });
      if (inserted.length === 0) {
        return false;
      }
      await PostgresCurriculumPackRepository.#insertContent(tx, pack);
      return true;
    });
  }

  /** Pack content never changes after registration: only the archive columns are written. */
  public async update(pack: CurriculumPack): Promise<void> {
    await this.#db
      .update(packVersions)
      .set({
        isArchived: pack.isArchived,
        archivedAt: pack.archivedAt,
        archivedBy: pack.archivedBy,
        unarchivedAt: pack.unarchivedAt,
        unarchivedBy: pack.unarchivedBy,
      })
      .where(PostgresCurriculumPackRepository.#isVersion(packVersions, {
        packId: pack.id.value,
        version: pack.version,
      }));
  }

  public async existsByIdAndVersion(packId: string, version: string): Promise<boolean> {
    if (
      !PostgresCurriculumPackRepository.#isStorableText(packId)
      || !PostgresCurriculumPackRepository.#isStorableText(version)
    ) {
      return false;
    }
    const rows = await this.#db
      .select({ packId: packVersions.packId })
      .from(packVersions)
      .where(PostgresCurriculumPackRepository.#isVersion(packVersions, { packId, version }));
    return rows.length > 0;
  }

  async #load(key: PackVersionKey): Promise<CurriculumPack | null> {
    const [row] = await this.#db
      .select()
      .from(packVersions)
      .where(PostgresCurriculumPackRepository.#isVersion(packVersions, key));
    if (!row) {
      return null;
    }
    const of = PostgresCurriculumPackRepository.#isVersion;
    const domains = await this.#db.select().from(packDomains).where(of(packDomains, key)).orderBy(asc(packDomains.position));
    const cards = await this.#db.select().from(packCards).where(of(packCards, key)).orderBy(asc(packCards.position));
    const criteria = await this.#db.select().from(packRubricCriteria).where(of(packRubricCriteria, key)).orderBy(asc(packRubricCriteria.position));
    const cells = await this.#db.select().from(packCalibrationBoardCells).where(of(packCalibrationBoardCells, key)).orderBy(asc(packCalibrationBoardCells.row), asc(packCalibrationBoardCells.col));
    const examples = await this.#db.select().from(packCalibrationExamples).where(of(packCalibrationExamples, key)).orderBy(asc(packCalibrationExamples.position));
    const pathSteps = await this.#db.select().from(packCalibrationExamplePath).where(of(packCalibrationExamplePath, key)).orderBy(asc(packCalibrationExamplePath.position));
    const questions = await this.#db.select().from(packAssessmentQuestions).where(of(packAssessmentQuestions, key)).orderBy(asc(packAssessmentQuestions.position));
    const surveyItems = await this.#db.select().from(packSurveyItems).where(of(packSurveyItems, key)).orderBy(asc(packSurveyItems.position));

    const calibrationExamples: CalibrationExample[] = examples.map(example => ({
      id: example.exampleId,
      title: example.title,
      path: pathSteps
        .filter(step => step.exampleId === example.exampleId)
        .map(step => ({ row: step.row, col: step.col })),
      keywordIds: example.keywordIds,
      narrativeExplanation: example.narrativeExplanation,
      isValid: example.isValid,
      invalidReason: example.invalidReason,
    }));
    const adjudicationRubric: AdjudicationRubric = {
      evaluatorPersona: row.rubricEvaluatorPersona,
      subjectDomain: row.rubricSubjectDomain,
      chainContinuityCriteria: criteria.map(criterion => criterion.criterion),
      ...(row.calibrationBoardRowCount === null
        ? {}
        : {
            calibrationBoardCardIds: Array.from(
              { length: row.calibrationBoardRowCount },
              (_, rowIndex) => cells.filter(cell => cell.row === rowIndex).map(cell => cell.cardId),
            ),
          }),
      calibrationExamples,
    };

    return CurriculumPack.create({
      ...PostgresCurriculumPackRepository.#versionFields(row),
      domains: domains.map(domain => ({
        id: domain.domainId,
        label: domain.label,
        description: domain.description,
      })),
      cards: cards.map(card => ({
        id: card.cardId,
        verbatimLabel: card.verbatimLabel,
        displayLabel: card.displayLabel,
        aliases: card.aliases,
        domainId: card.domainId,
        summary: card.summary,
      })),
      adjudicationRubric,
      assessmentInstrument: row.hasAssessmentInstrument
        ? {
            questions: questions.map(question => PostgresCurriculumPackRepository.#toQuestion(question)),
          }
        : null,
      perceptionSurvey: row.hasPerceptionSurvey
        ? {
            items: surveyItems.map(item => ({ id: item.itemId, prompt: item.prompt })),
          }
        : null,
    });
  }

  static #versionFields(row: PackVersionRow) {
    return {
      id: row.packId,
      title: row.title,
      version: row.version,
      description: row.description,
      boardConfig: {
        rows: row.boardRows,
        cols: row.boardCols,
        minChainLength: row.boardMinChainLength,
        adjacencyRule: row.boardAdjacencyRule,
      },
      isSystemPack: row.isSystemPack,
      isArchived: row.isArchived,
      createdBy: row.createdBy,
      authorName: row.authorName,
      createdAt: row.createdAt,
      archivedAt: row.archivedAt,
      archivedBy: row.archivedBy,
      unarchivedAt: row.unarchivedAt,
      unarchivedBy: row.unarchivedBy,
    };
  }

  static #toQuestion(row: typeof packAssessmentQuestions.$inferSelect): AssessmentQuestion {
    return {
      id: row.questionId,
      bloomLevel: row.bloomLevel as AssessmentQuestion["bloomLevel"],
      stem: row.stem,
      options: [
        row.option0,
        row.option1,
        row.option2,
        row.option3,
      ],
      correctIndex: row.correctIndex as AssessmentQuestion["correctIndex"],
      relatedKeywordIds: row.relatedKeywordIds,
      explanation: row.explanation,
    };
  }

  static #toVersionRow(pack: CurriculumPack): typeof packVersions.$inferInsert {
    const calibrationBoard = pack.adjudicationRubric.calibrationBoardCardIds;
    return {
      packId: pack.id.value,
      version: pack.version,
      title: pack.title,
      description: pack.description,
      boardRows: pack.boardConfig.rows,
      boardCols: pack.boardConfig.cols,
      boardMinChainLength: pack.boardConfig.minChainLength,
      boardAdjacencyRule: pack.boardConfig.adjacencyRule,
      rubricEvaluatorPersona: pack.adjudicationRubric.evaluatorPersona,
      rubricSubjectDomain: pack.adjudicationRubric.subjectDomain,
      calibrationBoardRowCount: calibrationBoard ? calibrationBoard.length : null,
      hasAssessmentInstrument: pack.assessmentInstrument !== null,
      hasPerceptionSurvey: pack.perceptionSurvey !== null,
      isSystemPack: pack.isSystemPack,
      isArchived: pack.isArchived,
      createdBy: pack.createdBy,
      authorName: pack.authorName,
      createdAt: pack.createdAt,
      archivedAt: pack.archivedAt,
      archivedBy: pack.archivedBy,
      unarchivedAt: pack.unarchivedAt,
      unarchivedBy: pack.unarchivedBy,
    };
  }

  /** Writes every child row of a Pack Version whose `pack_versions` row is already inserted. */
  static async #insertContent(tx: PostgresDatabase, pack: CurriculumPack): Promise<void> {
    const key = { packId: pack.id.value, version: pack.version };
    const rubric = pack.adjudicationRubric;

    if (pack.domains.length > 0) {
      await tx.insert(packDomains).values(pack.domains.map((domain, position) => ({
        ...key,
        domainId: domain.id,
        position,
        label: domain.label,
        description: domain.description,
      })));
    }
    if (pack.cards.length > 0) {
      await tx.insert(packCards).values(pack.cards.map((card, position) => ({
        ...key,
        cardId: card.id,
        position,
        verbatimLabel: card.verbatimLabel,
        displayLabel: card.displayLabel,
        aliases: [...card.aliases],
        domainId: card.domainId,
        summary: card.summary,
      })));
    }
    if (rubric.chainContinuityCriteria.length > 0) {
      await tx.insert(packRubricCriteria).values(rubric.chainContinuityCriteria.map((criterion, position) => ({
        ...key,
        position,
        criterion,
      })));
    }
    const cells = (rubric.calibrationBoardCardIds ?? []).flatMap((cardIds, row) =>
      cardIds.map((cardId, col) => ({ ...key, row, col, cardId })));
    if (cells.length > 0) {
      await tx.insert(packCalibrationBoardCells).values(cells);
    }
    if (rubric.calibrationExamples.length > 0) {
      await tx.insert(packCalibrationExamples).values(rubric.calibrationExamples.map((example, position) => ({
        ...key,
        exampleId: example.id,
        position,
        title: example.title,
        narrativeExplanation: example.narrativeExplanation,
        isValid: example.isValid,
        invalidReason: example.invalidReason,
        keywordIds: [...example.keywordIds],
      })));
    }
    const pathSteps = rubric.calibrationExamples.flatMap(example =>
      example.path.map((coord, position) => ({
        ...key,
        exampleId: example.id,
        position,
        row: coord.row,
        col: coord.col,
      })));
    if (pathSteps.length > 0) {
      await tx.insert(packCalibrationExamplePath).values(pathSteps);
    }
    const questions = pack.assessmentInstrument?.questions ?? [];
    if (questions.length > 0) {
      await tx.insert(packAssessmentQuestions).values(questions.map((question, position) => ({
        ...key,
        questionId: question.id,
        position,
        bloomLevel: question.bloomLevel,
        stem: question.stem,
        option0: question.options[0],
        option1: question.options[1],
        option2: question.options[2],
        option3: question.options[3],
        correctIndex: question.correctIndex,
        relatedKeywordIds: [...question.relatedKeywordIds],
        explanation: question.explanation,
      })));
    }
    const surveyItems = pack.perceptionSurvey?.items ?? [];
    if (surveyItems.length > 0) {
      await tx.insert(packSurveyItems).values(surveyItems.map((item, position) => ({
        ...key,
        itemId: item.id,
        position,
        prompt: item.prompt,
      })));
    }
  }

  /** The rows of one Pack Version in a pack table. */
  static #isVersion(
    table: { packId: AnyPgColumn; version: AnyPgColumn },
    key: PackVersionKey,
  ) {
    return and(eq(table.packId, key.packId), eq(table.version, key.version));
  }

  /** Postgres `text` cannot hold NUL (error 22021), so no stored value contains one. */
  static #isStorableText(value: string): boolean {
    return !value.includes(NUL);
  }

  /** Drizzle wraps the driver's error, so walk the `cause` chain for the SQLSTATE. */
  static #isDuplicateVersion(error: unknown): boolean {
    let current: unknown = error;
    while (typeof current === "object" && current !== null) {
      const candidate = current as { code?: unknown; constraint?: unknown; cause?: unknown };
      if (candidate.code === UNIQUE_VIOLATION) {
        return candidate.constraint === PACK_VERSIONS_PKEY;
      }
      current = candidate.cause;
    }
    return false;
  }
}
