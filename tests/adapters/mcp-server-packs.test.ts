import { describe, expect, it } from "vitest";
import { DIABE_TEACH_PACK } from "../../src/domain/curriculum-pack/diabe-teach-pack.js";
import {
  createConnectedMcpHarness,
  createInMemoryMcpDependencies,
  parseToolJson,
} from "./mcp-test-harness.js";

function makeCustomPackPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "cardio-basics",
    title: "Cardio Basics",
    version: "1.0.0",
    description: "Cardiovascular physiology concept chain pack for medical students.",
    boardConfig: DIABE_TEACH_PACK.boardConfig,
    domains: DIABE_TEACH_PACK.domains,
    cards: DIABE_TEACH_PACK.cards,
    adjudicationRubric: DIABE_TEACH_PACK.adjudicationRubric,
    assessmentInstrument: DIABE_TEACH_PACK.assessmentInstrument,
    perceptionSurvey: DIABE_TEACH_PACK.perceptionSurvey,
    ...overrides,
  };
}

describe("mcp server: shared Curriculum Pack library tools", () => {
  it("lists all 7 Curriculum Pack tools with accurate annotations", async () => {
    const harness = await createConnectedMcpHarness();
    try {
      const { tools } = await harness.client.listTools();
      const byName = new Map(tools.map(t => [t.name, t]));

      expect(byName.get("list_curriculum_packs")?.annotations).toMatchObject({
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      });
      expect(byName.get("validate_curriculum_pack")?.annotations).toMatchObject({
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      });
      expect(byName.get("register_curriculum_pack")?.annotations).toMatchObject({
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      });
      expect(byName.get("get_curriculum_pack")?.annotations).toMatchObject({
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      });
      expect(byName.get("get_curriculum_pack_version")?.annotations).toMatchObject({
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      });
      expect(byName.get("archive_curriculum_pack")?.annotations).toMatchObject({
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      });
      expect(byName.get("unarchive_curriculum_pack")?.annotations).toMatchObject({
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      });
    }
    finally {
      await harness.close();
    }
  });

  it("supports the full Curriculum Pack authoring lifecycle with role-aware answer keys and System Pack protection", async () => {
    const harness = await createConnectedMcpHarness();
    try {
      // Sign up teacher for Account Token
      const signUp = parseToolJson<{ accountToken: string }>(
        await harness.client.callTool({
          name: "sign_up_instructor",
          arguments: { email: "author@aku.edu", password: "valid-password-123" },
        }),
      );
      const { accountToken } = signUp;

      // Anonymous validate & register are refused fail-closed
      const anonValidate = await harness.client.callTool({
        name: "validate_curriculum_pack",
        arguments: {
          pack: makeCustomPackPayload(),
        },
      });
      expect(anonValidate.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(anonValidate).code).toBe("UNAUTHORIZED_TOKEN");

      // Capability Token refused on AccountAuth pack mutation
      const capToken = await harness.deps.tokenSigner.signToken({
        role: "instructor",
        sessionId: "sess-1",
      });
      const capRegister = await harness.client.callTool({
        name: "register_curriculum_pack",
        arguments: {
          pack: makeCustomPackPayload(),
          accountToken: capToken,
        },
      });
      expect(capRegister.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(capRegister).code).toBe("UNAUTHORIZED_TOKEN");

      // Validate draft pack with Account Token
      const validateRes = await harness.client.callTool({
        name: "validate_curriculum_pack",
        arguments: {
          pack: makeCustomPackPayload(),
          accountToken,
        },
      });
      expect(validateRes.isError).not.toBe(true);
      expect(parseToolJson<{ valid: boolean }>(validateRes).valid).toBe(true);

      // Register v1.0.0
      const regV1 = await harness.client.callTool({
        name: "register_curriculum_pack",
        arguments: {
          pack: makeCustomPackPayload(),
          accountToken,
        },
      });
      expect(regV1.isError).not.toBe(true);
      expect(parseToolJson<{ packId: string; version: string }>(regV1)).toMatchObject({
        packId: "cardio-basics",
        version: "1.0.0",
      });

      // Duplicate (packId, version) refused
      const dupV1 = await harness.client.callTool({
        name: "register_curriculum_pack",
        arguments: {
          pack: makeCustomPackPayload(),
          accountToken,
        },
      });
      expect(dupV1.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(dupV1).code).toBe("PACK_ALREADY_EXISTS");

      // Release v1.1.0
      const regV2 = await harness.client.callTool({
        name: "register_curriculum_pack",
        arguments: {
          pack: makeCustomPackPayload({ version: "1.1.0", title: "Cardio Basics v1.1" }),
          accountToken,
        },
      });
      expect(regV2.isError).not.toBe(true);

      // Anonymous get hides assessment answer keys; teacher AccountToken and instructor CapabilityToken see them
      const anonGet = parseToolJson<{
        pack: { version: string; assessmentInstrument?: { questions: Array<{ correctIndex?: number }> } };
      }>(
        await harness.client.callTool({
          name: "get_curriculum_pack",
          arguments: { packId: "cardio-basics" },
        }),
      );
      expect(anonGet.pack.version).toBe("1.1.0");
      expect(anonGet.pack.assessmentInstrument?.questions[0]?.correctIndex).toBeUndefined();

      const participantToken = await harness.deps.tokenSigner.signToken({
        role: "participant",
        sessionId: "sess-1",
        participantId: "p-1",
      });
      const learnerGet = parseToolJson<{
        pack: { assessmentInstrument?: { questions: Array<{ correctIndex?: number }> } };
      }>(
        await harness.client.callTool({
          name: "get_curriculum_pack",
          arguments: { packId: "cardio-basics", token: participantToken },
        }),
      );
      expect(learnerGet.pack.assessmentInstrument?.questions[0]?.correctIndex).toBeUndefined();

      const teacherGet = parseToolJson<{
        pack: { assessmentInstrument?: { questions: Array<{ correctIndex?: number }> } };
      }>(
        await harness.client.callTool({
          name: "get_curriculum_pack",
          arguments: { packId: "cardio-basics", token: accountToken },
        }),
      );
      expect(teacherGet.pack.assessmentInstrument?.questions[0]?.correctIndex).toBeTypeOf("number");

      // Pinned version lookup with instructor CapabilityToken returns v1.0.0 with answer keys
      const pinnedGet = parseToolJson<{
        pack: { version: string; assessmentInstrument?: { questions: Array<{ correctIndex?: number }> } };
      }>(
        await harness.client.callTool({
          name: "get_curriculum_pack_version",
          arguments: { packId: "cardio-basics", version: "1.0.0", token: capToken },
        }),
      );
      expect(pinnedGet.pack.version).toBe("1.0.0");
      expect(pinnedGet.pack.assessmentInstrument?.questions[0]?.correctIndex).toBeTypeOf("number");

      // Invalid token fails closed on pack read
      const badTokenGet = await harness.client.callTool({
        name: "get_curriculum_pack",
        arguments: { packId: "cardio-basics", token: "not-a-valid-jwt" },
      });
      expect(badTokenGet.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(badTokenGet).code).toBe("UNAUTHORIZED_TOKEN");

      // Archive non-system pack hides it from default list, reveals it with includeArchived
      const archRes = await harness.client.callTool({
        name: "archive_curriculum_pack",
        arguments: { packId: "cardio-basics", accountToken },
      });
      expect(archRes.isError).not.toBe(true);
      expect(parseToolJson<{ isArchived: boolean }>(archRes).isArchived).toBe(true);

      const activeList = parseToolJson<{ packs: Array<{ id: string }> }>(
        await harness.client.callTool({ name: "list_curriculum_packs", arguments: {} }),
      );
      expect(activeList.packs.some(p => p.id === "cardio-basics")).toBe(false);

      const allList = parseToolJson<{ packs: Array<{ id: string; authorHandle: string | null }> }>(
        await harness.client.callTool({
          name: "list_curriculum_packs",
          arguments: { includeArchived: true },
        }),
      );
      expect(allList.packs.find(p => p.id === "cardio-basics")?.authorHandle).toBe("author");

      // Unarchive restores it
      const unarchRes = await harness.client.callTool({
        name: "unarchive_curriculum_pack",
        arguments: { packId: "cardio-basics", accountToken },
      });
      expect(unarchRes.isError).not.toBe(true);
      expect(parseToolJson<{ isArchived: boolean }>(unarchRes).isArchived).toBe(false);

      // System Pack cannot be archived
      const sysArchRes = await harness.client.callTool({
        name: "archive_curriculum_pack",
        arguments: { packId: DIABE_TEACH_PACK.id.value, accountToken },
      });
      expect(sysArchRes.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(sysArchRes).code).toBe("PACK_IS_SYSTEM_PACK");
    }
    finally {
      await harness.close();
    }
  });

  it("falls back to defaultTokens.accountToken when defaultTokens.capabilityToken is whitespace", async () => {
    const base = createInMemoryMcpDependencies();
    const { token: accountToken } = await base.deps.accountTokenSigner.signAccountToken(
      {
        accountId: "acct-whitespace-fallback",
        email: "fallback-pack@aku.edu",
      },
      base.clock.now(),
    );
    const harness = await createConnectedMcpHarness(
      {
        defaultTokens: {
          capabilityToken: "   ",
          accountToken,
        },
      },
      base,
    );
    try {
      const res = await harness.client.callTool({
        name: "get_curriculum_pack",
        arguments: { packId: DIABE_TEACH_PACK.id.value },
      });
      expect(res.isError).not.toBe(true);
      const parsed = parseToolJson<{
        pack: { assessmentInstrument?: { questions: Array<{ correctIndex?: number }> } };
      }>(res);
      expect(parsed.pack.assessmentInstrument?.questions[0]?.correctIndex).toBeTypeOf("number");
    }
    finally {
      await harness.close();
    }
  });
});
