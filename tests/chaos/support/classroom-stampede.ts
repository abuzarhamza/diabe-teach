import type { Context } from "@netlify/functions";
import type { APIGatewayProxyEvent, APIGatewayProxyResult, Context as LambdaContext } from "aws-lambda";
import type { GameSessionRepositoryPort } from "../../../src/application/ports/outbound/persistence/game-session-repository.port.js";
import { randomBytes } from "node:crypto";
import { expect } from "vitest";
import { createCreateSessionHandler } from "../../../netlify/functions/sessions/create-session.js";
import { createJoinSessionHandler } from "../../../netlify/functions/sessions/join-session.js";
import { createSubmitAssessmentHandler } from "../../../netlify/functions/sessions/submit-assessment.js";
import { createSubmitChainHandler } from "../../../netlify/functions/sessions/submit-chain.js";
import { createTransitionPhaseHandler } from "../../../netlify/functions/sessions/transition-phase.js";
import { wrapLambdaHandler } from "../../../src/adapters/inbound/http/lambda-to-v2-wrapper.js";
import { CryptoBoardSeedGenerator } from "../../../src/adapters/outbound/crypto-board-seed-generator.js";
import { FakeClock } from "../../../src/adapters/outbound/fake-clock.js";
import { HmacAccountTokenAdapter } from "../../../src/adapters/outbound/hmac-account-token-adapter.js";
import { HmacCapabilityTokenAdapter } from "../../../src/adapters/outbound/hmac-capability-token-adapter.js";
import { InMemoryCurriculumPackRepository } from "../../../src/adapters/outbound/in-memory-curriculum-pack-repository.js";
import { PinoLogger } from "../../../src/adapters/outbound/pino-logger.js";
import { SeedrandomSeededRandom } from "../../../src/adapters/outbound/seedrandom-seeded-random.js";
import { TimerWriteConflictBackoff } from "../../../src/adapters/outbound/timer-write-conflict-backoff.js";
import { DIABE_TEACH_PACK } from "../../../src/domain/curriculum-pack/diabe-teach-pack.js";
import { SessionId as SessionIdVo } from "../../../src/domain/game-session/session-id.js";
import { InMemoryLogSink } from "../../support/in-memory-log-sink.js";

type LambdaHandler = (event: APIGatewayProxyEvent, context: LambdaContext) => Promise<APIGatewayProxyResult>;

/**
 * A 25-learner class hitting one session at once through the real route
 * handlers and the production retry policy (real timers, seeded jitter): 25
 * concurrent joins, 25 concurrent Pretests, two phase advances, then 25
 * concurrent Round 1 chains. Asserts that the writes really contended, that
 * no learner saw a 409 and that no update was lost.
 *
 * Shared by the in-memory chaos suite and the opt-in real-Postgres run, so
 * both prove the same thing against `sessionRepo`.
 */
