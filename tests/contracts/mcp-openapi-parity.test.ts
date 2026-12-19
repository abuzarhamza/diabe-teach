import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse as parseYaml } from "yaml";
import { createConnectedMcpHarness } from "../adapters/mcp-test-harness.js";

const REPO_ROOT = join(import.meta.dirname, "../..");
const OPENAPI_PATH = join(REPO_ROOT, "docs/api/openapi.yaml");

const OPERATION_ID_TO_MCP_TOOL: Readonly<Record<string, string>> = {
  signUpInstructor: "sign_up_instructor",
  verifySignUp: "verify_sign_up",
  signInInstructor: "sign_in_instructor",
  getCurrentInstructorAccount: "get_current_instructor_account",
  listCurriculumPacks: "list_curriculum_packs",
  validateCurriculumPack: "validate_curriculum_pack",
  registerCurriculumPack: "register_curriculum_pack",
  getCurriculumPackById: "get_curriculum_pack",
  getCurriculumPackVersion: "get_curriculum_pack_version",
  archiveCurriculumPack: "archive_curriculum_pack",
  unarchiveCurriculumPack: "unarchive_curriculum_pack",
  createGameSession: "create_game_session",
  joinGameSession: "join_game_session",
  getGameSessionState: "get_game_session_state",
  transitionSessionPhase: "transition_session_phase",
  extendSessionPhase: "extend_session_phase",
  endGameSession: "end_game_session",
  leaveGameSession: "leave_game_session",
  listRoundChains: "list_round_chains",
  submitConceptChain: "submit_concept_chain",
  adjudicateConceptChain: "adjudicate_concept_chain",
  getRoundStandings: "get_round_standings",
  submitAssessmentAttempt: "submit_assessment_attempt",
  submitPerceptionSurvey: "submit_perception_survey",
  getSessionAnalytics: "get_session_analytics",
};

describe("mcp server contract parity with docs/api/openapi.yaml", () => {
  it("exposes exactly 26 tools matching all 25 implemented OpenAPI operations plus check_api_health, excluding the unimplemented resend and SSE stream", async () => {
    const doc = parseYaml(readFileSync(OPENAPI_PATH, "utf8")) as {
      paths: Record<string, Record<string, { "operationId"?: string; "x-implemented"?: boolean }>>;
    };

    const implementedOps: string[] = [];
    const unimplementedOps: string[] = [];
    for (const methods of Object.values(doc.paths)) {
      for (const operation of Object.values(methods)) {
        if (!operation?.operationId) {
          continue;
        }
        if (operation["x-implemented"] === false) {
          unimplementedOps.push(operation.operationId);
        }
        else {
          implementedOps.push(operation.operationId);
        }
      }
    }

    expect(implementedOps).toHaveLength(25);
    // resendSignUpCode lands with sign-up-email-code ticket 03.
    expect(unimplementedOps).toEqual(["resendSignUpCode", "streamGameSessionEvents"]);

    const expectedTools = [
      "check_api_health",
      ...implementedOps.map((opId) => {
        const mapped = OPERATION_ID_TO_MCP_TOOL[opId];
        expect(mapped, `Missing MCP tool mapping for implemented OpenAPI operationId '${opId}'`).toBeDefined();
        return mapped!;
      }),
    ].sort();

    const harness = await createConnectedMcpHarness();
    try {
      const { tools } = await harness.client.listTools();
      const registeredNames = tools.map(tool => tool.name).sort();

      expect(registeredNames).toHaveLength(26);
      expect(registeredNames).toEqual(expectedTools);
      expect(registeredNames.some(name => name.includes("stream"))).toBe(false);

      for (const tool of tools) {
        expect(tool.inputSchema.type, `${tool.name} inputSchema.type`).toBe("object");
        expect(tool.annotations?.openWorldHint, `${tool.name} openWorldHint`).toBe(false);
        expect(tool.description?.trim().length ?? 0, `${tool.name} description`).toBeGreaterThan(10);
      }
    }
    finally {
      await harness.close();
    }
  });
});
