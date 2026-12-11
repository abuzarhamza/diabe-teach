// Game Session calls (docs/api/openapi.yaml, tag Sessions). Creating a classroom game sends the teacher's
// Account Token (AccountAuth); in-game routes send the session seat's Capability Token (BearerAuth), never
// the Account Token (ADR-0007).

import type { ChainSubmission, Cell as GridCoord } from "../domain/chain-path.ts";
import type { SurveySubmission } from "../domain/feedback-survey.ts";
import type { SeatAction } from "../domain/seat-token.ts";
import type { PhaseIdentifier } from "../domain/session-phase.ts";
import type { ApiAuth } from "./http-client.ts";
import type { KeywordCard } from "./packs-api.ts";
import type { SessionSeat } from "./session-seat-store.ts";
import { seatToken } from "../domain/seat-token.ts";
import { accountAuth, ApiHttpError, apiRequest } from "./http-client.ts";
import { readSeat, saveSeat } from "./session-seat-store.ts";

// docs/api/openapi.yaml SessionParticipantView.
export interface SessionParticipantView {
  participantId: string;
  displayName: string;
  joinedAt: string;
  // null while the learner is still in the session.
  leftAt: string | null;
  // True once this learner's perception survey is recorded (the answers themselves are never readable).
  surveySubmitted: boolean;
}

// docs/api/openapi.yaml BoardCellView: the Keyword Card at one cell of a round's board.
export interface BoardCellView {
  row: number;
  col: number;
  card: KeywordCard;
}

// docs/api/openapi.yaml BoardGridView: the round's dealt board, `cells[row][col]`. `minChainLength` is the
// Pinned Pack Version's minimum, recorded when the board was dealt; the server checks chains against it.
export interface BoardGridView {
  seed: string;
  rows: number;
  cols: number;
  minChainLength: number;
  cells: BoardCellView[][];
}

// docs/api/openapi.yaml PublicSessionState. `activeBoard` is null outside a Gameplay Round, and for a
// legacy round dealt before the server dealt boards.
export interface PublicSessionState {
  sessionId: string;
  roomCode: string;
  packId: string;
  packVersion?: string | null;
  mode: "solo" | "classroom" | "study-rct";
  adjudicationMode: "ai" | "peer-instructor" | "hybrid";
  currentPhase: PhaseIdentifier;
  activeRoundNumber?: 1 | 2 | null;
  phaseStartedAt: string;
  phaseEndsAt: string | null;
  activeBoard: BoardGridView | null;
  participantCount: number;
  participants: SessionParticipantView[];
  // The teacher's Game Setup choice: whether the game ends with the feedback survey. The server does not
  // enforce it; the web's Next follows it at Round 2's end (react-survey spec).
  includeSurvey: boolean;
}

interface JoinSessionResponse {
  sessionId: string;
  participantId: string;
  participantToken: string;
  state: PublicSessionState;
}

export interface JoinedSession {
  seat: SessionSeat;
  state: PublicSessionState;
}

// POST /api/v1/sessions/join (200): no token. The room code is trimmed and upper-cased (as the server
// reads it) and the name trimmed. The learner's Capability Token seat is saved under the new sessionId.
export async function joinSession(roomCode: string, displayName: string): Promise<JoinedSession> {
  const name = displayName.trim();
  const response = await apiRequest<JoinSessionResponse>("POST", "/api/v1/sessions/join", {
    body: {
      roomCode: roomCode.trim().toUpperCase(),
      displayName: name,
    },
  });
  const seat = saveSeat({
    sessionId: response.sessionId,
    role: "participant",
    token: response.participantToken,
    participantId: response.participantId,
    displayName: name,
    roomCode: response.state.roomCode,
  });
  return { seat, state: response.state };
}

