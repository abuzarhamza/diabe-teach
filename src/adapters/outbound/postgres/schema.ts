import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

/**
 * The Postgres column schema (no JSONB), defined once for Drizzle. Migrations
 * under `drizzle/migrations/` are generated from this file with
 * `npm run db:generate` and committed; never edit an applied migration.
 *
 * Every id is `text`, never `uuid`: ids are not guaranteed to be UUIDs at the
 * boundary, and a malformed one must read as "not found", not fail. See the
 * research note §2 for the planned shape of the tables still to come.
 */
const timestampTz = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

/** The unique constraint a duplicate email violates (Postgres error 23505). */
export const INSTRUCTOR_ACCOUNTS_EMAIL_UNIQUE = "instructor_accounts_email_unique";

/** One row per Instructor Account; the email is stored already normalised. */
export const instructorAccounts = pgTable("instructor_accounts", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  passwordHash: text("password_hash").notNull(),
  failedSignInCount: integer("failed_sign_in_count").notNull().default(0),
  lockedUntil: timestampTz("locked_until"),
  createdAt: timestampTz("created_at").notNull(),
}, table => [
  unique(INSTRUCTOR_ACCOUNTS_EMAIL_UNIQUE).on(table.email),
]);

/** The primary key a second registration of the same Pack Version violates. */
export const PACK_VERSIONS_PKEY = "pack_versions_pkey";

/** `BoardConfig.adjacencyRule` (curriculum-pack.types.ts). */
export const adjacencyRule = pgEnum("adjacency_rule", ["chebyshev-8", "orthogonal-4"]);

/**
 * One row per Pack Version. Only the archive columns ever change after the
 * version is registered; every child table below is written once, with it.
 * `created_by` is not a foreign key: older versions hold an instructor
 * session id there, and packs never reference Instructor Accounts (Q9).
 */
export const packVersions = pgTable("pack_versions", {
  packId: text("pack_id").notNull(),
  version: text("version").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  boardRows: smallint("board_rows").notNull(),
  boardCols: smallint("board_cols").notNull(),
  boardMinChainLength: smallint("board_min_chain_length").notNull(),
  boardAdjacencyRule: adjacencyRule("board_adjacency_rule").notNull(),
  rubricEvaluatorPersona: text("rubric_evaluator_persona").notNull(),
  rubricSubjectDomain: text("rubric_subject_domain").notNull(),
  /**
   * How many rows `calibrationBoardCardIds` has; null when the rubric has no
   * calibration board (tells `undefined` apart from `[]` and keeps empty rows).
   */
  calibrationBoardRowCount: integer("calibration_board_row_count"),
  /** False for `assessmentInstrument: null`, true for `{ questions: [] }`. */
  hasAssessmentInstrument: boolean("has_assessment_instrument").notNull(),
  /** False for `perceptionSurvey: null`, true for `{ items: [] }`. */
  hasPerceptionSurvey: boolean("has_perception_survey").notNull(),
  isSystemPack: boolean("is_system_pack").notNull().default(false),
  isArchived: boolean("is_archived").notNull().default(false),
  createdBy: text("created_by"),
  authorName: text("author_name"),
  createdAt: timestampTz("created_at").notNull(),
  archivedAt: timestampTz("archived_at"),
  archivedBy: text("archived_by"),
  unarchivedAt: timestampTz("unarchived_at"),
  unarchivedBy: text("unarchived_by"),
}, table => [
  primaryKey({
    name: PACK_VERSIONS_PKEY,
    columns: [table.packId, table.version],
  }),
]);

/** A child row belongs to one Pack Version and goes with it. */
function packVersionChild(name: string, table: { packId: AnyPgColumn; version: AnyPgColumn }) {
  return foreignKey({
    name,
    columns: [table.packId, table.version],
    foreignColumns: [packVersions.packId, packVersions.version],
  }).onDelete("cascade");
}

export const packDomains = pgTable("pack_domains", {
  packId: text("pack_id").notNull(),
  version: text("version").notNull(),
  domainId: text("domain_id").notNull(),
  position: integer("position").notNull(),
  label: text("label").notNull(),
  description: text("description").notNull(),
}, table => [
  primaryKey({
    name: "pack_domains_pkey",
    columns: [table.packId, table.version, table.domainId],
  }),
  packVersionChild("pack_domains_pack_version_fk", table),
]);

export const packCards = pgTable("pack_cards", {
  packId: text("pack_id").notNull(),
  version: text("version").notNull(),
  cardId: text("card_id").notNull(),
  position: integer("position").notNull(),
  verbatimLabel: text("verbatim_label").notNull(),
  displayLabel: text("display_label").notNull(),
  aliases: text("aliases").array().notNull().default(sql`'{}'::text[]`),
  domainId: text("domain_id").notNull(),
  summary: text("summary").notNull(),
}, table => [
  primaryKey({
    name: "pack_cards_pkey",
    columns: [table.packId, table.version, table.cardId],
  }),
  packVersionChild("pack_cards_pack_version_fk", table),
]);

