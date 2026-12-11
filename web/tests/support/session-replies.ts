import type { PhaseIdentifier, SessionRole } from "../../src/domain/session-phase.ts";
import type { FakeAnswer } from "./fake-fetch.ts";
import { asha, boardView, chainsReply, instructorResultsReplies, learnerResultsReplies, pinnedPackReplies, SOLO_STATE, standingsReply, stateReply } from "./session-fixtures.ts";

// The round a "round-N:…" phase belongs to, or null outside the rounds.
function roundOf(phase: PhaseIdentifier): 1 | 2 | null {
  return phase.startsWith("round-1:")
    ? 1
    : phase.startsWith("round-2:")
      ? 2
      : null;
}

// The standard fake-fetch replies a game-session screen (/sessions/ses_1) needs in `phase` for a `role`
// seat (seatIn gives a learner seat to Asha): exactly the routes that screen requests, so a new request
// on a screen means changing this one helper rather than every screen test. Per phase:
// - always the state (room K7Q2MX, Asha in the room, teacher-paced: phaseEndsAt null; in a round, the
//   round number and the 3 × 3 test board; for a solo seat, Asha's Solo Practice game: mode solo, no survey);
// - the Lobby (not the solo start screen), the trial round, and the feedback survey: the pinned diabe-teach 1.0.0;
// - each round phase: the round's chain list (empty); the round summary also its standings (finalized, empty);
// - completed: the analytics for the seat's role (Asha's empty report for a learner or the solo player, or the
//   cohort summary for the teacher) and the pinned pack.
// `overrides` replace or add any route, e.g. a different state, a refusal, or an action's reply. Fake fetch
// still fails a test on any request with no reply. session-replies.test.tsx checks each phase's set.
export function sessionScreenReplies(
  phase: PhaseIdentifier,
  role: SessionRole,
  overrides: Record<string, FakeAnswer> = {},
): Record<string, FakeAnswer> {
  const round = roundOf(phase);
  // The solo start screen has no How to play.
  const needsPinnedPack = (phase === "pretest" && role !== "solo")
    || phase === "trial-orientation"
    || phase === "feedback-survey";
  return {
    "GET /api/v1/sessions/ses_1": stateReply("ses_1", "K7Q2MX", [asha], phase, {
      ...(role === "solo" && SOLO_STATE),
      phaseEndsAt: null,
      ...(round !== null && {
        activeRoundNumber: round,
        activeBoard: boardView(),
      }),
    }),
    ...(needsPinnedPack && pinnedPackReplies()),
    ...(round !== null && {
      [`GET /api/v1/sessions/ses_1/rounds/${round}/chains`]: chainsReply(round),
    }),
    ...(round !== null && phase.endsWith(":round-summary") && {
      [`GET /api/v1/sessions/ses_1/rounds/${round}/standings`]: standingsReply(round),
    }),
    ...(phase === "completed" && (role !== "instructor"
      ? learnerResultsReplies(asha)
      : instructorResultsReplies())),
    ...overrides,
  };
}
