import type { APIGatewayProxyEvent } from "aws-lambda";
import { describe, expect, it } from "vitest";
import { config as packByIdConfig } from "../../netlify/functions/get-pack-by-id.js";
import { config as packVersionConfig } from "../../netlify/functions/get-pack-version.js";
import { createGetPackByIdHandler } from "../../netlify/functions/packs/get-pack-by-id.js";
import { createGetPackVersionHandler } from "../../netlify/functions/packs/get-pack-version.js";
import { resolvePathParameters } from "../../src/adapters/inbound/http/lambda-to-v2-wrapper.js";
import { HmacCapabilityTokenAdapter } from "../../src/adapters/outbound/hmac-capability-token-adapter.js";
import { InMemoryCurriculumPackRepository } from "../../src/adapters/outbound/in-memory-curriculum-pack-repository.js";
import { CurriculumPack } from "../../src/domain/curriculum-pack/curriculum-pack.js";
import { DIABE_TEACH_PACK } from "../../src/domain/curriculum-pack/diabe-teach-pack.js";

const PACK_ID = "diabe-teach";

/** v2 of Diabe-teach: every card relabelled, released after the built-in v1. */
const V2 = CurriculumPack.create({
  id: PACK_ID,
  title: DIABE_TEACH_PACK.title,
  version: "2.0.0",
  description: DIABE_TEACH_PACK.description,
  boardConfig: DIABE_TEACH_PACK.boardConfig,
  domains: DIABE_TEACH_PACK.domains,
  cards: DIABE_TEACH_PACK.cards.map(card => ({ ...card, displayLabel: `v2 ${card.displayLabel}` })),
  adjudicationRubric: DIABE_TEACH_PACK.adjudicationRubric,
  assessmentInstrument: DIABE_TEACH_PACK.assessmentInstrument,
  perceptionSurvey: DIABE_TEACH_PACK.perceptionSurvey,
  isSystemPack: true,
  isArchived: false,
  createdBy: null,
  authorName: null,
  createdAt: new Date("2026-11-20T00:00:00.000Z"),
  archivedAt: null,
} as Parameters<typeof CurriculumPack.create>[0]);

const tokenAdapter = new HmacCapabilityTokenAdapter("test-secret-key-1234567890123456");
const deps = {
  packRepo: new InMemoryCurriculumPackRepository([DIABE_TEACH_PACK, V2]),
  tokenVerifier: tokenAdapter,
};
const versionHandler = createGetPackVersionHandler(deps);
const byIdHandler = createGetPackByIdHandler(deps);

function event(pathParameters: Record<string, string>, token?: string): APIGatewayProxyEvent {
  return {
    pathParameters,
    headers: token
      ? { authorization: `Bearer ${token}` }
      : {},
  } as unknown as APIGatewayProxyEvent;
}

async function invoke(
  handler: (event: APIGatewayProxyEvent, context: any) => Promise<any>,
  request: APIGatewayProxyEvent,
) {
  const response = await handler(request, {} as any);
  return {
    statusCode: response.statusCode as number,
    body: JSON.parse(response.body),
  };
}

describe("gET /api/v1/packs/{packId}/versions/{version} (react-results 01)", () => {
  it("returns the older version's exact content after a newer version is registered", async () => {
    const response = await invoke(versionHandler, event({ packId: PACK_ID, version: DIABE_TEACH_PACK.version }));

    expect(response.statusCode).toBe(200);
    expect(response.body.pack.id).toBe(PACK_ID);
    expect(response.body.pack.version).toBe(DIABE_TEACH_PACK.version);
    expect(response.body.pack.cards.map((card: { displayLabel: string }) => card.displayLabel))
      .toEqual(DIABE_TEACH_PACK.cards.map(card => card.displayLabel));
  });

  it("returns the newer version when that one is asked for", async () => {
    const response = await invoke(versionHandler, event({ packId: PACK_ID, version: "2.0.0" }));

    expect(response.statusCode).toBe(200);
    expect(response.body.pack.version).toBe("2.0.0");
    expect(response.body.pack.cards[0].displayLabel).toBe(`v2 ${DIABE_TEACH_PACK.cards[0]!.displayLabel}`);
  });

  it("withholds the answer key with no token, exactly as the pack-by-id read does", async () => {
    const versioned = await invoke(versionHandler, event({ packId: PACK_ID, version: "2.0.0" }));
    const byId = await invoke(byIdHandler, event({ packId: PACK_ID }));

    const question = versioned.body.pack.assessmentInstrument.questions[0];
    expect(question.correctIndex).toBeUndefined();
    expect(question.explanation).toBeUndefined();
    expect(versioned.body).toEqual(byId.body);
  });

  it("includes the answer key for an instructor token", async () => {
    const token = await tokenAdapter.signToken({ role: "instructor", sessionId: "sess-1" });
    const response = await invoke(versionHandler, event({ packId: PACK_ID, version: "2.0.0" }, token));

    expect(response.statusCode).toBe(200);
    expect(response.body.pack.assessmentInstrument.questions[0].correctIndex).toBeDefined();
  });

  it("refuses an invalid token with 401 UNAUTHORIZED_TOKEN", async () => {
    const response = await invoke(versionHandler, event({ packId: PACK_ID, version: "2.0.0" }, "invalid.jwt.token"));

    expect(response.statusCode).toBe(401);
    expect(response.body.code).toBe("UNAUTHORIZED_TOKEN");
  });

  it("answers a version that was never registered with 404 PACK_NOT_FOUND and { packId, version }", async () => {
    const response = await invoke(versionHandler, event({ packId: PACK_ID, version: "9.9.9" }));

    expect(response.statusCode).toBe(404);
    expect(response.body.code).toBe("PACK_NOT_FOUND");
    expect(response.body.details).toEqual({ packId: PACK_ID, version: "9.9.9" });
  });

  it("answers an unknown pack with 404 PACK_NOT_FOUND", async () => {
    const response = await invoke(versionHandler, event({ packId: "unknown-pack", version: "1.0.0" }));

    expect(response.statusCode).toBe(404);
    expect(response.body.code).toBe("PACK_NOT_FOUND");
    expect(response.body.details).toEqual({ packId: "unknown-pack", version: "1.0.0" });
  });

  it("leaves GET /packs/{packId} unchanged: it still reads the latest version", async () => {
    const response = await invoke(byIdHandler, event({ packId: PACK_ID }));

    expect(response.statusCode).toBe(200);
    expect(response.body.pack.version).toBe("2.0.0");
  });

  it("declares its own GET route, and neither path shadows the other", () => {
    expect(packVersionConfig).toEqual({ path: "/api/v1/packs/:packId/versions/:version", method: "GET" });
    expect(packByIdConfig).toEqual({ path: "/api/v1/packs/:packId", method: "GET" });

    const versionUrl = "/api/v1/packs/diabe-teach/versions/1.0.0";
    const byIdUrl = "/api/v1/packs/diabe-teach";
    expect(resolvePathParameters(versionUrl, packVersionConfig, {})).toEqual({ packId: "diabe-teach", version: "1.0.0" });
    expect(resolvePathParameters(versionUrl, packByIdConfig, {})).toBeNull();
    expect(resolvePathParameters(byIdUrl, packByIdConfig, {})).toEqual({ packId: "diabe-teach" });
    expect(resolvePathParameters(byIdUrl, packVersionConfig, {})).toBeNull();
  });
});