// GET /api/v1/sessions/{sessionId} (200) with this tab's seat for that session (instructor or participant).
export async function getSessionState(sessionId: string): Promise<PublicSessionState> {
  const response = await apiRequest<{ state: PublicSessionState }>("GET", `/api/v1/sessions/${encodeURIComponent(sessionId)}`, {
    auth: seatAuth(sessionId, "read"),
  });
  return response.state;
}

// The Capability Token of this tab's seat for `sessionId` that `action` takes (a Solo Practice seat holds
// two, domain/seat-token.ts), or the 401 the server would give without a seat.
function seatAuth(sessionId: string, action: SeatAction): ApiAuth {
  const seat = readSeat(sessionId);
  if (!seat)
    throw new ApiHttpError(401, "UNAUTHORIZED_TOKEN", "Join this game with its room code first.");
  return {
    kind: "capability",
    token: seatToken(seat, action),
  };
}

// POST /api/v1/sessions/{sessionId}/phase (200), transitionSessionPhase, with `{ action: "advance" }` and
// this tab's instructor seat: moves the game to the next phase and returns its new state.
export async function advancePhase(sessionId: string): Promise<PublicSessionState> {
  const response = await apiRequest<{ state: PublicSessionState }>("POST", `/api/v1/sessions/${encodeURIComponent(sessionId)}/phase`, {
    body: { action: "advance" },
    auth: seatAuth(sessionId, "advance"),
  });
  return response.state;
}

// POST /api/v1/sessions/{sessionId}/phase/extend (200), extendSessionPhase, with `{ seconds: 60 }` and this
// tab's instructor seat. The server moves the deadline to max(phaseEndsAt, now) + 60 s, so an expired
// phase reopens.
export async function extendPhase(sessionId: string): Promise<PublicSessionState> {
  const response = await apiRequest<{ state: PublicSessionState }>("POST", `/api/v1/sessions/${encodeURIComponent(sessionId)}/phase/extend`, {
    body: { seconds: 60 },
    auth: seatAuth(sessionId, "extend"),
  });
  return response.state;
}

// POST /api/v1/sessions/{sessionId}/end (200), endGameSession, with no body and this tab's instructor seat:
// moves the game straight to `completed`.
export async function endSession(sessionId: string): Promise<PublicSessionState> {
  const response = await apiRequest<{ state: PublicSessionState }>("POST", `/api/v1/sessions/${encodeURIComponent(sessionId)}/end`, {
    auth: seatAuth(sessionId, "end"),
  });
  return response.state;
}

// POST /api/v1/sessions/{sessionId}/leave (200), leaveGameSession, with no body and this tab's participant
// seat: marks the learner as left (`leftAt`) and lowers the head count. Leaving again is a 200 no-op.
export async function leaveSession(sessionId: string): Promise<PublicSessionState> {
  const response = await apiRequest<{ state: PublicSessionState }>("POST", `/api/v1/sessions/${encodeURIComponent(sessionId)}/leave`, {
    auth: seatAuth(sessionId, "leave"),
  });
  return response.state;
}

// docs/api/openapi.yaml AdjudicationVerdict, as the server writes it: only these fields are ever set
// (never `adjudicatorType` or `overallFeedback`). An Instructor Final Ruling has `decidedBy: "instructor"`
// and `isLocked: true`.
export interface AdjudicationVerdict {
  isApproved: boolean;
  isLocked: boolean;
  decidedBy: "peer-consensus" | "ai" | "instructor";
  decidedAt: string;
  feedback?: string;
  qualityScore?: number;
}

// docs/api/openapi.yaml PeerVoteRecord with the list item's `voterDisplayName`. `comment` may be absent.
export interface PeerVote {
  voterParticipantId: string;
  voterDisplayName: string;
  decision: "approve" | "challenge";
  comment?: string | null;
  votedAt: string;
}

