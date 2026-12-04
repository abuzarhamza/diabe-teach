import type { APIGatewayProxyEvent } from "aws-lambda";
import { describe, expect, it } from "vitest";
import { createAdjudicateChainHandler } from "../../netlify/functions/sessions/adjudicate-chain.js";
import { FakeCapabilityTokenAdapter } from "../../src/adapters/outbound/fake-capability-token-adapter.js";
import { InMemoryGameSessionRepository } from "../../src/adapters/outbound/in-memory-game-session-repository.js";
import { ConceptChain } from "../../src/domain/game-session/concept-chain.js";
import { GameSession } from "../../src/domain/game-session/game-session.js";

function makeEvent(
  sessionId: string,
  roundNumber: number,
  chainId: string,
  body: object,
  headers: Record<string, string> = {},
): APIGatewayProxyEvent {
  return {
    httpMethod: "POST",
    path: `/api/v1/sessions/${sessionId}/rounds/${roundNumber}/chains/${chainId}/adjudicate`,
    headers: { "content-type": "application/json", ...headers },
    queryStringParameters: null,
    pathParameters: {
      sessionId,
      roundNumber: String(roundNumber),
      chainId,
    },
    body: JSON.stringify(body),
    isBase64Encoded: false,
    multiValueHeaders: {},
    multiValueQueryStringParameters: null,
    stageVariables: null,
    requestContext: {} as APIGatewayProxyEvent["requestContext"],
    resource: "",
  };
}

