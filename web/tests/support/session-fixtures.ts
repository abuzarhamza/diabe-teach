// Contract-shaped Game Session bodies (docs/api/openapi.yaml PublicSessionState, JoinSessionResponse and
// CreateSessionResponse) for the fake fetch, shared by the game-session screen tests.

import type { SessionRole } from "../../src/domain/session-phase.ts";
import type { FakeReply } from "./fake-fetch.ts";
import { packDetail, packDetailReply } from "./pack-fixtures.ts";

export const SEATS_KEY = "cc-session-seats-v1";

export interface Learner {
  participantId: string;
  displayName: string;
  leftAt?: string | null;
  surveySubmitted?: boolean;
}

export const asha: Learner = { participantId: "par_asha", displayName: "Asha" };
export const bilal: Learner = { participantId: "par_bilal", displayName: "Bilal" };

// What a test may change in a state beyond its session, room code, learners and phase.
export interface SessionStateOverrides {
  mode?: "classroom" | "solo" | "study-rct";
  packId?: string;
  packVersion?: string | null;
  activeRoundNumber?: 1 | 2 | null;
  phaseStartedAt?: string;
  phaseEndsAt?: string | null;
  activeBoard?: ReturnType<typeof boardView> | null;
  includeSurvey?: boolean;
}

export interface GridCell {
  row: number;
  col: number;
}

// The display labels of the 3 × 3 test board, row by row.
export const BOARD_LABELS = [
  ["Insulin", "GLUT4", "Glucose"],
  ["Liver", "Glycogen", "Glucagon"],
  ["Pancreas", "Beta cell", "HbA1c"],
];

// A docs/api/openapi.yaml BoardGridView: `labels[row][col]` become the cards' display labels (ids are the
// labels lower-cased and dashed).
export function boardView(minChainLength = 3, labels: string[][] = BOARD_LABELS, seed = "seed-r1") {
  return {
    seed,
    rows: labels.length,
    cols: labels[0]?.length ?? 0,
    minChainLength,
    cells: labels.map((row, r) => row.map((label, c) => ({
      row: r,
      col: c,
      card: {
        id: label.toLowerCase().replace(/\W+/g, "-"),
        verbatimLabel: label,
        displayLabel: label,
        aliases: [],
        domainId: "physiology",
        summary: `${label} card.`,
      },
    }))),
  };
}

// A docs/api/openapi.yaml SubmittedChainListItem on `board`, by `learner`, along `path`.
export function submittedChain(
  chainId: string,
  learner: Learner,
  path: GridCell[],
  overrides: Record<string, unknown> = {},
  board = boardView(),
) {
  return {
    chainId,
    sessionId: "ses_1",
    roundNumber: 1,
    participantId: learner.participantId,
    participantDisplayName: learner.displayName,
    path,
    keywordIds: path.map(c => board.cells[c.row]![c.col]!.card.id),
    narrativeExplanation: "Each step leads to the next.",
    chainLength: path.length,
    stepRationales: [],
    status: "pending-review",
    verdict: null as ReturnType<typeof instructorVerdict> | null,
    peerVotes: [] as ReturnType<typeof peerVote>[],
    submittedAt: "2026-11-27T09:01:00.000Z",
    ...overrides,
  };
}

// A docs/api/openapi.yaml PeerVoteRecord as listRoundChains gives it (with `voterDisplayName`). A vote
// without a comment has no `comment` key, as the server sends it.
export function peerVote(
  voter: Learner,
  decision: "approve" | "challenge",
  comment?: string,
  votedAt = "2026-11-27T09:20:00.000Z",
) {
  return {
    voterParticipantId: voter.participantId,
    voterDisplayName: voter.displayName,
    decision,
    ...(comment === undefined
      ? {}
      : { comment }),
    votedAt,
  };
}

// A docs/api/openapi.yaml AdjudicationVerdict as an Instructor Final Ruling writes it (locked, no score).
// Pass it with the matching `status` ("approved" or "rejected") in submittedChain's overrides.
export function instructorVerdict(isApproved: boolean, feedback: string, decidedAt = "2026-11-27T09:25:00.000Z") {
  return {
    isApproved,
    isLocked: true,
    feedback,
    decidedBy: "instructor",
    decidedAt,
  };
}