// docs/api/openapi.yaml SubmittedChain, as `listRoundChains` gives it (SubmittedChainListItem). Only the
// fields the views read are typed.
export interface SubmittedChainListItem {
  chainId: string;
  sessionId: string;
  roundNumber: number;
  participantId: string;
  participantDisplayName: string;
  path: GridCoord[];
  keywordIds: string[];
  narrativeExplanation: string;
  stepRationales?: string[];
  chainLength: number;
  status: "pending-review" | "approved" | "rejected";
  verdict: AdjudicationVerdict | null;
  peerVotes: PeerVote[];
  submittedAt: string;
}

export interface RoundChains {
  roundNumber: number;
  chains: SubmittedChainListItem[];
}

// POST /api/v1/sessions/{sessionId}/rounds/{roundNumber}/chains (201), submitConceptChain, with this tab's
// participant seat. The body is chain-path.ts `chainSubmission` (never the deprecated `keywordIds`). The
// reply's chain has no `stepRationales` (the server leaves them out); the round's list has them.
export async function submitChain(sessionId: string, roundNumber: number, submission: ChainSubmission): Promise<unknown> {
  const response = await apiRequest<{ chain: unknown }>("POST", roundChainsPath(sessionId, roundNumber), {
    body: submission,
    auth: seatAuth(sessionId, "submit-chain"),
  });
  return response.chain;
}

// GET /api/v1/sessions/{sessionId}/rounds/{roundNumber}/chains (200), listRoundChains, with this tab's seat
// (either role). A learner gets only their own chains until that round's peer review; the teacher gets all.
export async function listRoundChains(sessionId: string, roundNumber: number): Promise<RoundChains> {
  return apiRequest<RoundChains>("GET", roundChainsPath(sessionId, roundNumber), {
    auth: seatAuth(sessionId, "read"),
  });
}

// docs/api/openapi.yaml PlayerRoundStanding. `rank` is the server's consecutive rank (learners equal on
// both keys get different ranks), so the summary works out shared ranks itself (round-standings.ts).
// `cumulativeRationaleScore` is never sent.
export interface PlayerRoundStanding {
  rank: number;
  participantId: string;
  displayName?: string | null;
  longestValidChainLength: number;
  totalValidChainsCount: number;
  approvedChainIds: string[];
}

// docs/api/openapi.yaml getRoundStandings 200: only learners with an approved chain are listed. `isFinalized`
// is true from the round's summary on (the round's play is over, not a frozen list).
export interface RoundStandings {
  roundNumber: 1 | 2;
  isFinalized: boolean;
  standings: PlayerRoundStanding[];
}

// GET /api/v1/sessions/{sessionId}/rounds/{roundNumber}/standings (200), getRoundStandings, with this tab's
// seat (either role).
export async function getRoundStandings(sessionId: string, roundNumber: number): Promise<RoundStandings> {
  return apiRequest<RoundStandings>("GET", `/api/v1/sessions/${encodeURIComponent(sessionId)}/rounds/${roundNumber}/standings`, {
    auth: seatAuth(sessionId, "read"),
  });
}

// docs/api/openapi.yaml AdjudicateChainRequest, without `ai-evaluate` and `qualityScore`, which the web never
// sends. A peer vote's comment is left out when blank; a ruling's feedback is required.
export type AdjudicationRequest
  = | { action: "peer-approve" | "peer-challenge"; comment?: string }
    | { action: "instructor-approve" | "instructor-reject"; feedback: string };

// POST /api/v1/sessions/{sessionId}/rounds/{roundNumber}/chains/{chainId}/adjudicate (200),
// adjudicateConceptChain, with this tab's seat: a learner's peer vote (it replaces their earlier one) or the
// teacher's Instructor Final Ruling. The reply's chain has no display names, so callers refetch the list.
export async function adjudicateChain(sessionId: string, roundNumber: number, chainId: string, request: AdjudicationRequest): Promise<unknown> {
  const response = await apiRequest<{ chain: unknown }>("POST", `${roundChainsPath(sessionId, roundNumber)}/${encodeURIComponent(chainId)}/adjudicate`, {
    body: request,
    auth: seatAuth(sessionId, adjudicationSeatAction(request)),
  });
  return response.chain;
}

