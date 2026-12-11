import type { APIGatewayProxyEvent } from "aws-lambda";
import { describe, expect, it } from "vitest";
import { createArchivePackHandler } from "../../netlify/functions/packs/archive-pack.js";
import { createGetPackByIdHandler } from "../../netlify/functions/packs/get-pack-by-id.js";
import { createGetPackVersionHandler } from "../../netlify/functions/packs/get-pack-version.js";
import { createUnarchivePackHandler } from "../../netlify/functions/packs/unarchive-pack.js";
import { InMemoryCurriculumPackRepository } from "../../src/adapters/outbound/in-memory-curriculum-pack-repository.js";
import { CurriculumPack } from "../../src/domain/curriculum-pack/curriculum-pack.js";
import { DIABE_TEACH_PACK } from "../../src/domain/curriculum-pack/diabe-teach-pack.js";
import { SignedInTeachers } from "./support/signed-in-teacher.js";

const PACK_ID = "teacher-pack";

/** A teacher's pack, never archived, in two Pack Versions (1.1.0 is the latest). */
function teacherPackVersion(version: string): CurriculumPack {
  return CurriculumPack.create({
    id: PACK_ID,
    title: "Teacher Pack",
    version,
    description: DIABE_TEACH_PACK.description,
    boardConfig: DIABE_TEACH_PACK.boardConfig,
    domains: DIABE_TEACH_PACK.domains,
    cards: DIABE_TEACH_PACK.cards,
    adjudicationRubric: DIABE_TEACH_PACK.adjudicationRubric,
    assessmentInstrument: null,
    perceptionSurvey: null,
    isSystemPack: false,
    isArchived: false,
    createdBy: "teacher-account-1",
    authorName: null,
    createdAt: new Date("2026-11-20T00:00:00.000Z"),
    archivedAt: null,
  } as Parameters<typeof CurriculumPack.create>[0]);
}

function setup() {
  const teachers = new SignedInTeachers();
  const deps = {
    packRepo: new InMemoryCurriculumPackRepository([
      teacherPackVersion("1.0.0"),
      teacherPackVersion("1.1.0"),
    ]),
    accountTokenVerifier: teachers.verifier,
    apiKey: "test-api-key",
    requireApiKey: true,
  };
  const byId = createGetPackByIdHandler(deps as never);
  const byVersion = createGetPackVersionHandler(deps as never);
  const archive = createArchivePackHandler(deps);
  const unarchive = createUnarchivePackHandler(deps);

  async function call(
    handler: (event: APIGatewayProxyEvent, context: any) => Promise<any>,
    pathParameters: Record<string, string>,
    token?: string,
  ) {
    const response = await handler({
      httpMethod: token ? "POST" : "GET",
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

  /** `isArchived` as the pack-by-id read and both exact-version reads report it. */
  async function readsOfIsArchived() {
    const latest = await call(byId, { packId: PACK_ID });
    const latestVersion = await call(byVersion, { packId: PACK_ID, version: "1.1.0" });
    const olderVersion = await call(byVersion, { packId: PACK_ID, version: "1.0.0" });
    return [latest, latestVersion, olderVersion].map(response => response.body.pack.isArchived);
  }

  return {
    teachers,
    call,
    archive,
    unarchive,
    readsOfIsArchived,
  };
}

describe("both pack reads say whether the pack is archived (react-bug-batch 01)", () => {
  it("report isArchived false, then true after archive, then false after unarchive", async () => {
    const { teachers, call, archive, unarchive, readsOfIsArchived } = setup();
    const token = await teachers.tokenFor();

    expect(await readsOfIsArchived()).toEqual([false, false, false]);

    expect((await call(archive, { packId: PACK_ID }, token)).statusCode).toBe(200);
    expect(await readsOfIsArchived()).toEqual([true, true, true]);

    expect((await call(unarchive, { packId: PACK_ID }, token)).statusCode).toBe(200);
    expect(await readsOfIsArchived()).toEqual([false, false, false]);
  });
});