// A 200 adjudicateConceptChain reply: `{ chain }`, the base SubmittedChain (no display names). The web
// refetches the list instead of reading it, so the chain is given as is.
export function adjudicateReply(chain: Record<string, unknown>): FakeReply {
  return {
    status: 200,
    body: { chain },
  };
}

// A 200 listRoundChains reply: `{ roundNumber, chains }`.
export function chainsReply(roundNumber: number, chains: ReturnType<typeof submittedChain>[] = []): FakeReply {
  return {
    status: 200,
    body: { roundNumber, chains },
  };
}

// A docs/api/openapi.yaml PlayerRoundStanding: `rank` is the server's consecutive rank (equal learners get
// 1 and 2), `displayName` the server's name for the learner.
export function roundStanding(rank: number, learner: Learner, longest: number, approved: number, approvedChainIds: string[] = []) {
  return {
    rank,
    participantId: learner.participantId,
    displayName: learner.displayName,
    longestValidChainLength: longest,
    totalValidChainsCount: approved,
    approvedChainIds,
  };
}

// A 200 getRoundStandings reply: `{ roundNumber, isFinalized, standings }`, finalized as in a round summary.
export function standingsReply(roundNumber: number, standings: ReturnType<typeof roundStanding>[] = [], isFinalized = true): FakeReply {
  return {
    status: 200,
    body: { roundNumber, isFinalized, standings },
  };
}

// A 201 submitPerceptionSurvey reply: `{ participantId, recordedItemCount, submittedAt }`.
export function surveyReceiptReply(learner: Learner, recordedItemCount = 3, submittedAt = "2026-11-27T09:40:00.000Z"): FakeReply {
  return {
    status: 201,
    body: {
      participantId: learner.participantId,
      recordedItemCount,
      submittedAt,
    },
  };
}

// A docs/api/openapi.yaml PublicSessionState.
export function sessionState(
  sessionId: string,
  roomCode: string,
  learners: Learner[],
  currentPhase = "pretest",
  overrides: SessionStateOverrides = {},
) {
  const participants = learners.map(learner => ({
    participantId: learner.participantId,
    displayName: learner.displayName,
    joinedAt: "2026-11-27T09:00:00.000Z",
    leftAt: learner.leftAt ?? null,
    surveySubmitted: learner.surveySubmitted ?? false,
  }));
  return {
    sessionId,
    roomCode,
    packId: "diabe-teach",
    packVersion: "1.0.0",
    mode: "classroom",
    adjudicationMode: "peer-instructor",
    currentPhase,
    activeRoundNumber: null,
    phaseStartedAt: "2026-11-27T09:00:00.000Z",
    phaseEndsAt: "2026-11-27T09:15:00.000Z",
    activeBoard: null,
    participantCount: participants.filter(p => p.leftAt === null).length,
    participants,
    includeSurvey: true,
    ...overrides,
  };
}

// A 200 { state } reply (getGameSessionState and the phase actions).
export function stateReply(
  sessionId: string,
  roomCode: string,
  learners: Learner[],
  currentPhase?: string,
  overrides?: SessionStateOverrides,
): FakeReply {
  return {
    status: 200,
    body: {
      state: sessionState(sessionId, roomCode, learners, currentPhase, overrides),
    },
  };
}

// A 200 JoinSessionResponse: the learner is the only one in the room.
export function joinReply(sessionId: string, roomCode: string, learner: Learner, token: string): FakeReply {
  return {
    status: 200,
    body: {
      sessionId,
      participantId: learner.participantId,
      participantToken: token,
      state: sessionState(sessionId, roomCode, [learner]),
    },
  };
}

// A 201 CreateSessionResponse for a classroom game: no learner yet, no participant token, in the pretest.
export function createReply(sessionId: string, roomCode: string, instructorToken: string, overrides?: SessionStateOverrides): FakeReply {
  return {
    status: 201,
    body: {
      sessionId,
      roomCode,
      instructorToken,
      participantId: null,
      participantToken: null,
      state: sessionState(sessionId, roomCode, [], "pretest", { phaseEndsAt: null, ...overrides }),
    },
  };
}