// An Instructor Final Ruling goes with the instructor token; a peer vote as the learner.
function adjudicationSeatAction(request: AdjudicationRequest): SeatAction {
  return request.action === "instructor-approve" || request.action === "instructor-reject"
    ? "instructor-ruling"
    : "peer-vote";
}

function roundChainsPath(sessionId: string, roundNumber: number): string {
  return `/api/v1/sessions/${encodeURIComponent(sessionId)}/rounds/${roundNumber}/chains`;
}

// docs/api/openapi.yaml SessionTimerConfig: whole seconds per phase, or null for a teacher-paced phase.
// A field left out gets the server's default (15–20 minutes), so it is not teacher-paced.
export interface SessionTimerConfig {
  pretestSec?: number | null;
  trialOrientationSec?: number | null;
  roundMappingSec?: number | null;
  roundAdjudicationSec?: number | null;
  posttestSec?: number | null;
  feedbackSurveySec?: number | null;
}

// docs/api/openapi.yaml CreateSessionRequest.
export interface CreateSessionRequest {
  packId: string;
  mode: PublicSessionState["mode"];
  adjudicationMode: PublicSessionState["adjudicationMode"];
  timerConfig?: SessionTimerConfig;
  seed?: string;
  creatorDisplayName?: string;
  // Default true.
  includeSurvey?: boolean;
}

// docs/api/openapi.yaml CreateSessionResponse. participantId and participantToken are set for solo only.
interface CreateSessionResponse {
  sessionId: string;
  roomCode: string;
  instructorToken: string;
  participantId: string | null;
  participantToken: string | null;
  state: PublicSessionState;
}

// POST /api/v1/sessions (201), createGameSession, with the teacher's Account Token. The instructor
// Capability Token is saved as this tab's instructor seat for the new session.
export async function createSession(request: CreateSessionRequest): Promise<JoinedSession> {
  const response = await apiRequest<CreateSessionResponse>("POST", "/api/v1/sessions", {
    body: request,
    auth: accountAuth(),
  });
  const seat = saveSeat({
    sessionId: response.sessionId,
    role: "instructor",
    token: response.instructorToken,
    participantId: null,
    displayName: null,
    roomCode: response.roomCode,
  });
  return { seat, state: response.state };
}

// POST /api/v1/sessions (201), createGameSession, for a Solo Practice game: with no Account Token, even when
// a teacher is signed in in this browser (solo is anonymous, ADR-0007, and a stale Account Token would 401
// and sign the teacher out). The creator is auto-joined: both Capability Tokens are saved as this tab's solo
// seat, named as the server named the player ("Player" when no name was sent).
export async function createSoloSession(request: CreateSessionRequest & { mode: "solo" }): Promise<JoinedSession> {
  const response = await apiRequest<CreateSessionResponse>("POST", "/api/v1/sessions", {
    body: request,
  });
  if (response.participantId === null || response.participantToken === null)
    throw new ApiHttpError(502, "SOLO_SEAT_MISSING", "The server started the game without a player seat.");
  const participantId = response.participantId;
  const player = response.state.participants.find(p => p.participantId === participantId);
  const seat = saveSeat({
    sessionId: response.sessionId,
    role: "solo",
    token: response.participantToken,
    participantId,
    displayName: player?.displayName ?? null,
    roomCode: response.roomCode,
    instructorToken: response.instructorToken,
    participantToken: response.participantToken,
  });
  return { seat, state: response.state };
}

// docs/api/openapi.yaml AssessmentStageSummary: one Assessment Attempt (Pretest or Posttest) of a learner.
// Percentages are 0–100 and not rounded; correct % counts "I don't know" answers in its denominator.
export interface AssessmentStageSummary {
  stage: "pretest" | "posttest";
  totalQuestions: number;
  correctCount: number;
  wrongGuessCount: number;
  iDontKnowCount: number;
  correctPercentage: number;
  wrongGuessPercentage: number;
  iDontKnowPercentage: number;
  // iDontKnowCount / (iDontKnowCount + wrongGuessCount), or 1.0 when both are 0.
  uncertaintyCalibrationRatio: number;
}