/** `adjudicationRubric.chainContinuityCriteria`, in order. */
export const packRubricCriteria = pgTable("pack_rubric_criteria", {
  packId: text("pack_id").notNull(),
  version: text("version").notNull(),
  position: integer("position").notNull(),
  criterion: text("criterion").notNull(),
}, table => [
  primaryKey({
    name: "pack_rubric_criteria_pkey",
    columns: [table.packId, table.version, table.position],
  }),
  packVersionChild("pack_rubric_criteria_pack_version_fk", table),
]);

/** `adjudicationRubric.calibrationBoardCardIds[row][col]`. */
export const packCalibrationBoardCells = pgTable("pack_calibration_board_cells", {
  packId: text("pack_id").notNull(),
  version: text("version").notNull(),
  row: integer("row").notNull(),
  col: integer("col").notNull(),
  cardId: text("card_id").notNull(),
}, table => [
  primaryKey({
    name: "pack_calibration_board_cells_pkey",
    columns: [
      table.packId,
      table.version,
      table.row,
      table.col,
    ],
  }),
  packVersionChild("pack_calibration_board_cells_pack_version_fk", table),
]);

export const packCalibrationExamples = pgTable("pack_calibration_examples", {
  packId: text("pack_id").notNull(),
  version: text("version").notNull(),
  exampleId: text("example_id").notNull(),
  position: integer("position").notNull(),
  title: text("title").notNull(),
  narrativeExplanation: text("narrative_explanation").notNull(),
  isValid: boolean("is_valid").notNull(),
  invalidReason: text("invalid_reason"),
  keywordIds: text("keyword_ids").array().notNull().default(sql`'{}'::text[]`),
}, table => [
  primaryKey({
    name: "pack_calibration_examples_pkey",
    columns: [table.packId, table.version, table.exampleId],
  }),
  packVersionChild("pack_calibration_examples_pack_version_fk", table),
]);

/** A calibration example's path, one grid cell per row, in order. */
export const packCalibrationExamplePath = pgTable("pack_calibration_example_path", {
  packId: text("pack_id").notNull(),
  version: text("version").notNull(),
  exampleId: text("example_id").notNull(),
  position: integer("position").notNull(),
  row: integer("row").notNull(),
  col: integer("col").notNull(),
}, table => [
  primaryKey({
    name: "pack_calibration_example_path_pkey",
    columns: [
      table.packId,
      table.version,
      table.exampleId,
      table.position,
    ],
  }),
  foreignKey({
    name: "pack_calibration_example_path_example_fk",
    columns: [table.packId, table.version, table.exampleId],
    foreignColumns: [packCalibrationExamples.packId, packCalibrationExamples.version, packCalibrationExamples.exampleId],
  }).onDelete("cascade"),
]);

/** `assessmentInstrument.questions`; the fixed four options are four columns. */
export const packAssessmentQuestions = pgTable("pack_assessment_questions", {
  packId: text("pack_id").notNull(),
  version: text("version").notNull(),
  questionId: text("question_id").notNull(),
  position: integer("position").notNull(),
  bloomLevel: smallint("bloom_level").notNull(),
  stem: text("stem").notNull(),
  option0: text("option_0").notNull(),
  option1: text("option_1").notNull(),
  option2: text("option_2").notNull(),
  option3: text("option_3").notNull(),
  correctIndex: smallint("correct_index").notNull(),
  relatedKeywordIds: text("related_keyword_ids").array().notNull().default(sql`'{}'::text[]`),
  explanation: text("explanation").notNull(),
}, table => [
  primaryKey({
    name: "pack_assessment_questions_pkey",
    columns: [table.packId, table.version, table.questionId],
  }),
  packVersionChild("pack_assessment_questions_pack_version_fk", table),
  check("pack_assessment_questions_bloom_level_check", sql`${table.bloomLevel} in (2, 3)`),
  check("pack_assessment_questions_correct_index_check", sql`${table.correctIndex} between 0 and 3`),
]);

/** `perceptionSurvey.items`, in order. */
export const packSurveyItems = pgTable("pack_survey_items", {
  packId: text("pack_id").notNull(),
  version: text("version").notNull(),
  itemId: text("item_id").notNull(),
  position: integer("position").notNull(),
  prompt: text("prompt").notNull(),
}, table => [
  primaryKey({
    name: "pack_survey_items_pkey",
    columns: [table.packId, table.version, table.itemId],
  }),
  packVersionChild("pack_survey_items_pack_version_fk", table),
]);
