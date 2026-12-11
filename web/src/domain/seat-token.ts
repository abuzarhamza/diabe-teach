// Which Capability Token a Game Session call sends from this tab's seat (react-solo spec, "Token per
// call"). Pure rules: no React, no fetch, no storage.
//
// A classroom seat holds one token (the teacher's or a learner's). A Solo Practice seat holds both: the
// player is the learner and the instructor of their own game.

// What a call does, which decides a solo seat's token. docs/api/openapi.yaml: transitionSessionPhase,
// extendSessionPhase, endGameSession and an Instructor Final Ruling take the instructor token only; reading
// (state, chains, standings, analytics), submitting a chain, a peer vote, leaving and the survey go as the
// learner (analytics with a participant token adds the learner's own report).
export type SeatAction
  = | "advance"
    | "extend"
    | "end"
    | "instructor-ruling"
    | "read"
    | "submit-chain"
    | "peer-vote"
    | "leave"
    | "survey";

// The token parts of a seat (session-seat-store.ts SessionSeat).
export type SeatTokens
  = | { role: "instructor" | "participant"; token: string }
    | { role: "solo"; token: string; instructorToken: string; participantToken: string };

const INSTRUCTOR_ACTIONS: ReadonlySet<SeatAction> = new Set<SeatAction>([
  "advance",
  "extend",
  "end",
  "instructor-ruling",
]);

export function seatToken(seat: SeatTokens, action: SeatAction): string {
  if (seat.role !== "solo")
    return seat.token;
  return INSTRUCTOR_ACTIONS.has(action)
    ? seat.instructorToken
    : seat.participantToken;
}