// The Capability Tokens of a solo seat in these tests.
export const SOLO_TOKENS = { instructorToken: "cap.solo-instructor", participantToken: "cap.solo-player" };

// A Solo Practice game's state as soloPracticeRequest creates it: self-paced, no survey.
export const SOLO_STATE: SessionStateOverrides = { mode: "solo", phaseEndsAt: null, includeSurvey: false };

// A 201 CreateSessionResponse for a Solo Practice game: the creator is auto-joined as `learner` (the reply
// carries both Capability Tokens), self-paced, no survey, in the pretest.
export function soloCreateReply(sessionId: string, roomCode: string, learner: Learner, tokens = SOLO_TOKENS): FakeReply {
  return {
    status: 201,
    body: {
      sessionId,
      roomCode,
      instructorToken: tokens.instructorToken,
      participantId: learner.participantId,
      participantToken: tokens.participantToken,
      state: sessionState(sessionId, roomCode, [learner], "pretest", SOLO_STATE),
    },
  };
}

// This tab's stored seats, by sessionId.
export function storedSeats(): Record<string, unknown> {
  return JSON.parse(sessionStorage.getItem(SEATS_KEY) ?? "{}") as Record<string, unknown>;
}

// Puts a seat for `sessionId` in this tab's seat store, as joining (a learner), creating (the instructor) or
// Start Solo Practice (the solo player, Asha unless named) would, so a test can open /sessions/:sessionId
// directly.
export function seatIn(sessionId: string, role: SessionRole, learner: Learner | null = null): void {
  if (role === "solo") {
    soloSeatIn(sessionId, learner ?? asha);
    return;
  }
  sessionStorage.setItem(SEATS_KEY, JSON.stringify({
    ...storedSeats(),
    [sessionId]: {
      sessionId,
      role,
      token: role === "instructor"
        ? "cap.instructor"
        : `cap.${learner?.participantId ?? "learner"}`,
      participantId: learner?.participantId ?? null,
      displayName: learner?.displayName ?? null,
      roomCode: "K7Q2MX",
    },
  }));
}

// Puts `learner`'s Solo Practice seat for `sessionId` in this tab's seat store (SOLO_TOKENS), as Start Solo
// Practice would.
export function soloSeatIn(sessionId: string, learner: Learner): void {
  sessionStorage.setItem(SEATS_KEY, JSON.stringify({
    ...storedSeats(),
    [sessionId]: {
      sessionId,
      role: "solo",
      token: SOLO_TOKENS.participantToken,
      participantId: learner.participantId,
      displayName: learner.displayName,
      roomCode: "K7Q2MX",
      instructorToken: SOLO_TOKENS.instructorToken,
      participantToken: SOLO_TOKENS.participantToken,
    },
  }));
}

// A docs/api/openapi.yaml AssessmentStageSummary from its counts: percentages and the Uncertainty
// Calibration ratio are worked out as the server does (unrounded).
export function stageSummary(stage: "pretest" | "posttest", counts: { correct: number; wrong: number; iDontKnow: number }) {
  const total = counts.correct + counts.wrong + counts.iDontKnow;
  const percent = (n: number) => total === 0
    ? 0
    : n / total * 100;
  return {
    stage,
    totalQuestions: total,
    correctCount: counts.correct,
    wrongGuessCount: counts.wrong,
    iDontKnowCount: counts.iDontKnow,
    correctPercentage: percent(counts.correct),
    wrongGuessPercentage: percent(counts.wrong),
    iDontKnowPercentage: percent(counts.iDontKnow),
    uncertaintyCalibrationRatio: counts.iDontKnow + counts.wrong === 0
      ? 1
      : counts.iDontKnow / (counts.iDontKnow + counts.wrong),
  };
}

type StageSummary = ReturnType<typeof stageSummary>;

export interface LearnerReportOverrides {
  pretest?: StageSummary | null;
  posttest?: StageSummary | null;
  chainDiversityIndex?: number;
  neglectedKeywordIds?: string[];
}

