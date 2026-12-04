import type { APIGatewayProxyEvent } from "aws-lambda";
import { describe, expect, it } from "vitest";
import { createGetStandingsHandler } from "../../netlify/functions/sessions/get-standings.js";
import { FakeCapabilityTokenAdapter } from "../../src/adapters/outbound/fake-capability-token-adapter.js";
import { InMemoryGameSessionRepository } from "../../src/adapters/outbound/in-memory-game-session-repository.js";
import { ConceptChain } from "../../src/domain/game-session/concept-chain.js";
import { GameSession } from "../../src/domain/game-session/game-session.js";

function makeEvent(
  sessionId: string,
  roundNumber: number | string,
  headers: Record<string, string> = {},
): APIGatewayProxyEvent {
  return {
    httpMethod: "GET",
    path: `/api/v1/sessions/${sessionId}/rounds/${roundNumber}/standings`,
    headers,
    queryStringParameters: null,
    pathParameters: {
      sessionId,
      roundNumber: String(roundNumber),
    },
    body: null,
    isBase64Encoded: false,
    multiValueHeaders: {},
    multiValueQueryStringParameters: null,
    stageVariables: null,
    requestContext: {} as APIGatewayProxyEvent["requestContext"],
    resource: "",
  };
}

describe("get /api/v1/sessions/{sessionId}/rounds/{n}/standings", () => {
  const makeSessionWithApprovedChains = () => {
    const session = GameSession.create({
      packId: "diabe-teach",
      mode: "classroom",
      adjudicationMode: "peer-instructor",
    });
    session.transitionTo("trial-orientation", new Date());
    session.transitionTo("round-1:chain-mapping", new Date());

    const alice = session.addParticipant("Alice");
    const bob = session.addParticipant("Bob");

    const aliceChain = ConceptChain.create({
      participantId: alice.participantId,
      roundNumber: 1,
      path: [
        { row: 0, col: 0 },
        { row: 0, col: 1 },
        { row: 0, col: 2 },
        { row: 0, col: 3 },
        { row: 0, col: 4 },
      ],
      keywordIds: ["kw-1", "kw-2", "kw-3", "kw-4", "kw-5"],
      narrativeExplanation: "Alice's chain",
    });
    aliceChain.setVerdict({
      isApproved: true,
      isLocked: true,
      decidedBy: "instructor",
      decidedAt: new Date(),
    });
    session.addChain(aliceChain, new Date());

    const bobChain = ConceptChain.create({
      participantId: bob.participantId,
      roundNumber: 1,
      path: [
        { row: 1, col: 0 },
        { row: 1, col: 1 },
        { row: 1, col: 2 },
        { row: 1, col: 3 },
      ],
      keywordIds: ["kw-6", "kw-7", "kw-8", "kw-9"],
      narrativeExplanation: "Bob's chain",
    });
    bobChain.setVerdict({
      isApproved: true,
      isLocked: true,
      decidedBy: "instructor",
      decidedAt: new Date(),
    });
    session.addChain(bobChain, new Date());

    return { session, alice, bob };
  };

  it("returns standings sorted by longest chain", async () => {
    const { session, alice } = makeSessionWithApprovedChains();
    const sessionRepo = new InMemoryGameSessionRepository([session]);
    const tokenAdapter = new FakeCapabilityTokenAdapter();

    const token = await tokenAdapter.signToken({
      role: "participant",
      sessionId: session.sessionId.value,
      participantId: alice.participantId,
    });

    const handler = createGetStandingsHandler({
      sessionRepo,
      tokenVerifier: tokenAdapter,
    });

    const event = makeEvent(session.sessionId.value, 1, {
      authorization: `Bearer ${token}`,
    });

    const response = await handler(event, {} as any);

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);

    expect(body.standings).toHaveLength(2);
    expect(body.standings[0].displayName).toBe("Alice");
    expect(body.standings[0].longestValidChainLength).toBe(5);
    expect(body.standings[0].rank).toBe(1);
    expect(body.standings[1].displayName).toBe("Bob");
    expect(body.standings[1].longestValidChainLength).toBe(4);
    expect(body.standings[1].rank).toBe(2);
  });

  it("returns empty standings when no approved chains", async () => {
    const session = GameSession.create({
      packId: "diabe-teach",
      mode: "classroom",
      adjudicationMode: "peer-instructor",
    });
    session.transitionTo("trial-orientation", new Date());
    session.transitionTo("round-1:chain-mapping", new Date());
    const participant = session.addParticipant("Charlie");

    const sessionRepo = new InMemoryGameSessionRepository([session]);
    const tokenAdapter = new FakeCapabilityTokenAdapter();

    const token = await tokenAdapter.signToken({
      role: "participant",
      sessionId: session.sessionId.value,
      participantId: participant.participantId,
    });

    const handler = createGetStandingsHandler({
      sessionRepo,
      tokenVerifier: tokenAdapter,
    });

    const event = makeEvent(session.sessionId.value, 1, {
      authorization: `Bearer ${token}`,
    });

    const response = await handler(event, {} as any);

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.standings).toHaveLength(0);
  });

  it("returns 404 when session does not exist", async () => {
    const sessionRepo = new InMemoryGameSessionRepository();
    const tokenAdapter = new FakeCapabilityTokenAdapter();

    const token = await tokenAdapter.signToken({
      role: "participant",
      sessionId: "non-existent",
      participantId: "p-1",
    });

    const handler = createGetStandingsHandler({
      sessionRepo,
      tokenVerifier: tokenAdapter,
    });

    const event = makeEvent("non-existent", 1, {
      authorization: `Bearer ${token}`,
    });

    const response = await handler(event, {} as any);

    expect(response.statusCode).toBe(404);
  });

  it.each(["3", "x"])("refuses round %s with 400 naming roundNumber", async (roundNumber) => {
    const { session, alice } = makeSessionWithApprovedChains();
    const tokenAdapter = new FakeCapabilityTokenAdapter();
    const token = await tokenAdapter.signToken({
      role: "participant",
      sessionId: session.sessionId.value,
      participantId: alice.participantId,
    });
    const handler = createGetStandingsHandler({
      sessionRepo: new InMemoryGameSessionRepository([session]),
      tokenVerifier: tokenAdapter,
    });

    const response = await handler(makeEvent(session.sessionId.value, roundNumber, {
      authorization: `Bearer ${token}`,
    }), {} as any);

    expect(response.statusCode).toBe(400);
    const body = JSON.parse(response.body);
    expect(body.code).toBe("INVALID_REQUEST_BODY");
    expect(body.details).toEqual({ field: "roundNumber", reason: "must be one of: 1, 2" });
  });

  describe("ranking and finality", () => {
    const approve = (chain: ConceptChain) => chain.setVerdict({
      isApproved: true,
      isLocked: true,
      decidedBy: "instructor",
      decidedAt: new Date(),
    });

    const makeRound1 = () => {
      const session = GameSession.create({
        packId: "diabe-teach",
        mode: "classroom",
        adjudicationMode: "peer-instructor",
      });
      session.transitionTo("trial-orientation", new Date());
      session.transitionTo("round-1:chain-mapping", new Date());
      let nextRow = 0;
      const submitApproved = (participantId: string, length: number) => {
        const row = nextRow++;
        const chain = ConceptChain.create({
          participantId,
          roundNumber: 1,
          path: Array.from({ length }, (_, col) => ({ row, col })),
          keywordIds: Array.from({ length }, (_, col) => `kw-${row}-${col}`),
          narrativeExplanation: "A chain",
        });
        approve(chain);
        session.addChain(chain, new Date());
      };
      const standings = async (roundNumber: number | string = 1) => {
        const tokenAdapter = new FakeCapabilityTokenAdapter();
        const token = await tokenAdapter.signToken({
          role: "instructor",
          sessionId: session.sessionId.value,
        });
        const handler = createGetStandingsHandler({
          sessionRepo: new InMemoryGameSessionRepository([session]),
          tokenVerifier: tokenAdapter,
        });
        const response = await handler(makeEvent(session.sessionId.value, roundNumber, {
          authorization: `Bearer ${token}`,
        }), {} as any);
        return {
          statusCode: response.statusCode,
          body: JSON.parse(response.body),
        };
      };
      return { session, submitApproved, standings };
    };

    const rows = (body: { standings: Array<{ rank: number; displayName: string }> }) =>
      body.standings.map(s => [s.rank, s.displayName]);

    it("ranks more approved chains first when the longest chains are equal", async () => {
      const { session, submitApproved, standings } = makeRound1();
      const asha = session.addParticipant("Asha");
      const bilal = session.addParticipant("Bilal");
      submitApproved(asha.participantId, 4);
      submitApproved(bilal.participantId, 4);
      submitApproved(bilal.participantId, 3);

      const { body } = await standings();

      expect(rows(body)).toEqual([
        [1, "Bilal"],
        [2, "Asha"],
      ]);
      expect(body.standings[0].totalValidChainsCount).toBe(2);
      expect(body.standings[1].totalValidChainsCount).toBe(1);
    });

    it("gives learners equal on both keys consecutive ranks in order of their first approved chain", async () => {
      const { session, submitApproved, standings } = makeRound1();
      const bilal = session.addParticipant("Bilal");
      const asha = session.addParticipant("Asha");
      const chen = session.addParticipant("Chen");
      submitApproved(chen.participantId, 3);
      submitApproved(asha.participantId, 3);
      submitApproved(bilal.participantId, 3);

      const { body } = await standings();

      expect(rows(body)).toEqual([
        [1, "Chen"],
        [2, "Asha"],
        [3, "Bilal"],
      ]);
    });

    it("is not finalized during chain mapping and is finalized in the round summary", async () => {
      const { session, submitApproved, standings } = makeRound1();
      const asha = session.addParticipant("Asha");
      submitApproved(asha.participantId, 3);

      expect((await standings()).body.isFinalized).toBe(false);

      session.transitionTo("round-1:peer-adjudication", new Date());
      session.transitionTo("round-1:round-summary", new Date());

      const { body } = await standings();
      expect(body.isFinalized).toBe(true);
      expect(rows(body)).toEqual([
        [1, "Asha"],
      ]);
    });

    it("still ranks a learner who left", async () => {
      const { session, submitApproved, standings } = makeRound1();
      const asha = session.addParticipant("Asha");
      const bilal = session.addParticipant("Bilal");
      submitApproved(asha.participantId, 3);
      submitApproved(bilal.participantId, 5);
      session.leave(bilal.participantId, new Date());

      const { body } = await standings();

      expect(rows(body)).toEqual([
        [1, "Bilal"],
        [2, "Asha"],
      ]);
    });

    it("returns round 2 standings in round 2", async () => {
      const { session, standings } = makeRound1();
      session.transitionTo("round-1:peer-adjudication", new Date());
      session.transitionTo("round-1:round-summary", new Date());
      session.transitionTo("round-2:chain-mapping", new Date());

      const { statusCode, body } = await standings(2);

      expect(statusCode).toBe(200);
      expect(body).toEqual({ roundNumber: 2, isFinalized: false, standings: [] });
    });
  });
});
