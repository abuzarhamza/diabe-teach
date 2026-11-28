// Contract-shaped Game Session bodies (docs/api/openapi.yaml PublicSessionState, JoinSessionResponse and
// CreateSessionResponse) for the fake fetch, shared by the game-session screen tests.

import type { FakeReply } from "./fake-fetch.ts";

export const SEATS_KEY = "cc-session-seats-v1";

export interface Learner {
  participantId: string;
  displayName: string;
  leftAt?: string | null;
}

export const asha: Learner = { participantId: "par_asha", displayName: "Asha" };
export const bilal: Learner = { participantId: "par_bilal", displayName: "Bilal" };

// What a test may change in a state beyond its session, room code, learners and phase.
export interface SessionStateOverrides {
  packId?: string;
  packVersion?: string | null;
  activeRoundNumber?: 1 | 2 | null;
  phaseStartedAt?: string;
  phaseEndsAt?: string | null;
  activeBoard?: ReturnType<typeof boardView> | null;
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

// This tab's stored seats, by sessionId.
export function storedSeats(): Record<string, unknown> {
  return JSON.parse(sessionStorage.getItem(SEATS_KEY) ?? "{}") as Record<string, unknown>;
}

// Puts a seat for `sessionId` in this tab's seat store, as joining (a learner) or creating (the
// instructor) would, so a test can open /sessions/:sessionId directly.
export function seatIn(sessionId: string, role: "instructor" | "participant", learner: Learner | null = null): void {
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
