import type { APIGatewayProxyEvent } from "aws-lambda";
import { describe, expect, it } from "vitest";
import { createGetPackByIdHandler } from "../../netlify/functions/packs/get-pack-by-id.js";
import { createGetPackVersionHandler } from "../../netlify/functions/packs/get-pack-version.js";
import { createRegisterPackHandler } from "../../netlify/functions/packs/register-pack.js";
import { HmacCapabilityTokenAdapter } from "../../src/adapters/outbound/hmac-capability-token-adapter.js";
import { InMemoryCurriculumPackRepository } from "../../src/adapters/outbound/in-memory-curriculum-pack-repository.js";
import { CurriculumPack } from "../../src/domain/curriculum-pack/curriculum-pack.js";
import { DIABE_TEACH_PACK } from "../../src/domain/curriculum-pack/diabe-teach-pack.js";
import { SignedInTeachers } from "./support/signed-in-teacher.js";

const PACK_ID = "teacher-quiz-pack";

/** A teacher's pack with Diabe-teach's Pretest/Posttest quiz (its first question's key is option 0). */
const TEACHER_QUIZ_PACK = CurriculumPack.create({
  id: PACK_ID,
  title: "Teacher Quiz Pack",
  version: "1.0.0",
  description: DIABE_TEACH_PACK.description,
  boardConfig: DIABE_TEACH_PACK.boardConfig,
  domains: DIABE_TEACH_PACK.domains,
  cards: DIABE_TEACH_PACK.cards,
  adjudicationRubric: DIABE_TEACH_PACK.adjudicationRubric,
  assessmentInstrument: DIABE_TEACH_PACK.assessmentInstrument,
  perceptionSurvey: DIABE_TEACH_PACK.perceptionSurvey,
  isSystemPack: false,
  isArchived: false,
  createdBy: "teacher-account-1",
  authorName: null,
  createdAt: new Date("2026-11-20T00:00:00.000Z"),
  archivedAt: null,
} as Parameters<typeof CurriculumPack.create>[0]);

const FIRST_QUESTION_KEY = {
  id: "dm-mcq-01",
  correctIndex: 0,
  explanation: "Pancreatic beta cells cleave proinsulin into equimolar amounts of insulin and C-peptide; pharmaceutical insulin preparations contain no C-peptide.",
};

function setup() {
  const teachers = new SignedInTeachers();
  const capabilityTokens = new HmacCapabilityTokenAdapter("test-secret-key-1234567890123456");
  const packRepo = new InMemoryCurriculumPackRepository([TEACHER_QUIZ_PACK]);
  const deps = {
    packRepo,
    tokenVerifier: capabilityTokens,
    accountTokenVerifier: teachers.verifier,
    apiKey: "test-api-key",
    requireApiKey: true,
  };
  const byId = createGetPackByIdHandler(deps as never);
  const byVersion = createGetPackVersionHandler(deps as never);

  async function call(
    handler: (event: APIGatewayProxyEvent, context: any) => Promise<any>,
    pathParameters: Record<string, string>,
    token?: string,
  ) {
    const response = await handler({
      httpMethod: "GET",
      pathParameters,
      headers: token
        ? { "authorization": `Bearer ${token}`, "x-api-key": "test-api-key" }
        : { "x-api-key": "test-api-key" },
      body: null,
    } as unknown as APIGatewayProxyEvent, {} as any);
    return {
      statusCode: response.statusCode as number,
      body: JSON.parse(response.body),
    };
  }

  const register = createRegisterPackHandler(deps as never);

  /** POST /api/v1/packs with the teacher's Account Token, as the Pack Editor's "save as new version" sends it. */
  async function registerNewVersion(body: Record<string, unknown>, token: string) {
    const response = await register({
      httpMethod: "POST",
      path: "/api/v1/packs",
      pathParameters: null,
      headers: { "content-type": "application/json", "authorization": `Bearer ${token}`, "x-api-key": "test-api-key" },
      body: JSON.stringify(body),
    } as unknown as APIGatewayProxyEvent, {} as any);
    return {
      statusCode: response.statusCode as number,
      body: JSON.parse(response.body),
    };
  }

  return {
    teachers,
    capabilityTokens,
    registerNewVersion,
    packRepo,
    deps,
    readLatest: (token?: string) => call(byId, { packId: PACK_ID }, token),
    readVersion: (token?: string) => call(byVersion, { packId: PACK_ID, version: "1.0.0" }, token),
  };
}

function firstQuestion(body: any) {
  return body.pack.assessmentInstrument.questions[0];
}

describe("pack reads and the quiz's answer keys", () => {
  it("show a signed-in teacher (Account Token) each question's correctIndex and explanation on the latest read", async () => {
    const { teachers, readLatest } = setup();

    const response = await readLatest(await teachers.tokenFor());

    expect(response.statusCode).toBe(200);
    expect(firstQuestion(response.body)).toMatchObject(FIRST_QUESTION_KEY);
  });

  it("show a signed-in teacher the answer keys on the exact Pack Version read too", async () => {
    const { teachers, readVersion } = setup();

    const response = await readVersion(await teachers.tokenFor());

    expect(response.statusCode).toBe(200);
    expect(firstQuestion(response.body)).toMatchObject(FIRST_QUESTION_KEY);
  });

  it("never show a learner (participant Capability Token) or an anonymous caller the answer keys, on either read", async () => {
    const { capabilityTokens, readLatest, readVersion } = setup();
    const learner = await capabilityTokens.signToken({ role: "participant", sessionId: "sess-1", participantId: "p-1" });

    const responses = [
      await readLatest(learner),
      await readVersion(learner),
      await readLatest(),
      await readVersion(),
    ];

    for (const response of responses) {
      expect(response.statusCode).toBe(200);
      for (const question of response.body.pack.assessmentInstrument.questions) {
        expect(question).not.toHaveProperty("correctIndex");
        expect(question).not.toHaveProperty("explanation");
      }
    }
  });

  it("refuse an invalid or expired Account Token with 401 on both reads, never falling back to the anonymous view", async () => {
    const { readLatest, readVersion } = setup();

    const responses = [
      await readLatest("fake-account-token-never-issued"),
      await readVersion("fake-account-token-never-issued"),
    ];

    expect(responses.map(response => [response.statusCode, response.body.code])).toEqual([
      [401, "UNAUTHORIZED_TOKEN"],
      [401, "UNAUTHORIZED_TOKEN"],
    ]);
  });

  it("let a teacher register a new version built from their read of a pack with a quiz (version bumped), keeping the answer keys", async () => {
    const { teachers, readLatest, registerNewVersion } = setup();
    const token = await teachers.tokenFor();
    const { pack } = (await readLatest(token)).body;
    const { isSystemPack: _system, isArchived: _archived, ...content } = pack;

    const registered = await registerNewVersion({ ...content, version: "1.0.1" }, token);
    const newVersion = await readLatest(token);

    expect(registered.statusCode).toBe(201);
    expect(registered.body).toMatchObject({ packId: PACK_ID, version: "1.0.1" });
    expect(newVersion.body.pack.version).toBe("1.0.1");
    expect(firstQuestion(newVersion.body)).toMatchObject(FIRST_QUESTION_KEY);
  });
});
