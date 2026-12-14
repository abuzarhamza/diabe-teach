import type { KeywordCard } from "../../src/domain/curriculum-pack/curriculum-pack.types.js";
import type { GameSessionSnapshot, LikertRating, McqAnswerChoice } from "../../src/domain/game-session/game-session.types.js";

/** An answer set holding a single answer to question "dm-mcq-01". */
export function firstAnswer(choice: McqAnswerChoice): ReadonlyMap<string, McqAnswerChoice> {
  return new Map<string, McqAnswerChoice>().set("dm-mcq-01", choice);
}

/** A card with every field set, aliases included. */
export function populatedCard(id: string): KeywordCard {
  return {
    id,
    verbatimLabel: `Verbatim ${id}`,
    displayLabel: `Display ${id}`,
    aliases: [
      `alias-${id}`,
    ],
    domainId: "domain-a",
    summary: `Summary of ${id}`,
  };
}

/**
 * A session snapshot with every field, and every optional field nested in
 * it, set to a non-empty value. Typed as the domain snapshot, so a field
 * added to the snapshot must be added here too.
 */
export function fullyPopulatedSnapshot(sessionId: string, roomCode: string): GameSessionSnapshot {
  return {
    sessionId,
    roomCode,
    packId: "diabe-teach",
    packVersion: "1.2.0",
    ownerAccountId: "account-owner-1",
    mode: "classroom",
    adjudicationMode: "hybrid",
    timerConfig: {
      pretestSec: 600,
      trialOrientationSec: 300,
      roundMappingSec: 1200,
      roundAdjudicationSec: 480,
      posttestSec: 700,
      feedbackSurveySec: 200,
    },
    currentPhase: "round-2:peer-adjudication",
    phaseStartedAt: new Date("2026-03-01T10:00:00.000Z"),
    extendedPhaseEndsAt: new Date("2026-03-01T10:30:00.000Z"),
    participants: [
      {
        participantId: "p-alice",
        displayName: "Alice",
        joinedAt: new Date("2026-03-01T09:01:00.000Z"),
        leftAt: new Date("2026-03-01T09:50:00.000Z"),
      },
    ],
    activeRoundNumber: 2,
    createdAt: new Date("2026-03-01T09:00:00.000Z"),
    creationSeed: "creation-seed",
    includeSurvey: false,
    chains: [
      {
        chainId: "chain-1",
        participantId: "p-alice",
        roundNumber: 1,
        path: [
          { row: 0, col: 0 },
          { row: 0, col: 1 },
          { row: 1, col: 1 },
        ],
        keywordIds: [
          "card-0",
          "card-1",
          "card-4",
        ],
        narrativeExplanation: "Insulin lowers glucose.",
        stepRationales: [
          "first step",
          "second step",
        ],
        status: "approved",
        peerVotes: [
          {
            voterParticipantId: "p-bob",
            decision: "approve",
            comment: "Nice link",
            votedAt: new Date("2026-03-01T09:40:00.000Z"),
          },
        ],
        verdict: {
          isApproved: true,
          isLocked: true,
          feedback: "Well argued",
          qualityScore: 4,
          decidedBy: "instructor",
          decidedAt: new Date("2026-03-01T09:45:00.000Z"),
        },
        submittedAt: new Date("2026-03-01T09:30:00.000Z"),
      },
    ],
    assessments: [
      {
        participantId: "p-alice",
        stage: "pretest",
        answers: firstAnswer(2),
        submittedAt: new Date("2026-03-01T09:05:00.000Z"),
      },
    ],
    surveyResponses: [
      {
        participantId: "p-alice",
        responses: new Map<string, LikertRating>().set("survey-q1", 4),
        comments: "Loved it",
        submittedAt: new Date("2026-03-01T09:48:00.000Z"),
      },
    ],
    roundBoards: [1, 2].map(roundNumber => ({
      roundNumber: roundNumber as 1 | 2,
      seed: `round-${roundNumber}-seed`,
      rows: 2,
      cols: 3,
      minChainLength: 3,
      cells: [
        [0, 1, 2].map(i => populatedCard(`card-${i}`)),
        [3, 4, 5].map(i => populatedCard(`card-${i}`)),
      ],
    })),
    version: 0,
  };
}