export async function runClassroomStampede(sessionRepo: GameSessionRepositoryPort): Promise<void> {
  const clock = new FakeClock(new Date("2026-04-01T10:00:00.000Z"));
  const capabilityTokens = HmacCapabilityTokenAdapter.fromSecret(randomBytes(32).toString("hex"))!;
  const accountTokens = HmacAccountTokenAdapter.fromSecret(randomBytes(32).toString("hex"), clock)!;
  const seededRandom = new SeedrandomSeededRandom();
  const seedGenerator = new CryptoBoardSeedGenerator();

  const LEARNER_COUNT = 25;
  const packRepo = new InMemoryCurriculumPackRepository([DIABE_TEACH_PACK]);
  const sink = new InMemoryLogSink();
  const logger = PinoLogger.create({ level: "debug", destination: sink });
  // The production backoff policy with real timers; seeded jitter so the delays repeat run to run.
  const backoffRandom = seededRandom.forSeed("stampede-backoff");

  const deps = {
    packRepo,
    sessionRepo,
    writeConflictBackoff: new TimerWriteConflictBackoff(backoffRandom),
    tokenSigner: capabilityTokens,
    tokenVerifier: capabilityTokens,
    accountTokenVerifier: accountTokens,
    clock,
    seededRandom,
    seedGenerator,
  };

  const createSessionRoute = wrapLambdaHandler(
    createCreateSessionHandler(deps) as unknown as LambdaHandler,
    { path: "/api/v1/sessions" },
    { logger },
  );
  const joinSessionRoute = wrapLambdaHandler(
    createJoinSessionHandler(deps) as unknown as LambdaHandler,
    { path: "/api/v1/sessions/join" },
    { logger },
  );
  const transitionPhaseRoute = wrapLambdaHandler(
    createTransitionPhaseHandler(deps) as unknown as LambdaHandler,
    { path: "/api/v1/sessions/:sessionId/phase" },
    { logger },
  );
  const submitAssessmentRoute = wrapLambdaHandler(
    createSubmitAssessmentHandler(deps) as unknown as LambdaHandler,
    { path: "/api/v1/sessions/:sessionId/assessments/:stage" },
    { logger },
  );
  const submitChainRoute = wrapLambdaHandler(
    createSubmitChainHandler(deps) as unknown as LambdaHandler,
    { path: "/api/v1/sessions/:sessionId/rounds/:roundNumber/chains" },
    { logger },
  );

  const accountToken = (
    await accountTokens.signAccountToken(
      { accountId: "acc-stampede-1", email: "stampede.teacher@aku.edu" },
      clock.now(),
    )
  ).token;

  const createRes = await createSessionRoute(
    new Request("http://localhost:8888/api/v1/sessions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "authorization": `Bearer ${accountToken}`,
      },
      body: JSON.stringify({
        packId: "diabe-teach",
        mode: "classroom",
        adjudicationMode: "peer-instructor",
      }),
    }),
    { params: {}, requestId: "req-stampede-create", ip: "127.0.0.1" } as unknown as Context,
  );
  const { sessionId, roomCode, instructorToken } = (await createRes.json()) as {
    sessionId: string;
    roomCode: string;
    instructorToken: string;
  };

  // Wave 1: 25 learners join concurrently via Promise.all
  const joinResults = await Promise.all(
    Array.from({ length: LEARNER_COUNT }, (_, idx) =>
      joinSessionRoute(
        new Request("http://localhost:8888/api/v1/sessions/join", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            roomCode,
            displayName: `Stampede Learner ${idx + 1}`,
          }),
        }),
        { params: {}, requestId: `req-stampede-join-${idx + 1}`, ip: "127.0.0.1" } as unknown as Context,
      )),
  );
  // The stampede really contends, and the server's jittered retries absorb it: no learner sees a 409.
  expect(sink.lines().filter(l => l.msg === "session write conflict; retrying").length).toBeGreaterThan(0);
  expect(joinResults.map(res => res.status)).toEqual(Array.from({ length: LEARNER_COUNT }).fill(200));

  // Every join committed exactly once: the stored participants are exactly the 25 acknowledged joins.
  const afterJoins = await sessionRepo.findById(SessionIdVo.from(sessionId));
  expect(afterJoins!.participantCount).toBe(LEARNER_COUNT);
  expect(afterJoins!.version).toBe(LEARNER_COUNT);

  const learners: Array<{ participantId: string; participantToken: string }> = [];
  for (const res of joinResults) {
    const body = (await res.json()) as { participantId: string; participantToken: string };
    learners.push(body);
  }
  expect(new Set(learners.map(l => l.participantId)).size).toBe(LEARNER_COUNT);
  expect(new Set(afterJoins!.participants.map(p => p.participantId))).toEqual(
    new Set(learners.map(l => l.participantId)),
  );

  // Wave 2: All 25 learners submit Pretest assessment concurrently
  const validPretestAnswers = Object.fromEntries(
    (DIABE_TEACH_PACK.assessmentInstrument?.questions ?? []).map((q, i) => [q.id, (i % 4) as 0 | 1 | 2 | 3]),
  );

  const pretestResults = await Promise.all(
    learners.map((learner, idx) =>
      submitAssessmentRoute(
        new Request(`http://localhost:8888/api/v1/sessions/${sessionId}/assessments/pretest`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "authorization": `Bearer ${learner.participantToken}`,
          },
          body: JSON.stringify({ answers: validPretestAnswers }),
        }),
        { params: {}, requestId: `req-stampede-pretest-${idx + 1}`, ip: "127.0.0.1" } as unknown as Context,
      )),
  );
  expect(pretestResults.map(res => res.status)).toEqual(Array.from({ length: LEARNER_COUNT }).fill(201));
  const afterPretests = await sessionRepo.findById(SessionIdVo.from(sessionId));
  expect(afterPretests!.assessmentAttempts.length).toBe(LEARNER_COUNT);
  expect(afterPretests!.version).toBe(LEARNER_COUNT * 2);

  // Advance session from pretest -> trial-orientation -> round-1:chain-mapping
  for (const seed of [undefined, "stampede-r1-seed"]) {
    const transRes = await transitionPhaseRoute(
      new Request(`http://localhost:8888/api/v1/sessions/${sessionId}/phase`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "authorization": `Bearer ${instructorToken}`,
        },
        body: JSON.stringify(seed
          ? { action: "advance", seed }
          : { action: "advance" }),
      }),
      { params: {}, requestId: "req-stampede-phase", ip: "127.0.0.1" } as unknown as Context,
    );
    expect(transRes.status).toBe(200);
  }

  // Wave 3: All 25 learners submit a Round 1 Concept Chain concurrently
  const chainResults = await Promise.all(
    learners.map((learner, idx) => {
      const row = idx % 7;
      return submitChainRoute(
        new Request(`http://localhost:8888/api/v1/sessions/${sessionId}/rounds/1/chains`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "authorization": `Bearer ${learner.participantToken}`,
          },
          body: JSON.stringify({
            path: [
              { row, col: 0 },
              { row, col: 1 },
              { row, col: 2 },
              { row, col: 3 },
            ],
            narrativeExplanation: `Stampede chain from learner ${idx + 1}`,
          }),
        }),
        { params: {}, requestId: `req-stampede-chain-${idx + 1}`, ip: "127.0.0.1" } as unknown as Context,
      );
    }),
  );
  expect(chainResults.map(res => res.status)).toEqual(Array.from({ length: LEARNER_COUNT }).fill(201));

  // Final invariant verification on the stored aggregate
  const finalSession = await sessionRepo.findById(SessionIdVo.from(sessionId));
  expect(finalSession).not.toBeNull();
  expect(finalSession!.participantCount).toBe(LEARNER_COUNT);
  expect(finalSession!.participants.length).toBe(LEARNER_COUNT);
  expect(finalSession!.assessmentAttempts.length).toBe(LEARNER_COUNT);
  expect(finalSession!.getChainsForRound(1).length).toBe(LEARNER_COUNT);
  expect(new Set(finalSession!.getChainsForRound(1).map(c => c.participantId))).toEqual(
    new Set(learners.map(l => l.participantId)),
  );
  expect(new Set(finalSession!.assessmentAttempts.map(a => a.participantId))).toEqual(
    new Set(learners.map(l => l.participantId)),
  );
  // Every committed write bumps the version exactly once:
  // 25 joins + 25 pretests + 2 phase transitions + 25 chains = 77 atomic updates
  expect(finalSession!.version).toBe(25 + 25 + 2 + 25);
}