describe("post /api/v1/sessions/{sessionId}/rounds/{n}/chains/{chainId}/adjudicate", () => {
  const makeSessionWithChain = () => {
    const session = GameSession.create({
      packId: "diabe-teach",
      mode: "classroom",
      adjudicationMode: "peer-instructor",
    });
    session.transitionTo("trial-orientation", new Date());
    session.transitionTo("round-1:chain-mapping", new Date());

    const participant = session.addParticipant("Alice");
    const chain = ConceptChain.create({
      participantId: participant.participantId,
      roundNumber: 1,
      path: [
        { row: 0, col: 0 },
        { row: 0, col: 1 },
        { row: 1, col: 1 },
        { row: 1, col: 2 },
      ],
      keywordIds: ["kw-1", "kw-2", "kw-3", "kw-4"],
      narrativeExplanation: "Test chain",
    });
    session.addChain(chain, new Date());

    return { session, participant, chain };
  };

  it("allows peer to cast approve vote", async () => {
    const { session, chain } = makeSessionWithChain();
    const voter = session.addParticipant("Bob");
    const sessionRepo = new InMemoryGameSessionRepository([session]);
    const tokenAdapter = new FakeCapabilityTokenAdapter();

    const token = await tokenAdapter.signToken({
      role: "participant",
      sessionId: session.sessionId.value,
      participantId: voter.participantId,
    });

    const handler = createAdjudicateChainHandler({
      sessionRepo,
      tokenVerifier: tokenAdapter,
    });

    const event = makeEvent(
      session.sessionId.value,
      1,
      chain.chainId,
      { action: "peer-approve" },
      { authorization: `Bearer ${token}` },
    );

    const response = await handler(event, {} as any);

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.chain.peerVotes).toHaveLength(1);
    expect(body.chain.peerVotes[0].decision).toBe("approve");
  });

  it("allows instructor to approve with final ruling", async () => {
    const { session, chain } = makeSessionWithChain();
    const sessionRepo = new InMemoryGameSessionRepository([session]);
    const tokenAdapter = new FakeCapabilityTokenAdapter();

    const token = await tokenAdapter.signToken({
      role: "instructor",
      sessionId: session.sessionId.value,
    });

    const handler = createAdjudicateChainHandler({
      sessionRepo,
      tokenVerifier: tokenAdapter,
    });

    const event = makeEvent(
      session.sessionId.value,
      1,
      chain.chainId,
      {
        action: "instructor-approve",
        feedback: "Good clinical reasoning!",
        qualityScore: 8,
      },
      { authorization: `Bearer ${token}` },
    );

    const response = await handler(event, {} as any);

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.chain.verdict.isApproved).toBe(true);
    expect(body.chain.verdict.isLocked).toBe(true);
    expect(body.chain.status).toBe("approved");
  });

  it("allows instructor to reject with final ruling", async () => {
    const { session, chain } = makeSessionWithChain();
    const sessionRepo = new InMemoryGameSessionRepository([session]);
    const tokenAdapter = new FakeCapabilityTokenAdapter();

    const token = await tokenAdapter.signToken({
      role: "instructor",
      sessionId: session.sessionId.value,
    });

    const handler = createAdjudicateChainHandler({
      sessionRepo,
      tokenVerifier: tokenAdapter,
    });

    const event = makeEvent(
      session.sessionId.value,
      1,
      chain.chainId,
      {
        action: "instructor-reject",
        feedback: "Missing clinical justification.",
      },
      { authorization: `Bearer ${token}` },
    );

    const response = await handler(event, {} as any);

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.chain.verdict.isApproved).toBe(false);
    expect(body.chain.verdict.isLocked).toBe(true);
    expect(body.chain.status).toBe("rejected");
  });

  it("returns 404 when chain does not exist", async () => {
    const { session } = makeSessionWithChain();
    const sessionRepo = new InMemoryGameSessionRepository([session]);
    const tokenAdapter = new FakeCapabilityTokenAdapter();

    const token = await tokenAdapter.signToken({
      role: "instructor",
      sessionId: session.sessionId.value,
    });

    const handler = createAdjudicateChainHandler({
      sessionRepo,
      tokenVerifier: tokenAdapter,
    });

    const event = makeEvent(
      session.sessionId.value,
      1,
      "non-existent-chain",
      { action: "instructor-approve", feedback: "Name the mechanism." },
      { authorization: `Bearer ${token}` },
    );

    const response = await handler(event, {} as any);

    expect(response.statusCode).toBe(404);
    const body = JSON.parse(response.body);
    expect(body.code).toBe("CHAIN_NOT_FOUND");
  });

  it("returns 403 when participant tries instructor action", async () => {
    const { session, chain } = makeSessionWithChain();
    const voter = session.addParticipant("Charlie");
    const sessionRepo = new InMemoryGameSessionRepository([session]);
    const tokenAdapter = new FakeCapabilityTokenAdapter();

    const token = await tokenAdapter.signToken({
      role: "participant",
      sessionId: session.sessionId.value,
      participantId: voter.participantId,
    });

    const handler = createAdjudicateChainHandler({
      sessionRepo,
      tokenVerifier: tokenAdapter,
    });

    const event = makeEvent(
      session.sessionId.value,
      1,
      chain.chainId,
      { action: "instructor-approve", feedback: "Name the mechanism." },
      { authorization: `Bearer ${token}` },
    );

    const response = await handler(event, {} as any);

    expect(response.statusCode).toBe(403);
  });

  it("returns 409 ADJUDICATION_LOCKED_BY_INSTRUCTOR when a peer vote or second instructor ruling targets a locked chain", async () => {
    const { session, chain } = makeSessionWithChain();
    const voter = session.addParticipant("Bob");
    const sessionRepo = new InMemoryGameSessionRepository([session]);
    const tokenAdapter = new FakeCapabilityTokenAdapter();

    const instructorToken = await tokenAdapter.signToken({
      role: "instructor",
      sessionId: session.sessionId.value,
    });
    const participantToken = await tokenAdapter.signToken({
      role: "participant",
      sessionId: session.sessionId.value,
      participantId: voter.participantId,
    });

    const handler = createAdjudicateChainHandler({
      sessionRepo,
      tokenVerifier: tokenAdapter,
    });

    const lockResponse = await handler(
      makeEvent(
        session.sessionId.value,
        1,
        chain.chainId,
        {
          action: "instructor-approve",
          feedback: "Solid mechanism chain.",
          qualityScore: 8,
        },
        { authorization: `Bearer ${instructorToken}` },
      ),
      {} as any,
    );
    expect(lockResponse.statusCode).toBe(200);

    const peerVoteAfterLock = await handler(
      makeEvent(
        session.sessionId.value,
        1,
        chain.chainId,
        { action: "peer-approve" },
        { authorization: `Bearer ${participantToken}` },
      ),
      {} as any,
    );
    expect(peerVoteAfterLock.statusCode).toBe(409);
    expect(JSON.parse(peerVoteAfterLock.body)).toEqual({
      code: "ADJUDICATION_LOCKED_BY_INSTRUCTOR",
      message: expect.any(String),
      details: { chainId: chain.chainId },
    });

    const secondRulingAfterLock = await handler(
      makeEvent(
        session.sessionId.value,
        1,
        chain.chainId,
        {
          action: "instructor-reject",
          feedback: "Changed my mind.",
        },
        { authorization: `Bearer ${instructorToken}` },
      ),
      {} as any,
    );
    expect(secondRulingAfterLock.statusCode).toBe(409);
    expect(JSON.parse(secondRulingAfterLock.body)).toEqual({
      code: "ADJUDICATION_LOCKED_BY_INSTRUCTOR",
      message: expect.any(String),
      details: { chainId: chain.chainId },
    });
  });
  const voteEvent = (
    session: GameSession,
    chainId: string,
    body: object,
    token: string,
  ) => makeEvent(session.sessionId.value, 1, chainId, body, { authorization: `Bearer ${token}` });

  it("returns 403 CANNOT_VOTE_ON_OWN_CHAIN when the author votes on their own chain, and records no vote", async () => {
    const { session, participant, chain } = makeSessionWithChain();
    const sessionRepo = new InMemoryGameSessionRepository([session]);
    const tokenAdapter = new FakeCapabilityTokenAdapter();
    const authorToken = await tokenAdapter.signToken({
      role: "participant",
      sessionId: session.sessionId.value,
      participantId: participant.participantId,
    });
    const handler = createAdjudicateChainHandler({ sessionRepo, tokenVerifier: tokenAdapter });

    for (const action of ["peer-approve", "peer-challenge"]) {
      const response = await handler(voteEvent(session, chain.chainId, { action }, authorToken), {} as any);
      expect(response.statusCode).toBe(403);
      expect(JSON.parse(response.body)).toEqual({
        code: "CANNOT_VOTE_ON_OWN_CHAIN",
        message: expect.any(String),
        details: { chainId: chain.chainId },
      });
    }

    const stored = await sessionRepo.findById(session.sessionId);
    expect(stored?.getChain(chain.chainId)?.peerVotes).toEqual([]);
  });

  it("replaces a learner's earlier vote on the same chain, and adds another learner's vote", async () => {
    const { session, chain } = makeSessionWithChain();
    const bob = session.addParticipant("Bob");
    const cleo = session.addParticipant("Cleo");
    const sessionRepo = new InMemoryGameSessionRepository([session]);
    const tokenAdapter = new FakeCapabilityTokenAdapter();
    const bobToken = await tokenAdapter.signToken({
      role: "participant",
      sessionId: session.sessionId.value,
      participantId: bob.participantId,
    });
    const cleoToken = await tokenAdapter.signToken({
      role: "participant",
      sessionId: session.sessionId.value,
      participantId: cleo.participantId,
    });
    const handler = createAdjudicateChainHandler({ sessionRepo, tokenVerifier: tokenAdapter });

    const first = await handler(
      voteEvent(session, chain.chainId, { action: "peer-approve", comment: "Looks fine." }, bobToken),
      {} as any,
    );
    expect(first.statusCode).toBe(200);

    const second = await handler(
      voteEvent(session, chain.chainId, { action: "peer-challenge", comment: "Link 2 is weak." }, bobToken),
      {} as any,
    );
    expect(second.statusCode).toBe(200);
    const secondVotes = JSON.parse(second.body).chain.peerVotes;
    expect(secondVotes).toHaveLength(1);
    expect(secondVotes[0]).toMatchObject({
      voterParticipantId: bob.participantId,
      decision: "challenge",
      comment: "Link 2 is weak.",
    });

    const third = await handler(voteEvent(session, chain.chainId, { action: "peer-approve" }, cleoToken), {} as any);
    expect(third.statusCode).toBe(200);
    const thirdVotes = JSON.parse(third.body).chain.peerVotes;
    expect(thirdVotes).toHaveLength(2);
    expect(thirdVotes.map((vote: { voterParticipantId: string }) => vote.voterParticipantId)).toEqual([
      bob.participantId,
      cleo.participantId,
    ]);
    expect(thirdVotes[0].decision).toBe("challenge");
    expect(thirdVotes[1].decision).toBe("approve");
  });

  it("refuses ai-evaluate with a participant token (403 FORBIDDEN_ROLE) and still runs it for the instructor", async () => {
    const { session, chain } = makeSessionWithChain();
    const bob = session.addParticipant("Bob");
    const sessionRepo = new InMemoryGameSessionRepository([session]);
    const tokenAdapter = new FakeCapabilityTokenAdapter();
    const bobToken = await tokenAdapter.signToken({
      role: "participant",
      sessionId: session.sessionId.value,
      participantId: bob.participantId,
    });
    const instructorToken = await tokenAdapter.signToken({
      role: "instructor",
      sessionId: session.sessionId.value,
    });
    const handler = createAdjudicateChainHandler({ sessionRepo, tokenVerifier: tokenAdapter });

    const refused = await handler(voteEvent(session, chain.chainId, { action: "ai-evaluate" }, bobToken), {} as any);
    expect(refused.statusCode).toBe(403);
    expect(JSON.parse(refused.body).code).toBe("FORBIDDEN_ROLE");
    const stored = await sessionRepo.findById(session.sessionId);
    expect(stored?.getChain(chain.chainId)?.verdict).toBeNull();
    expect(stored?.getChain(chain.chainId)?.status).toBe("pending-review");

    const allowed = await handler(
      voteEvent(session, chain.chainId, { action: "ai-evaluate" }, instructorToken),
      {} as any,
    );
    expect(allowed.statusCode).toBe(200);
    const body = JSON.parse(allowed.body);
    expect(body.chain.status).toBe("approved");
    expect(body.chain.verdict).toMatchObject({ isApproved: true, isLocked: false, decidedBy: "ai" });
  });
});
