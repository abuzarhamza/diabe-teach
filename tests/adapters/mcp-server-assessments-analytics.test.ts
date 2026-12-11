import { describe, expect, it } from "vitest";
import { DIABE_TEACH_PACK } from "../../src/domain/curriculum-pack/diabe-teach-pack.js";
import { createConnectedMcpHarness, parseToolJson } from "./mcp-test-harness.js";

function buildAssessmentAnswers(choice: 0 | 1 | 2 | 3 | "I_DONT_KNOW"): Record<string, 0 | 1 | 2 | 3 | "I_DONT_KNOW"> {
  const answers: Record<string, 0 | 1 | 2 | 3 | "I_DONT_KNOW"> = {};
  for (const q of DIABE_TEACH_PACK.assessmentInstrument?.questions ?? []) {
    answers[q.id] = choice;
  }
  return answers;
}

function buildSurveyResponses(rating: 1 | 2 | 3 | 4 | 5): Record<string, 1 | 2 | 3 | 4 | 5> {
  const responses: Record<string, 1 | 2 | 3 | 4 | 5> = {};
  for (const item of DIABE_TEACH_PACK.perceptionSurvey?.items ?? []) {
    responses[item.id] = rating;
  }
  return responses;
}

describe("mcp server: Assessment Attempt, perception survey and session analytics tools", () => {
  it("lists all 3 tools with accurate annotations", async () => {
    const harness = await createConnectedMcpHarness();
    try {
      const { tools } = await harness.client.listTools();
      const byName = new Map(tools.map(t => [t.name, t]));

      expect(byName.get("submit_assessment_attempt")?.annotations).toMatchObject({
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      });
      expect(byName.get("submit_perception_survey")?.annotations).toMatchObject({
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      });
      expect(byName.get("get_session_analytics")?.annotations).toMatchObject({
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      });
    }
    finally {
      await harness.close();
    }
  });

  it("records pretest/posttest Assessment Attempts, perception survey, role-scoped analytics, and redacts survey comments from logs", async () => {
    const harness = await createConnectedMcpHarness();
    const secretSurveyComment = "Very confidential reflection comment from learner.";
    try {
      const { accountToken } = parseToolJson<{ accountToken: string }>(
        await harness.client.callTool({
          name: "sign_up_instructor",
          arguments: { email: "analytics@aku.edu", password: "valid-password-123" },
        }),
      );
      const session = parseToolJson<{
        sessionId: string;
        roomCode: string;
        instructorToken: string;
      }>(
        await harness.client.callTool({
          name: "create_game_session",
          arguments: {
            packId: DIABE_TEACH_PACK.id.value,
            mode: "classroom",
            adjudicationMode: "hybrid",
            accountToken,
          },
        }),
      );
      const learner = parseToolJson<{ participantId: string; participantToken: string }>(
        await harness.client.callTool({
          name: "join_game_session",
          arguments: { roomCode: session.roomCode, displayName: "Zara" },
        }),
      );

      // Foreign session tokens refused on all 3 tools
      const foreignSession = parseToolJson<{ instructorToken: string; participantToken: string }>(
        await harness.client.callTool({
          name: "create_game_session",
          arguments: {
            packId: DIABE_TEACH_PACK.id.value,
            mode: "solo",
            adjudicationMode: "peer-instructor",
          },
        }),
      );
      const crossAssessment = await harness.client.callTool({
        name: "submit_assessment_attempt",
        arguments: {
          sessionId: session.sessionId,
          stage: "pretest",
          answers: buildAssessmentAnswers("I_DONT_KNOW"),
          capabilityToken: foreignSession.participantToken,
        },
      });
      expect(crossAssessment.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(crossAssessment).code).toBe("FORBIDDEN_ROLE");

      // Incomplete assessment refused with ASSESSMENT_INCOMPLETE
      const firstQuestionId = DIABE_TEACH_PACK.assessmentInstrument!.questions[0]!.id;
      const incompletePretest = await harness.client.callTool({
        name: "submit_assessment_attempt",
        arguments: {
          sessionId: session.sessionId,
          stage: "pretest",
          answers: { [firstQuestionId]: "I_DONT_KNOW" },
          capabilityToken: learner.participantToken,
        },
      });
      expect(incompletePretest.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(incompletePretest).code).toBe("ASSESSMENT_INCOMPLETE");

      // Submit pretest with "I_DONT_KNOW" choices (Uncertainty Calibration)
      const pretest = parseToolJson<{ stage: string; recordedCount: number }>(
        await harness.client.callTool({
          name: "submit_assessment_attempt",
          arguments: {
            sessionId: session.sessionId,
            stage: "pretest",
            answers: buildAssessmentAnswers("I_DONT_KNOW"),
            capabilityToken: learner.participantToken,
          },
        }),
      );
      expect(pretest.stage).toBe("pretest");
      expect(pretest.recordedCount).toBe(DIABE_TEACH_PACK.assessmentInstrument?.questions.length);

      // Duplicate pretest refused
      const dupPretest = await harness.client.callTool({
        name: "submit_assessment_attempt",
        arguments: {
          sessionId: session.sessionId,
          stage: "pretest",
          answers: buildAssessmentAnswers("I_DONT_KNOW"),
          capabilityToken: learner.participantToken,
        },
      });
      expect(dupPretest.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(dupPretest).code).toBe("ASSESSMENT_ALREADY_SUBMITTED");

      // Advance through phases to posttest
      for (let i = 0; i < 8; i++) {
        await harness.client.callTool({
          name: "transition_session_phase",
          arguments: {
            sessionId: session.sessionId,
            action: "advance",
            capabilityToken: session.instructorToken,
          },
        });
      }

      // Submit posttest with correct answers
      const correctAnswers: Record<string, 0 | 1 | 2 | 3> = {};
      for (const q of DIABE_TEACH_PACK.assessmentInstrument?.questions ?? []) {
        correctAnswers[q.id] = q.correctIndex as 0 | 1 | 2 | 3;
      }
      const posttest = parseToolJson<{
        stage: string;
        report: { posttestScore: number };
        answerKeyReview: unknown[];
      }>(
        await harness.client.callTool({
          name: "submit_assessment_attempt",
          arguments: {
            sessionId: session.sessionId,
            stage: "posttest",
            answers: correctAnswers,
            capabilityToken: learner.participantToken,
          },
        }),
      );
      expect(posttest.stage).toBe("posttest");
      expect(posttest.answerKeyReview.length).toBeGreaterThan(0);

      // Advance to feedback-survey
      await harness.client.callTool({
        name: "transition_session_phase",
        arguments: {
          sessionId: session.sessionId,
          action: "advance",
          capabilityToken: session.instructorToken,
        },
      });

      // Instructor cannot submit survey
      const instructorSurvey = await harness.client.callTool({
        name: "submit_perception_survey",
        arguments: {
          sessionId: session.sessionId,
          responses: buildSurveyResponses(5),
          capabilityToken: session.instructorToken,
        },
      });
      expect(instructorSurvey.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(instructorSurvey).code).toBe("FORBIDDEN_ROLE");

      // Cross-session token refused on submit_perception_survey
      const crossSurvey = await harness.client.callTool({
        name: "submit_perception_survey",
        arguments: {
          sessionId: session.sessionId,
          responses: buildSurveyResponses(5),
          capabilityToken: foreignSession.participantToken,
        },
      });
      expect(crossSurvey.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(crossSurvey).code).toBe("FORBIDDEN_ROLE");

      // Invalid survey payloads: out-of-range Likert rating and comments exceeding 1000 words
      const firstSurveyItemId = DIABE_TEACH_PACK.perceptionSurvey!.items[0]!.id;
      const outOfRangeSurvey = await harness.client.callTool({
        name: "submit_perception_survey",
        arguments: {
          sessionId: session.sessionId,
          responses: { [firstSurveyItemId]: 6 },
          capabilityToken: learner.participantToken,
        },
      });
      expect(outOfRangeSurvey.isError).toBe(true);

      const overlongCommentsSurvey = await harness.client.callTool({
        name: "submit_perception_survey",
        arguments: {
          sessionId: session.sessionId,
          responses: buildSurveyResponses(5),
          comments: Array.from({ length: 1005 }).fill("word").join(" "),
          capabilityToken: learner.participantToken,
        },
      });
      expect(overlongCommentsSurvey.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(overlongCommentsSurvey).code).toBe("SURVEY_COMMENTS_TOO_LONG");

      // Participant submits perception survey once; duplicate refused
      const survey = parseToolJson<{ participantId: string; recordedItemCount: number }>(
        await harness.client.callTool({
          name: "submit_perception_survey",
          arguments: {
            sessionId: session.sessionId,
            responses: buildSurveyResponses(5),
            comments: secretSurveyComment,
            capabilityToken: learner.participantToken,
          },
        }),
      );
      expect(survey.participantId).toBe(learner.participantId);
      expect(survey.recordedItemCount).toBe(DIABE_TEACH_PACK.perceptionSurvey?.items.length);

      const dupSurvey = await harness.client.callTool({
        name: "submit_perception_survey",
        arguments: {
          sessionId: session.sessionId,
          responses: buildSurveyResponses(4),
          capabilityToken: learner.participantToken,
        },
      });
      expect(dupSurvey.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(dupSurvey).code).toBe("SURVEY_ALREADY_SUBMITTED");

      // Analytics: instructor gets cohortSummary only; participant gets participantReport + cohortSummary
      const instructorAnalytics = parseToolJson<{
        role: string;
        participantReport?: unknown;
        cohortSummary: { participantCount: number; boardNeglectHeatmaps: unknown[] };
      }>(
        await harness.client.callTool({
          name: "get_session_analytics",
          arguments: {
            sessionId: session.sessionId,
            capabilityToken: session.instructorToken,
          },
        }),
      );
      expect(instructorAnalytics.role).toBe("instructor");
      expect(instructorAnalytics.participantReport).toBeUndefined();
      expect(instructorAnalytics.cohortSummary.participantCount).toBe(1);

      const learnerAnalytics = parseToolJson<{
        role: string;
        participantReport?: { participantId: string };
        cohortSummary: { participantCount: number };
      }>(
        await harness.client.callTool({
          name: "get_session_analytics",
          arguments: {
            sessionId: session.sessionId,
            capabilityToken: learner.participantToken,
          },
        }),
      );
      expect(learnerAnalytics.role).toBe("participant");
      expect(learnerAnalytics.participantReport?.participantId).toBe(learner.participantId);

      // Cross-session token refused on get_session_analytics
      const crossAnalytics = await harness.client.callTool({
        name: "get_session_analytics",
        arguments: {
          sessionId: session.sessionId,
          capabilityToken: foreignSession.instructorToken,
        },
      });
      expect(crossAnalytics.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(crossAnalytics).code).toBe("FORBIDDEN_ROLE");

      // Logs must never leak survey comments
      expect(harness.logSink.raw).not.toContain(secretSurveyComment);
    }
    finally {
      await harness.close();
    }
  });
});