// A docs/api/openapi.yaml LearnerMetacognitiveReport. With no stage given, no test was taken; the deltas
// are worked out from the stages, as the server does (null unless both exist).
export function learnerReport(learner: Learner, overrides: LearnerReportOverrides = {}) {
  const pretest = overrides.pretest ?? null;
  const posttest = overrides.posttest ?? null;
  const both = pretest !== null && posttest !== null;
  return {
    participantId: learner.participantId,
    pretest,
    posttest,
    knowledgeGainDelta: both
      ? posttest.correctPercentage - pretest.correctPercentage
      : null,
    guessingReductionDelta: both
      ? pretest.wrongGuessPercentage - posttest.wrongGuessPercentage
      : null,
    chainDiversityIndex: overrides.chainDiversityIndex ?? 0,
    neglectedKeywordIds: overrides.neglectedKeywordIds ?? [],
  };
}

// A docs/api/openapi.yaml RoundNeglectHeatmap: `labels[row][col]` are the dealt cards (ids as in
// boardView) and `counts[row][col]` how many cohort learners never used each (0 when left out).
export function roundHeatmap(roundNumber: number, labels: string[][] = BOARD_LABELS, counts: number[][] = []) {
  return {
    roundNumber,
    rows: labels.length,
    cols: labels[0]?.length ?? 0,
    cells: labels.map((row, r) => row.map((label, c) => ({
      row: r,
      col: c,
      keywordId: label.toLowerCase().replace(/\W+/g, "-"),
      displayLabel: label,
      neglectCount: counts[r]?.[c] ?? 0,
    }))),
  };
}

// A docs/api/openapi.yaml CohortAnalyticsReport: by default two learners, no test taken, no board dealt.
export function cohortSummary(overrides: Record<string, unknown> = {}) {
  return {
    sessionId: "ses_1",
    participantCount: 2,
    pretestCohortMeanPercentage: null as number | null,
    posttestCohortMeanPercentage: null as number | null,
    posttestWrongGuessMeanPercentage: null as number | null,
    posttestIDontKnowMeanPercentage: null as number | null,
    meanChainDiversityIndex: 0,
    boardNeglectHeatmap: [] as number[][],
    roundNeglectHeatmaps: [] as ReturnType<typeof roundHeatmap>[],
    ...overrides,
  };
}

// A 200 getSessionAnalytics reply for a learner's token: their own report and the cohort summary.
export function learnerAnalyticsReply(report: ReturnType<typeof learnerReport>, cohort = cohortSummary()): FakeReply {
  return {
    status: 200,
    body: { role: "participant", participantReport: report, cohortSummary: cohort },
  };
}

// A 200 getSessionAnalytics reply for the instructor's token: the cohort summary only.
export function instructorAnalyticsReply(cohort = cohortSummary()): FakeReply {
  return {
    status: 200,
    body: { role: "instructor", cohortSummary: cohort },
  };
}

// The reply the Lobby and the trial round need for How to play: the default state's pinned
// diabe-teach 1.0.0.
export function pinnedPackReplies(): Record<string, FakeReply> {
  return {
    "GET /api/v1/packs/diabe-teach/versions/1.0.0": packDetailReply(packDetail({ id: "diabe-teach", version: "1.0.0" })),
  };
}

// The replies a learner's Results needs at `completed` (the default state's pinned diabe-teach 1.0.0):
// an empty report, the cohort summary and the pinned Pack Version.
export function learnerResultsReplies(learner: Learner, sessionId = "ses_1"): Record<string, FakeReply> {
  return {
    [`GET /api/v1/sessions/${sessionId}/analytics`]: learnerAnalyticsReply(learnerReport(learner)),
    "GET /api/v1/packs/diabe-teach/versions/1.0.0": packDetailReply(packDetail({ id: "diabe-teach", version: "1.0.0" })),
  };
}

// The replies the teacher's Results needs at `completed` (the default state's pinned diabe-teach 1.0.0):
// the cohort summary and the pinned Pack Version.
export function instructorResultsReplies(cohort = cohortSummary(), sessionId = "ses_1"): Record<string, FakeReply> {
  return {
    [`GET /api/v1/sessions/${sessionId}/analytics`]: instructorAnalyticsReply(cohort),
    "GET /api/v1/packs/diabe-teach/versions/1.0.0": packDetailReply(packDetail({ id: "diabe-teach", version: "1.0.0" })),
  };
}
