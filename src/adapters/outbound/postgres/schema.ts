import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  doublePrecision,
  foreignKey,
  index,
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
  /** Set by a password reset (ADR-0012); null until the first one. */
  passwordChangedAt: timestampTz("password_changed_at"),
}, table => [
  unique(INSTRUCTOR_ACCOUNTS_EMAIL_UNIQUE).on(table.email),
]);

/** The primary key a second Pending Sign-up for the same email violates. */
export const PENDING_SIGN_UPS_PKEY = "pending_sign_ups_pkey";

/**
 * One row per Pending Sign-up (ADR-0011), keyed by the normalised email. The
 * code is never stored plain: `code_hash` (HMAC-SHA-256) and
 * `code_ciphertext` (AES-256-GCM) both need SIGN_UP_CODE_SECRET. `sent_at`
 * holds the send times of the re-send window, oldest first. Not linked to
 * `instructor_accounts`: the account exists only after the code is verified.
 */
export const pendingSignUps = pgTable("pending_sign_ups", {
  email: text("email").primaryKey(),
  passwordHash: text("password_hash").notNull(),
  codeHash: text("code_hash").notNull(),
  codeCiphertext: text("code_ciphertext").notNull(),
  wrongTries: integer("wrong_tries").notNull().default(0),
  sentAt: timestampTz("sent_at").array().notNull().default(sql`'{}'::timestamptz[]`),
  lastSentAt: timestampTz("last_sent_at"),
  lastMessageId: text("last_message_id"),
  createdAt: timestampTz("created_at").notNull(),
  expiresAt: timestampTz("expires_at").notNull(),
  version: integer("version").notNull().default(0),
}, table => [
  index("pending_sign_ups_expires_at_idx").on(table.expiresAt),
]);

/** The primary key a second Password Reset for the same email violates. */
export const PASSWORD_RESETS_PKEY = "password_resets_pkey";

/**
 * One row per Password Reset (ADR-0012), keyed by the account's normalised
 * email. Only `code_hash` is stored (HMAC-SHA-256 under a key derived from
 * SIGN_UP_CODE_SECRET); asking again replaces it. Not a foreign key to
 * `instructor_accounts`, like `pending_sign_ups`: accounts are never deleted,
 * and confirm treats a missing account as no reset.
 */
