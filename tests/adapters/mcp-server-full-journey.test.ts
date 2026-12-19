import { describe, expect, it } from "vitest";
import { DIABE_TEACH_PACK } from "../../src/domain/curriculum-pack/diabe-teach-pack.js";
import { createConnectedMcpHarness, MCP_TEST_SIGN_UP_CODE, parseToolJson } from "./mcp-test-harness.js";

function makeCustomPack(version: string): Record<string, unknown> {
  return {
    id: "renal-journey-pack",
    title: `Renal Journey ${version}`,
    version,
    description: "End-to-end MCP verification pack for renal physiology concepts.",
    boardConfig: DIABE_TEACH_PACK.boardConfig,
    domains: DIABE_TEACH_PACK.domains,
    cards: DIABE_TEACH_PACK.cards,
    adjudicationRubric: DIABE_TEACH_PACK.adjudicationRubric,
    assessmentInstrument: DIABE_TEACH_PACK.assessmentInstrument,
    perceptionSurvey: DIABE_TEACH_PACK.perceptionSurvey,
  };
}

describe("mcp server: complete 27-tool end-to-end multi-role journey and log redaction", () => {
  it("invokes all 27 registered tools in realistic sequence with zero secret or PII leakage in logs", async () => {
    const harness = await createConnectedMcpHarness();
    const calledTools = new Set<string>();
    const secretPassword = "ultra-secret-journey-password-2026";
    const secretEmail = "Journey.Host@AKU.edu";
    const secretNarrative = "Nephrons regulate filtration pressure via efferent arteriolar tone.";
    const secretComment = "Private post-session student survey reflection text.";
    const sensitiveTokens: string[] = [];

    async function call<T = Record<string, unknown>>(
      name: string,
      args: Record<string, unknown>,
    ): Promise<T> {
      calledTools.add(name);
      const res = await harness.client.callTool({ name, arguments: args });
      expect(res.isError, `${name} should succeed, got ${JSON.stringify(res.content)}`).not.toBe(true);
      return parseToolJson<T>(res);
    }

    try {
      // 1. Health
      const health = await call<{ status: string }>("check_api_health", {});
      expect(health.status).toBe("ok");

      // 2-6. Instructor Account: sign up, ask for the code again a minute
      // later, verify the emailed code, sign in, read it
      await call("sign_up_instructor", {
        email: secretEmail,
        password: secretPassword,
      });
      harness.clock.advanceSeconds(60);
      await call("resend_sign_up_code", { email: secretEmail });
      const signedUp = await call<{ accountId: string; accountToken: string }>("verify_sign_up", {
        email: secretEmail,
        code: MCP_TEST_SIGN_UP_CODE,
      });
      sensitiveTokens.push(signedUp.accountToken);

      const signedIn = await call<{ accountToken: string }>("sign_in_instructor", {
        email: secretEmail,
        password: secretPassword,
      });
      const accountToken = signedIn.accountToken;
      sensitiveTokens.push(accountToken);

      const me = await call<{ accountId: string }>("get_current_instructor_account", { accountToken });
      expect(me.accountId).toBe(signedUp.accountId);

      // 5-11. Shared Curriculum Pack library
      await call("validate_curriculum_pack", {
        pack: makeCustomPack("1.0.0"),
        accountToken,
      });
      await call("register_curriculum_pack", {
        pack: makeCustomPack("1.0.0"),
        accountToken,
      });
      await call("list_curriculum_packs", { includeArchived: false });
      await call("get_curriculum_pack", { packId: "renal-journey-pack", token: accountToken });
      await call("get_curriculum_pack_version", {
        packId: "renal-journey-pack",
        version: "1.0.0",
        token: accountToken,
      });
      await call("archive_curriculum_pack", { packId: "renal-journey-pack", accountToken });
      await call("unarchive_curriculum_pack", { packId: "renal-journey-pack", accountToken });

      // 12-13. Create both anonymous Solo Practice and instructor Classroom Game sessions, then join classroom as 2 learners
      const soloSession = await call<{
        sessionId: string;
        instructorToken: string;
        participantId: string | null;
        participantToken: string | null;
      }>("create_game_session", {
        packId: "renal-journey-pack",
        mode: "solo",
        adjudicationMode: "peer-instructor",
        creatorDisplayName: "SoloConfidentialName",
      });
      expect(soloSession.participantId).toBeTruthy();
      expect(soloSession.participantToken).toBeTruthy();
      sensitiveTokens.push(soloSession.instructorToken, soloSession.participantToken!);

      const session = await call<{
        sessionId: string;
        roomCode: string;
        instructorToken: string;
      }>("create_game_session", {
        packId: "renal-journey-pack",
        mode: "classroom",
        adjudicationMode: "hybrid",
        accountToken,
      });
      sensitiveTokens.push(session.instructorToken);

      const learnerA = await call<{ participantId: string; participantToken: string }>("join_game_session", {
        roomCode: session.roomCode,
        displayName: "AshaConfidentialName",
      });
      const learnerB = await call<{ participantId: string; participantToken: string }>("join_game_session", {
        roomCode: session.roomCode,
        displayName: "BilalConfidentialName",
      });
      sensitiveTokens.push(learnerA.participantToken, learnerB.participantToken);

      // 14. Read state & 15. Extend pretest
      await call("get_game_session_state", {
        sessionId: session.sessionId,
        capabilityToken: session.instructorToken,
      });
      await call("extend_session_phase", {
        sessionId: session.sessionId,
        seconds: 60,
        capabilityToken: session.instructorToken,
      });

      // 16. Pretest Assessment Attempt
      const pretestAnswers: Record<string, "I_DONT_KNOW"> = {};
      for (const q of DIABE_TEACH_PACK.assessmentInstrument?.questions ?? []) {
        pretestAnswers[q.id] = "I_DONT_KNOW";
      }
      await call("submit_assessment_attempt", {
        sessionId: session.sessionId,
        stage: "pretest",
        answers: pretestAnswers,
        capabilityToken: learnerA.participantToken,
      });

      // 17. Transition to trial-orientation -> round-1:chain-mapping
      await call("transition_session_phase", {
        sessionId: session.sessionId,
        action: "advance",
        capabilityToken: session.instructorToken,
      });
      await call("transition_session_phase", {
        sessionId: session.sessionId,
        action: "advance",
        seed: "journey-seed-1",
        capabilityToken: session.instructorToken,
      });

      // 18-21. Submit chain, list chains, peer vote + instructor ruling, standings
      const chainRes = await call<{ chain: { chainId: string } }>("submit_concept_chain", {
        sessionId: session.sessionId,
        roundNumber: 1,
        path: [
          { row: 0, col: 0 },
          { row: 0, col: 1 },
          { row: 0, col: 2 },
          { row: 0, col: 3 },
        ],
        narrativeExplanation: secretNarrative,
        capabilityToken: learnerA.participantToken,
      });

      await call("list_round_chains", {
        sessionId: session.sessionId,
        roundNumber: 1,
        capabilityToken: session.instructorToken,
      });

      await call("transition_session_phase", {
        sessionId: session.sessionId,
        action: "advance",
        capabilityToken: session.instructorToken,
      });

      await call("adjudicate_concept_chain", {
        sessionId: session.sessionId,
        roundNumber: 1,
        chainId: chainRes.chain.chainId,
        action: "peer-approve",
        capabilityToken: learnerB.participantToken,
      });
      await call("adjudicate_concept_chain", {
        sessionId: session.sessionId,
        roundNumber: 1,
        chainId: chainRes.chain.chainId,
        action: "instructor-approve",
        feedback: "Verified continuity.",
        qualityScore: 9,
        capabilityToken: session.instructorToken,
      });

      await call("get_round_standings", {
        sessionId: session.sessionId,
        roundNumber: 1,
        capabilityToken: learnerA.participantToken,
      });

      // Advance to posttest (round-1:round-summary -> round-2:chain-mapping -> round-2:peer-adjudication -> round-2:round-summary -> posttest)
      for (let i = 0; i < 5; i++) {
        await call("transition_session_phase", {
          sessionId: session.sessionId,
          action: "advance",
          capabilityToken: session.instructorToken,
        });
      }

      // Posttest Assessment Attempt
      const posttestAnswers: Record<string, 0 | 1 | 2 | 3> = {};
      for (const q of DIABE_TEACH_PACK.assessmentInstrument?.questions ?? []) {
        posttestAnswers[q.id] = q.correctIndex as 0 | 1 | 2 | 3;
      }
      await call("submit_assessment_attempt", {
        sessionId: session.sessionId,
        stage: "posttest",
        answers: posttestAnswers,
        capabilityToken: learnerA.participantToken,
      });

      // Advance to feedback-survey and submit perception survey
      await call("transition_session_phase", {
        sessionId: session.sessionId,
        action: "advance",
        capabilityToken: session.instructorToken,
      });
      const surveyResponses: Record<string, 5> = {};
      for (const item of DIABE_TEACH_PACK.perceptionSurvey?.items ?? []) {
        surveyResponses[item.id] = 5;
      }
      await call("submit_perception_survey", {
        sessionId: session.sessionId,
        responses: surveyResponses,
        comments: secretComment,
        capabilityToken: learnerA.participantToken,
      });

      // 22-25. Analytics, learner leave, instructor end session
      await call("get_session_analytics", {
        sessionId: session.sessionId,
        capabilityToken: learnerA.participantToken,
      });
      await call("leave_game_session", {
        sessionId: session.sessionId,
        capabilityToken: learnerB.participantToken,
      });
      await call("end_game_session", {
        sessionId: session.sessionId,
        capabilityToken: session.instructorToken,
      });

      expect(calledTools.size).toBe(27);

      // Zero secrets or PII in Pino log output
      const rawLogs = harness.logSink.raw;
      expect(rawLogs).not.toContain(secretPassword);
      expect(rawLogs).not.toContain(secretEmail);
      expect(rawLogs).not.toContain(secretEmail.toLowerCase());
      expect(rawLogs).not.toContain("AshaConfidentialName");
      expect(rawLogs).not.toContain("BilalConfidentialName");
      expect(rawLogs).not.toContain("SoloConfidentialName");
      expect(rawLogs).not.toContain(secretNarrative);
      expect(rawLogs).not.toContain(secretComment);
      expect(rawLogs).not.toContain(MCP_TEST_SIGN_UP_CODE);
      for (const token of sensitiveTokens) {
        expect(rawLogs).not.toContain(token);
      }
    }
    finally {
      await harness.close();
    }
  });
});
