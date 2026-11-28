// Game Session calls (docs/api/openapi.yaml, tag Sessions). Creating a classroom game sends the teacher's
// Account Token (AccountAuth); in-game routes send the session seat's Capability Token (BearerAuth), never
// the Account Token (ADR-0007).

import type { ChainSubmission, Cell as GridCoord } from "../domain/chain-path.ts";
import type { PhaseIdentifier } from "../domain/session-phase.ts";
import type { ApiAuth } from "./http-client.ts";
import type { KeywordCard } from "./packs-api.ts";
import type { SessionSeat } from "./session-seat-store.ts";
import { accountAuth, ApiHttpError, apiRequest } from "./http-client.ts";
import { readSeat, saveSeat } from "./session-seat-store.ts";

// docs/api/openapi.yaml SessionParticipantView.
export interface SessionParticipantView {
  participantId: string;
  displayName: string;
  joinedAt: string;
  // null while the learner is still in the session.
  leftAt: string | null;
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
    auth: seatAuth(sessionId),
  });
  return response.state;
}

// The Capability Token of this tab's seat for `sessionId`, or the 401 the server would give without one.
function seatAuth(sessionId: string): ApiAuth {
  const seat = readSeat(sessionId);
  if (!seat)
    throw new ApiHttpError(401, "UNAUTHORIZED_TOKEN", "Join this game with its room code first.");
  return { kind: "capability", token: seat.token };
}

// POST /api/v1/sessions/{sessionId}/phase (200), transitionSessionPhase, with `{ action: "advance" }` and
// this tab's instructor seat: moves the game to the next phase and returns its new state.
export async function advancePhase(sessionId: string): Promise<PublicSessionState> {
  const response = await apiRequest<{ state: PublicSessionState }>("POST", `/api/v1/sessions/${encodeURIComponent(sessionId)}/phase`, {
    body: { action: "advance" },
    auth: seatAuth(sessionId),
  });
  return response.state;
}

// POST /api/v1/sessions/{sessionId}/phase/extend (200), extendSessionPhase, with `{ seconds: 60 }` and this
// tab's instructor seat. The server moves the deadline to max(phaseEndsAt, now) + 60 s, so an expired
// phase reopens.
export async function extendPhase(sessionId: string): Promise<PublicSessionState> {
  const response = await apiRequest<{ state: PublicSessionState }>("POST", `/api/v1/sessions/${encodeURIComponent(sessionId)}/phase/extend`, {
    body: { seconds: 60 },
    auth: seatAuth(sessionId),
  });
  return response.state;
}

// POST /api/v1/sessions/{sessionId}/end (200), endGameSession, with no body and this tab's instructor seat:
// moves the game straight to `completed`.
export async function endSession(sessionId: string): Promise<PublicSessionState> {
  const response = await apiRequest<{ state: PublicSessionState }>("POST", `/api/v1/sessions/${encodeURIComponent(sessionId)}/end`, {
    auth: seatAuth(sessionId),
  });
  return response.state;
}

// POST /api/v1/sessions/{sessionId}/leave (200), leaveGameSession, with no body and this tab's participant
// seat: marks the learner as left (`leftAt`) and lowers the head count. Leaving again is a 200 no-op.
export async function leaveSession(sessionId: string): Promise<PublicSessionState> {
  const response = await apiRequest<{ state: PublicSessionState }>("POST", `/api/v1/sessions/${encodeURIComponent(sessionId)}/leave`, {
    auth: seatAuth(sessionId),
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
    auth: seatAuth(sessionId),
  });
  return response.chain;
}

// GET /api/v1/sessions/{sessionId}/rounds/{roundNumber}/chains (200), listRoundChains, with this tab's seat
// (either role). A learner gets only their own chains until that round's peer review; the teacher gets all.
export async function listRoundChains(sessionId: string, roundNumber: number): Promise<RoundChains> {
  return apiRequest<RoundChains>("GET", roundChainsPath(sessionId, roundNumber), {
    auth: seatAuth(sessionId),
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
    auth: seatAuth(sessionId),
  });
  return response.chain;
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