export const passwordResets = pgTable("password_resets", {
  email: text("email").primaryKey(),
  accountId: text("account_id").notNull(),
  codeHash: text("code_hash").notNull(),
  wrongTries: integer("wrong_tries").notNull().default(0),
  sentAt: timestampTz("sent_at").array().notNull().default(sql`'{}'::timestamptz[]`),
  lastSentAt: timestampTz("last_sent_at"),
  lastMessageId: text("last_message_id"),
  createdAt: timestampTz("created_at").notNull(),
  expiresAt: timestampTz("expires_at").notNull(),
  version: integer("version").notNull().default(0),
}, table => [
  index("password_resets_expires_at_idx").on(table.expiresAt),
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

/* ------------------------------------------------------------------------ */
/* Game Sessions: one `game_sessions` header row and eleven child tables.    */
/* ------------------------------------------------------------------------ */

/** The unique constraint a second session with the same Room Code violates. */
export const GAME_SESSIONS_ROOM_CODE_UNIQUE = "game_sessions_room_code_unique";

/** `SessionMode` (game-session.types.ts). */
export const sessionMode = pgEnum("session_mode", ["solo", "classroom", "study-rct"]);

/** `AdjudicationMode` (game-session.types.ts). */
export const adjudicationMode = pgEnum("adjudication_mode", ["ai", "peer-instructor", "hybrid"]);

/** `PhaseIdentifier`, in `PHASE_ORDER` (game-session.types.ts). A new phase needs an `ALTER TYPE … ADD VALUE` migration. */
export const phaseIdentifier = pgEnum("phase_identifier", [
  "pretest",
  "trial-orientation",
  "round-1:chain-mapping",
  "round-1:peer-adjudication",
  "round-1:round-summary",
  "round-2:chain-mapping",
  "round-2:peer-adjudication",
  "round-2:round-summary",
  "posttest",
  "feedback-survey",
  "completed",
]);

/** `AssessmentStage` (game-session.types.ts). */
export const assessmentStage = pgEnum("assessment_stage", ["pretest", "posttest"]);

/** `ChainStatus` (concept-chain.ts). */
export const chainStatus = pgEnum("chain_status", ["pending-review", "approved", "rejected"]);

/** `PeerVote.decision` (concept-chain.ts). */
export const peerVoteDecision = pgEnum("peer_vote_decision", ["approve", "challenge"]);

/** `ChainVerdict.decidedBy` (concept-chain.ts). */
export const verdictDecidedBy = pgEnum("verdict_decided_by", ["peer-consensus", "ai", "instructor"]);

/**
 * One row per Game Session: every scalar of the snapshot. `version` is the
 * optimistic-concurrency counter every save checks and increments first.
 * `pack_id`/`pack_version` and `owner_account_id` are plain text, not
 * foreign keys: aggregates reference each other by id only (Q9).
 */
export const gameSessions = pgTable("game_sessions", {
  id: text("id").primaryKey(),
  roomCode: text("room_code").notNull(),
  packId: text("pack_id").notNull(),
  packVersion: text("pack_version"),
  ownerAccountId: text("owner_account_id"),
  mode: sessionMode("mode").notNull(),
  adjudicationMode: adjudicationMode("adjudication_mode").notNull(),
  /** `timerConfig.*`: null makes the phase instructor-driven. */
  pretestSec: integer("pretest_sec"),
  trialOrientationSec: integer("trial_orientation_sec"),
  roundMappingSec: integer("round_mapping_sec"),
  roundAdjudicationSec: integer("round_adjudication_sec"),
  posttestSec: integer("posttest_sec"),
  feedbackSurveySec: integer("feedback_survey_sec"),
  currentPhase: phaseIdentifier("current_phase").notNull(),
  phaseStartedAt: timestampTz("phase_started_at").notNull(),
  extendedPhaseEndsAt: timestampTz("extended_phase_ends_at"),
  activeRoundNumber: smallint("active_round_number"),
  createdAt: timestampTz("created_at").notNull(),
  creationSeed: text("creation_seed"),
  includeSurvey: boolean("include_survey").notNull().default(true),
  version: integer("version").notNull().default(0),
}, table => [
  unique(GAME_SESSIONS_ROOM_CODE_UNIQUE).on(table.roomCode),
  check("game_sessions_active_round_number_check", sql`${table.activeRoundNumber} in (1, 2)`),
]);

/** A child row belongs to one Game Session and goes with it. */
function gameSessionChild(name: string, table: { sessionId: AnyPgColumn }) {
  return foreignKey({
    name,
    columns: [table.sessionId],
    foreignColumns: [gameSessions.id],
  }).onDelete("cascade");
}

/** `participants[]`, in join order. */
export const sessionParticipants = pgTable("session_participants", {
  sessionId: text("session_id").notNull(),
  participantId: text("participant_id").notNull(),
  position: integer("position").notNull(),
  displayName: text("display_name").notNull(),
  joinedAt: timestampTz("joined_at").notNull(),
  leftAt: timestampTz("left_at"),
}, table => [
  primaryKey({
    name: "session_participants_pkey",
    columns: [table.sessionId, table.participantId],
  }),
  gameSessionChild("session_participants_session_fk", table),
]);

/** `roundBoards[]`: at most one board per Gameplay Round. */
export const roundBoards = pgTable("round_boards", {
  sessionId: text("session_id").notNull(),
  roundNumber: smallint("round_number").notNull(),
  position: integer("position").notNull(),
  seed: text("seed").notNull(),
  rows: smallint("rows").notNull(),
  cols: smallint("cols").notNull(),
  minChainLength: smallint("min_chain_length").notNull(),
}, table => [
  primaryKey({
    name: "round_boards_pkey",
    columns: [table.sessionId, table.roundNumber],
  }),
  gameSessionChild("round_boards_session_fk", table),
  check("round_boards_round_number_check", sql`${table.roundNumber} in (1, 2)`),
]);

/**
 * `roundBoards[].cells[row][col]`: a copy of the Keyword Card dealt there,
 * deliberately not a reference to `pack_cards` (later pack changes never
 * alter a dealt board).
 */
export const roundBoardCells = pgTable("round_board_cells", {
  sessionId: text("session_id").notNull(),
  roundNumber: smallint("round_number").notNull(),
  row: smallint("row").notNull(),
  col: smallint("col").notNull(),
  cardId: text("card_id").notNull(),
  verbatimLabel: text("verbatim_label").notNull(),
  displayLabel: text("display_label").notNull(),
  aliases: text("aliases").array().notNull().default(sql`'{}'::text[]`),
  domainId: text("domain_id").notNull(),
  summary: text("summary").notNull(),
}, table => [
  primaryKey({
    name: "round_board_cells_pkey",
    columns: [
      table.sessionId,
      table.roundNumber,
      table.row,
      table.col,
    ],
  }),
  foreignKey({
    name: "round_board_cells_board_fk",
    columns: [table.sessionId, table.roundNumber],
    foreignColumns: [roundBoards.sessionId, roundBoards.roundNumber],
  }).onDelete("cascade"),
]);

/**
 * `chains[]`, in submission order. `keyword_ids` and the path are separate
 * lists: a session without a board keeps the client's keyword ids, which
 * need not match the path's length.
 */
export const conceptChains = pgTable("concept_chains", {
  sessionId: text("session_id").notNull(),
  chainId: text("chain_id").notNull(),
  position: integer("position").notNull(),
  participantId: text("participant_id").notNull(),
  roundNumber: smallint("round_number").notNull(),
  narrativeExplanation: text("narrative_explanation").notNull(),
  status: chainStatus("status").notNull(),
  submittedAt: timestampTz("submitted_at").notNull(),
  keywordIds: text("keyword_ids").array().notNull().default(sql`'{}'::text[]`),
  stepRationales: text("step_rationales").array().notNull().default(sql`'{}'::text[]`),
}, table => [
  primaryKey({
    name: "concept_chains_pkey",
    columns: [table.sessionId, table.chainId],
  }),
  gameSessionChild("concept_chains_session_fk", table),
  check("concept_chains_round_number_check", sql`${table.roundNumber} in (1, 2)`),
]);

/** A chain's child row goes with its chain. */
function conceptChainChild(name: string, table: { sessionId: AnyPgColumn; chainId: AnyPgColumn }) {
  return foreignKey({
    name,
    columns: [table.sessionId, table.chainId],
    foreignColumns: [conceptChains.sessionId, conceptChains.chainId],
  }).onDelete("cascade");
}

/** A chain's path, one grid cell per row, in order. */
export const conceptChainPath = pgTable("concept_chain_path", {
  sessionId: text("session_id").notNull(),
  chainId: text("chain_id").notNull(),
  position: integer("position").notNull(),
  row: smallint("row").notNull(),
  col: smallint("col").notNull(),
}, table => [
  primaryKey({
    name: "concept_chain_path_pkey",
    columns: [table.sessionId, table.chainId, table.position],
  }),
  conceptChainChild("concept_chain_path_chain_fk", table),
]);

/** A chain's peer votes: one per voter, a later vote replacing the earlier one in place. */
export const chainPeerVotes = pgTable("chain_peer_votes", {
  sessionId: text("session_id").notNull(),
  chainId: text("chain_id").notNull(),
  voterParticipantId: text("voter_participant_id").notNull(),
  position: integer("position").notNull(),
  decision: peerVoteDecision("decision").notNull(),
  /** Null when the vote has no comment (an absent `comment`). */
  comment: text("comment"),
  votedAt: timestampTz("voted_at").notNull(),
}, table => [
  primaryKey({
    name: "chain_peer_votes_pkey",
    columns: [table.sessionId, table.chainId, table.voterParticipantId],
  }),
  conceptChainChild("chain_peer_votes_chain_fk", table),
]);

/** A chain's verdict (Instructor Final Ruling, AI or peer consensus); no row while it has none. */
export const chainVerdicts = pgTable("chain_verdicts", {
  sessionId: text("session_id").notNull(),
  chainId: text("chain_id").notNull(),
  isApproved: boolean("is_approved").notNull(),
  isLocked: boolean("is_locked").notNull(),
  /** Null for an absent `feedback`. */
  feedback: text("feedback"),
  /** Null for an absent `qualityScore`. */
  qualityScore: doublePrecision("quality_score"),
  decidedBy: verdictDecidedBy("decided_by").notNull(),
  decidedAt: timestampTz("decided_at").notNull(),
}, table => [
  primaryKey({
    name: "chain_verdicts_pkey",
    columns: [table.sessionId, table.chainId],
  }),
  conceptChainChild("chain_verdicts_chain_fk", table),
]);

/** `assessments[]`: one Pretest and one Posttest per participant at most. */
export const assessmentAttempts = pgTable("assessment_attempts", {
  sessionId: text("session_id").notNull(),
  participantId: text("participant_id").notNull(),
  stage: assessmentStage("stage").notNull(),
  position: integer("position").notNull(),
  submittedAt: timestampTz("submitted_at").notNull(),
}, table => [
  primaryKey({
    name: "assessment_attempts_pkey",
    columns: [table.sessionId, table.participantId, table.stage],
  }),
  gameSessionChild("assessment_attempts_session_fk", table),
]);

/** An attempt's answers, in the order of its Map. */
export const assessmentAnswers = pgTable("assessment_answers", {
  sessionId: text("session_id").notNull(),
  participantId: text("participant_id").notNull(),
  stage: assessmentStage("stage").notNull(),
  questionId: text("question_id").notNull(),
  position: integer("position").notNull(),
  /** The chosen option 0-3; null means "I don't know" (`"I_DONT_KNOW"`). */
  selectedIndex: smallint("selected_index"),
}, table => [
  primaryKey({
    name: "assessment_answers_pkey",
    columns: [
      table.sessionId,
      table.participantId,
      table.stage,
      table.questionId,
    ],
  }),
  foreignKey({
    name: "assessment_answers_attempt_fk",
    columns: [table.sessionId, table.participantId, table.stage],
    foreignColumns: [assessmentAttempts.sessionId, assessmentAttempts.participantId, assessmentAttempts.stage],
  }).onDelete("cascade"),
  check("assessment_answers_selected_index_check", sql`${table.selectedIndex} between 0 and 3`),
]);

/** `surveyResponses[]`: one perception survey response per participant at most. */
export const surveyResponses = pgTable("survey_responses", {
  sessionId: text("session_id").notNull(),
  participantId: text("participant_id").notNull(),
  position: integer("position").notNull(),
  /** Null for an absent `comments`. */
  comments: text("comments"),
  submittedAt: timestampTz("submitted_at").notNull(),
}, table => [
  primaryKey({
    name: "survey_responses_pkey",
    columns: [table.sessionId, table.participantId],
  }),
  gameSessionChild("survey_responses_session_fk", table),
]);

/** A survey response's Likert ratings, in the order of its Map. */
export const surveyRatings = pgTable("survey_ratings", {
  sessionId: text("session_id").notNull(),
  participantId: text("participant_id").notNull(),
  itemId: text("item_id").notNull(),
  position: integer("position").notNull(),
  rating: smallint("rating").notNull(),
}, table => [
  primaryKey({
    name: "survey_ratings_pkey",
    columns: [table.sessionId, table.participantId, table.itemId],
  }),
  foreignKey({
    name: "survey_ratings_response_fk",
    columns: [table.sessionId, table.participantId],
    foreignColumns: [surveyResponses.sessionId, surveyResponses.participantId],
  }).onDelete("cascade"),
  check("survey_ratings_rating_check", sql`${table.rating} between 1 and 5`),
]);
