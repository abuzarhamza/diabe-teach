import type { VerifiedCapability } from "../../src/application/ports/outbound/capability-token.port.js";
import { describe, expect, it } from "vitest";
import { CryptoBoardSeedGenerator } from "../../src/adapters/outbound/crypto-board-seed-generator.js";
import { FakeCapabilityTokenAdapter } from "../../src/adapters/outbound/fake-capability-token-adapter.js";
import { FakeClock } from "../../src/adapters/outbound/fake-clock.js";
import { InMemoryCurriculumPackRepository } from "../../src/adapters/outbound/in-memory-curriculum-pack-repository.js";
import { InMemoryGameSessionRepository } from "../../src/adapters/outbound/in-memory-game-session-repository.js";
import { SeedrandomSeededRandom } from "../../src/adapters/outbound/seedrandom-seeded-random.js";
import { AdjudicateConceptChainUseCase } from "../../src/application/use-cases/adjudicate-concept-chain.use-case.js";
import { CreateGameSessionUseCase } from "../../src/application/use-cases/create-game-session.use-case.js";
import { EndGameSessionUseCase } from "../../src/application/use-cases/end-game-session.use-case.js";
import { ExtendSessionPhaseUseCase } from "../../src/application/use-cases/extend-session-phase.use-case.js";
import { GetGameSessionStateUseCase } from "../../src/application/use-cases/get-game-session-state.use-case.js";
import { GetRoundStandingsUseCase } from "../../src/application/use-cases/get-round-standings.use-case.js";
import { GetSessionAnalyticsUseCase } from "../../src/application/use-cases/get-session-analytics.use-case.js";
import { JoinGameSessionUseCase } from "../../src/application/use-cases/join-game-session.use-case.js";
import { LeaveGameSessionUseCase } from "../../src/application/use-cases/leave-game-session.use-case.js";
import { ListRoundChainsUseCase } from "../../src/application/use-cases/list-round-chains.use-case.js";
import { SubmitAssessmentUseCase } from "../../src/application/use-cases/submit-assessment.use-case.js";
import { SubmitConceptChainUseCase } from "../../src/application/use-cases/submit-concept-chain.use-case.js";
import { SubmitPerceptionSurveyUseCase } from "../../src/application/use-cases/submit-perception-survey.use-case.js";
import { TransitionSessionPhaseUseCase } from "../../src/application/use-cases/transition-session-phase.use-case.js";
import { DIABE_TEACH_PACK } from "../../src/domain/curriculum-pack/diabe-teach-pack.js";
import { ForbiddenRoleError } from "../../src/domain/errors/domain-errors.js";

async function createTwoSessions() {
  const sessionRepo = new InMemoryGameSessionRepository();
  const packRepo = new InMemoryCurriculumPackRepository();
  const clock = new FakeClock(new Date("2026-12-11T10:00:00.000Z"));
  const tokenSigner = new FakeCapabilityTokenAdapter();
  const seededRandom = new SeedrandomSeededRandom();
  const seedGenerator = new CryptoBoardSeedGenerator();

  const createSession = new CreateGameSessionUseCase({
    sessionRepo,
    packRepo,
    tokenSigner,
    clock,
  });
  const joinSession = new JoinGameSessionUseCase({
    sessionRepo,
    tokenSigner,
  });

  const target = await createSession.execute({
    packId: DIABE_TEACH_PACK.id.value,
    mode: "classroom",
    adjudicationMode: "hybrid",
    ownerAccountId: "acc-1",
  });
  const targetLearner = await joinSession.execute({
    roomCode: target.roomCode,
    displayName: "Asha",
  });

  const other = await createSession.execute({
    packId: DIABE_TEACH_PACK.id.value,
    mode: "classroom",
    adjudicationMode: "hybrid",
    ownerAccountId: "acc-2",
  });
  const otherLearner = await joinSession.execute({
    roomCode: other.roomCode,
    displayName: "Bilal",
  });

  const foreignInstructor: VerifiedCapability = {
    role: "instructor",
    sessionId: other.sessionId,
  };
  const foreignParticipant: VerifiedCapability = {
    role: "participant",
    sessionId: other.sessionId,
    participantId: otherLearner.participantId,
  };
  const ownInstructor: VerifiedCapability = {
    role: "instructor",
    sessionId: target.sessionId,
  };
  const ownParticipant: VerifiedCapability = {
    role: "participant",
    sessionId: target.sessionId,
    participantId: targetLearner.participantId,
  };

  return {
    sessionRepo,
    packRepo,
    clock,
    seededRandom,
    seedGenerator,
    targetSessionId: target.sessionId,
    foreignInstructor,
    foreignParticipant,
    ownInstructor,
    ownParticipant,
  };
}

