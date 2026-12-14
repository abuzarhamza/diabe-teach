import { Schema } from "mongoose";
import { PHASE_ORDER } from "../../../domain/game-session/game-session.types.js";

export const GAME_SESSION_MODEL_NAME = "GameSession";
export const GAME_SESSIONS_COLLECTION = "game_sessions";

const gridCoordSchema = new Schema(
  {
    row: { type: Number, required: true },
    col: { type: Number, required: true },
  },
  { _id: false },
);

const peerVoteSchema = new Schema(
  {
    voterParticipantId: { type: String, required: true },
    decision: {
      type: String,
      enum: ["approve", "challenge"],
      required: true,
    },
    comment: { type: String },
    votedAt: { type: Date, required: true },
  },
  { _id: false },
);

const chainVerdictSchema = new Schema(
  {
    isApproved: { type: Boolean, required: true },
    isLocked: { type: Boolean, required: true },
    feedback: { type: String },
    qualityScore: { type: Number },
    decidedBy: {
      type: String,
      enum: ["peer-consensus", "ai", "instructor"],
      required: true,
    },
    decidedAt: { type: Date, required: true },
  },
  { _id: false },
);

const conceptChainSchema = new Schema(
  {
    chainId: { type: String, required: true },
    participantId: { type: String, required: true },
    roundNumber: {
      type: Number,
      enum: [1, 2],
      required: true,
    },
    path: {
      type: [gridCoordSchema],
      required: true,
    },
    keywordIds: {
      type: [String],
      required: true,
    },
    narrativeExplanation: { type: String, required: true },
    stepRationales: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: ["pending-review", "approved", "rejected"],
      default: "pending-review",
    },
    peerVotes: {
      type: [peerVoteSchema],
      default: [],
    },
    verdict: { type: chainVerdictSchema, default: null },
    submittedAt: { type: Date, required: true },
  },
  { _id: false },
);

const keywordCardSnapshotSchema = new Schema(
  {
    id: { type: String, required: true },
    verbatimLabel: { type: String, required: true },
    displayLabel: { type: String, required: true },
    aliases: {
      type: [String],
      default: [],
    },
    domainId: { type: String, required: true },
    summary: { type: String, required: true },
  },
  { _id: false },
);

// One Gameplay Round's dealt board: cells[row][col] holds a card snapshot.
const roundBoardSchema = new Schema(
  {
    roundNumber: {
      type: Number,
      enum: [1, 2],
      required: true,
    },
    seed: { type: String, required: true },
    rows: { type: Number, required: true },
    cols: { type: Number, required: true },
    // Absent on boards stored before boards carried it; read as 4.
    minChainLength: { type: Number },
    cells: {
      type: [
        [keywordCardSnapshotSchema],
      ],
      required: true,
    },
  },
  { _id: false },
);

const participantSchema = new Schema(
  {
    participantId: { type: String, required: true },
    displayName: { type: String, required: true },
    joinedAt: { type: Date, required: true },
    leftAt: { type: Date, default: null },
  },
  { _id: false },
);

// Not `required`: Mongoose's required validator rejects `null`, which marks an
// instructor-driven (untimed) phase. The domain always writes every field.
const timerConfigSchema = new Schema(
  {
    pretestSec: { type: Number },
    trialOrientationSec: { type: Number },
    roundMappingSec: { type: Number },
    roundAdjudicationSec: { type: Number },
    posttestSec: { type: Number },
    feedbackSurveySec: { type: Number },
  },
  { _id: false },
);

const assessmentAttemptSchema = new Schema(
  {
    participantId: { type: String, required: true },
    stage: {
      type: String,
      enum: ["pretest", "posttest"],
      required: true,
    },
    answers: { type: Schema.Types.Mixed, required: true },
    submittedAt: { type: Date, required: true },
  },
  { _id: false },
);

const surveyResponseSchema = new Schema(
  {
    participantId: { type: String, required: true },
    responses: { type: Schema.Types.Mixed, required: true },
    comments: { type: String },
    submittedAt: { type: Date, required: true },
  },
  { _id: false },
);

export const gameSessionSchema = new Schema(
  {
    _id: { type: String, required: true },
    roomCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    packId: { type: String, required: true },
    // The pinned Pack Version. Sessions stored before pinning have none and
    // read the pack's latest version.
    packVersion: { type: String, default: null },
    // The Instructor Account that started the session; null for solo
    // sessions and for sessions stored before accounts existed.
    ownerAccountId: { type: String, default: null },
    mode: {
      type: String,
      enum: ["solo", "classroom", "study-rct"],
      required: true,
    },
    adjudicationMode: {
      type: String,
      enum: ["ai", "peer-instructor", "hybrid"],
      required: true,
    },
    timerConfig: { type: timerConfigSchema, required: true },
    currentPhase: {
      type: String,
      enum: [...PHASE_ORDER],
      default: "pretest",
    },
    phaseStartedAt: { type: Date, required: true },
    // The current phase's deadline after an instructor extension; absent on
    // sessions stored before extensions (loaded as null).
    extendedPhaseEndsAt: { type: Date, default: null },
    participants: {
      type: [participantSchema],
      default: [],
    },
    activeRoundNumber: {
      type: Number,
      enum: [1, 2, null],
      default: null,
    },
    chains: {
      type: [conceptChainSchema],
      default: [],
    },
    assessments: {
      type: [assessmentAttemptSchema],
      default: [],
    },
    surveyResponses: {
      type: [surveyResponseSchema],
      default: [],
    },
    // Legacy single survey response, kept so old documents load; written as null.
    surveyResponse: { type: surveyResponseSchema, default: null },
    createdAt: { type: Date, required: true },
    // Round 1's board seed given at creation. Sessions stored before boards
    // have neither field and load with no seed and no boards.
    creationSeed: { type: String, default: null },
    // Whether the game ends with the feedback survey. Sessions stored before
    // the choice existed have no field and load as true.
    includeSurvey: { type: Boolean, default: true },
    roundBoards: {
      type: [roundBoardSchema],
      default: [],
    },
    // Optimistic-concurrency version. Sessions stored before it existed have
    // no value and are read as 0.
    version: { type: Number },
  },
  {
    collection: GAME_SESSIONS_COLLECTION,
    timestamps: false,
  },
);