// docs/api/openapi.yaml LearnerMetacognitiveReport: the caller's own report. A stage not taken is null,
// and so is each delta that needs both stages.
export interface LearnerMetacognitiveReport {
  participantId: string;
  pretest: AssessmentStageSummary | null;
  posttest: AssessmentStageSummary | null;
  knowledgeGainDelta: number | null;
  guessingReductionDelta: number | null;
  // 0..1: distinct Semantic Domains crossed by approved chains ÷ the pack's domain count.
  chainDiversityIndex: number;
  // Keyword Cards on the boards dealt so far that none of the learner's chains used, each once.
  neglectedKeywordIds: string[];
}

// docs/api/openapi.yaml RoundNeglectHeatmapCell: the card dealt at one cell of a round's board, and how
// many cohort learners never used it in that round.
export interface RoundNeglectHeatmapCell {
  row: number;
  col: number;
  keywordId: string;
  displayLabel: string;
  neglectCount: number;
}

// docs/api/openapi.yaml RoundNeglectHeatmap: `cells[row][col]`.
export interface RoundNeglectHeatmap {
  roundNumber: number;
  rows: number;
  cols: number;
  cells: RoundNeglectHeatmapCell[][];
}

// docs/api/openapi.yaml CohortAnalyticsReport. The cohort is the learners still in the session; each mean
// is null when no cohort learner has its input. `boardNeglectHeatmap` (positions merged across rounds)
// is not read by the web; `roundNeglectHeatmaps` replaces it.
export interface CohortAnalyticsReport {
  sessionId: string;
  participantCount: number;
  pretestCohortMeanPercentage: number | null;
  posttestCohortMeanPercentage: number | null;
  posttestWrongGuessMeanPercentage: number | null;
  posttestIDontKnowMeanPercentage: number | null;
  meanChainDiversityIndex: number;
  boardNeglectHeatmap: number[][];
  roundNeglectHeatmaps: RoundNeglectHeatmap[];
}

// docs/api/openapi.yaml SessionAnalyticsResponse, typed as the server sends it: a participant token gets
// its own report, an instructor token none (the contract's optional `| null` is never sent).
export type SessionAnalyticsResponse
  = | { role: "participant"; participantReport: LearnerMetacognitiveReport; cohortSummary: CohortAnalyticsReport }
    | { role: "instructor"; cohortSummary: CohortAnalyticsReport };

// GET /api/v1/sessions/{sessionId}/analytics (200), getSessionAnalytics, with this tab's seat (either role).
// It works in any phase; the numbers can still change at `completed` (late rulings, learners leaving).
export async function getSessionAnalytics(sessionId: string): Promise<SessionAnalyticsResponse> {
  return apiRequest<SessionAnalyticsResponse>("GET", `/api/v1/sessions/${encodeURIComponent(sessionId)}/analytics`, {
    auth: seatAuth(sessionId, "read"),
  });
}

// docs/api/openapi.yaml submitPerceptionSurvey 201 receipt. No ratings or comments are echoed back.
export interface SurveySubmissionReceipt {
  participantId: string;
  recordedItemCount: number;
  submittedAt: string;
}

// POST /api/v1/sessions/{sessionId}/survey (201), submitPerceptionSurvey, with this tab's participant seat.
// `comments` is trimmed and omitted when blank (feedback-survey.ts `surveySubmission`).
export async function submitSurvey(sessionId: string, submission: SurveySubmission): Promise<SurveySubmissionReceipt> {
  return apiRequest<SurveySubmissionReceipt>("POST", `/api/v1/sessions/${encodeURIComponent(sessionId)}/survey`, {
    body: submission,
    auth: seatAuth(sessionId, "survey"),
  });
}