describe("session-scoped use cases enforce Capability Token session binding", () => {
  it("allows same-session capability tokens on read", async () => {
    const ctx = await createTwoSessions();
    const useCase = new GetGameSessionStateUseCase({ sessionRepo: ctx.sessionRepo });

    const result = await useCase.execute({
      sessionId: ctx.targetSessionId,
      verifiedCapability: ctx.ownParticipant,
    });

    expect(result.state.sessionId).toBe(ctx.targetSessionId);
  });

  it("refuses a foreign Capability Token across all 12 session-scoped use cases with ForbiddenRoleError", async () => {
    const ctx = await createTwoSessions();

    const getState = new GetGameSessionStateUseCase({ sessionRepo: ctx.sessionRepo });
    const transitionPhase = new TransitionSessionPhaseUseCase({
      sessionRepo: ctx.sessionRepo,
      packRepo: ctx.packRepo,
      clock: ctx.clock,
      seededRandom: ctx.seededRandom,
      seedGenerator: ctx.seedGenerator,
    });
    const extendPhase = new ExtendSessionPhaseUseCase({
      sessionRepo: ctx.sessionRepo,
      clock: ctx.clock,
    });
    const endSession = new EndGameSessionUseCase({
      sessionRepo: ctx.sessionRepo,
      clock: ctx.clock,
    });
    const leaveSession = new LeaveGameSessionUseCase({
      sessionRepo: ctx.sessionRepo,
      clock: ctx.clock,
    });
    const listChains = new ListRoundChainsUseCase({ sessionRepo: ctx.sessionRepo });
    const submitChain = new SubmitConceptChainUseCase({
      sessionRepo: ctx.sessionRepo,
      packRepo: ctx.packRepo,
      clock: ctx.clock,
    });
    const adjudicateChain = new AdjudicateConceptChainUseCase({ sessionRepo: ctx.sessionRepo });
    const getStandings = new GetRoundStandingsUseCase({ sessionRepo: ctx.sessionRepo });
    const submitAssessment = new SubmitAssessmentUseCase({
      sessionRepo: ctx.sessionRepo,
      packRepo: ctx.packRepo,
    });
    const submitSurvey = new SubmitPerceptionSurveyUseCase({
      sessionRepo: ctx.sessionRepo,
      packRepo: ctx.packRepo,
    });
    const getAnalytics = new GetSessionAnalyticsUseCase({
      sessionRepo: ctx.sessionRepo,
      packRepo: ctx.packRepo,
    });

    const cases: Array<[string, () => Promise<unknown>]> = [
      [
        "GetGameSessionStateUseCase",
        () => getState.execute({
          sessionId: ctx.targetSessionId,
          verifiedCapability: ctx.foreignInstructor,
        }),
      ],
      [
        "TransitionSessionPhaseUseCase",
        () => transitionPhase.execute({
          sessionId: ctx.targetSessionId,
          action: "advance",
          verifiedCapability: ctx.foreignInstructor,
        }),
      ],
      [
        "ExtendSessionPhaseUseCase",
        () => extendPhase.execute({
          sessionId: ctx.targetSessionId,
          seconds: 60,
          verifiedCapability: ctx.foreignInstructor,
        }),
      ],
      [
        "EndGameSessionUseCase",
        () => endSession.execute({
          sessionId: ctx.targetSessionId,
          verifiedCapability: ctx.foreignInstructor,
        }),
      ],
      [
        "LeaveGameSessionUseCase",
        () => leaveSession.execute({
          sessionId: ctx.targetSessionId,
          verifiedCapability: ctx.foreignParticipant,
        }),
      ],
      [
        "ListRoundChainsUseCase",
        () => listChains.execute({
          sessionId: ctx.targetSessionId,
          roundNumber: 1,
          verifiedCapability: ctx.foreignInstructor,
        }),
      ],
      [
        "SubmitConceptChainUseCase",
        () => submitChain.execute({
          sessionId: ctx.targetSessionId,
          roundNumber: 1,
          path: [
            { row: 0, col: 0 },
            { row: 0, col: 1 },
            { row: 0, col: 2 },
            { row: 0, col: 3 },
          ],
          keywordIds: ["k1", "k2", "k3", "k4"],
          narrativeExplanation: "Cross-session chain attempt",
          verifiedCapability: ctx.foreignParticipant,
        }),
      ],
      [
        "AdjudicateConceptChainUseCase",
        () => adjudicateChain.execute({
          sessionId: ctx.targetSessionId,
          roundNumber: 1,
          chainId: "chain-1",
          action: "instructor-approve",
          feedback: "Should be refused",
          verifiedCapability: ctx.foreignInstructor,
        }),
      ],
      [
        "GetRoundStandingsUseCase",
        () => getStandings.execute({
          sessionId: ctx.targetSessionId,
          roundNumber: 1,
          verifiedCapability: ctx.foreignParticipant,
        }),
      ],
      [
        "SubmitAssessmentUseCase",
        () => submitAssessment.execute({
          sessionId: ctx.targetSessionId,
          stage: "pretest",
          answers: {},
          verifiedCapability: ctx.foreignParticipant,
        }),
      ],
      [
        "SubmitPerceptionSurveyUseCase",
        () => submitSurvey.execute({
          sessionId: ctx.targetSessionId,
          responses: {},
          verifiedCapability: ctx.foreignParticipant,
        }),
      ],
      [
        "GetSessionAnalyticsUseCase",
        () => getAnalytics.execute({
          sessionId: ctx.targetSessionId,
          verifiedCapability: ctx.foreignInstructor,
        }),
      ],
    ];

    for (const [name, invoke] of cases) {
      await expect(invoke(), `${name} must throw ForbiddenRoleError for foreign sessionId`).rejects.toThrow(ForbiddenRoleError);
    }
  });
});
