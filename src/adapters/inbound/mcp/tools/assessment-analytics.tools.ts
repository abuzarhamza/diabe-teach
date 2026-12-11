import type { McpServer } from "@modelcontextprotocol/server";
import type { LikertRating, McqAnswerChoice } from "../../../../domain/game-session/game-session.types.js";
import type { McpAuthResolver } from "../mcp-auth.js";
import type { McpServerDependencies } from "../mcp-server.types.js";
import type { McpToolExecutor } from "../mcp-tool-executor.js";
import { z } from "zod";
import { GetSessionAnalyticsUseCase } from "../../../../application/use-cases/get-session-analytics.use-case.js";
import { SubmitAssessmentUseCase } from "../../../../application/use-cases/submit-assessment.use-case.js";
import { SubmitPerceptionSurveyUseCase } from "../../../../application/use-cases/submit-perception-survey.use-case.js";

const MCQ_ANSWER_SCHEMA = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal("I_DONT_KNOW"),
]);

const LIKERT_RATING_SCHEMA = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
]);

export function registerAssessmentAndAnalyticsTools(
  server: McpServer,
  deps: McpServerDependencies,
  auth: McpAuthResolver,
  executor: McpToolExecutor,
): void {
  const submitAssessmentUseCase = new SubmitAssessmentUseCase({
    sessionRepo: deps.sessionRepo,
    packRepo: deps.packRepo,
    writeConflictBackoff: deps.writeConflictBackoff,
  });
  const submitSurveyUseCase = new SubmitPerceptionSurveyUseCase({
    sessionRepo: deps.sessionRepo,
    packRepo: deps.packRepo,
    writeConflictBackoff: deps.writeConflictBackoff,
  });
  const analyticsUseCase = new GetSessionAnalyticsUseCase({
    sessionRepo: deps.sessionRepo,
    packRepo: deps.packRepo,
  });

  server.registerTool(
    "submit_assessment_attempt",
    {
      title: "Submit Assessment Attempt",
      description: "Submit a one-shot pretest or posttest Assessment Attempt (option indices 0-3 or 'I_DONT_KNOW' for Uncertainty Calibration). Participant Capability Token only.",
      inputSchema: z.object({
        sessionId: z.string().describe("Target Game Session identifier."),
        stage: z.enum(["pretest", "posttest"]).describe("Assessment stage."),
        answers: z.record(z.string(), MCQ_ANSWER_SCHEMA).describe("Map of questionId to option index (0-3) or 'I_DONT_KNOW'."),
        capabilityToken: z.string().optional().describe("Optional participant Capability Token JWT; falls back to HTTP Authorization header or stdio env default."),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (args, ctx) => executor.execute({
      toolName: "submit_assessment_attempt",
      safeLogIds: { sessionId: args.sessionId },
      run: async () => {
        const verifiedCapability = await auth.requireCapabilityAuth(
          args.capabilityToken,
          ctx,
          executor.logger,
          args.sessionId,
        );
        executor.validateRequestBody("submitAssessmentAttempt", { answers: args.answers });
        const result = await submitAssessmentUseCase.execute(
          {
            sessionId: args.sessionId,
            stage: args.stage,
            answers: args.answers as Readonly<Record<string, McqAnswerChoice>>,
            verifiedCapability,
          },
          executor.logger,
        );
        return { ...result };
      },
      extractResultIds: result => ({ participantId: result.participantId }),
    }),
  );

  server.registerTool(
    "submit_perception_survey",
    {
      title: "Submit Perception Survey",
      description: "Submit a one-shot 5-point Likert perception survey with optional comments during the feedback-survey phase. Participant Capability Token only.",
      inputSchema: z.object({
        sessionId: z.string().describe("Target Game Session identifier."),
        responses: z.record(z.string(), LIKERT_RATING_SCHEMA).describe("Map of survey item ID to Likert rating (1-5)."),
        comments: z.string().optional().describe("Optional free-text feedback comments (up to 1000 words)."),
        capabilityToken: z.string().optional().describe("Optional participant Capability Token JWT; falls back to HTTP Authorization header or stdio env default."),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (args, ctx) => executor.execute({
      toolName: "submit_perception_survey",
      safeLogIds: { sessionId: args.sessionId },
      run: async () => {
        const verifiedCapability = await auth.requireCapabilityAuth(
          args.capabilityToken,
          ctx,
          executor.logger,
          args.sessionId,
        );
        const body = {
          responses: args.responses,
          ...(args.comments !== undefined
            ? { comments: args.comments }
            : {}),
        };
        executor.validateRequestBody("submitPerceptionSurvey", body);
        const result = await submitSurveyUseCase.execute(
          {
            sessionId: args.sessionId,
            responses: args.responses as Readonly<Record<string, LikertRating>>,
            ...(args.comments !== undefined
              ? { comments: args.comments }
              : {}),
            verifiedCapability,
          },
          executor.logger,
        );
        return {
          participantId: result.participantId,
          recordedItemCount: result.recordedItemCount,
          submittedAt: result.submittedAt,
        };
      },
      extractResultIds: result => ({ participantId: result.participantId }),
    }),
  );

  server.registerTool(
    "get_session_analytics",
    {
      title: "Get Session Analytics",
      description: "Fetch end-of-game analytics: cohort summary (including Chain Diversity Index and Board Neglect Heatmap) for instructors, plus personal report for participants.",
      inputSchema: z.object({
        sessionId: z.string().describe("Target Game Session identifier."),
        capabilityToken: z.string().optional().describe("Optional session Capability Token JWT; falls back to HTTP Authorization header or stdio env default."),
      }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args, ctx) => executor.execute({
      toolName: "get_session_analytics",
      safeLogIds: { sessionId: args.sessionId },
      run: async () => {
        const verifiedCapability = await auth.requireCapabilityAuth(
          args.capabilityToken,
          ctx,
          executor.logger,
          args.sessionId,
        );
        const result = await analyticsUseCase.execute(
          {
            sessionId: args.sessionId,
            verifiedCapability,
          },
          executor.logger,
        );
        return result.role === "participant"
          ? {
              role: result.role,
              participantReport: result.participantReport,
              cohortSummary: result.cohortSummary,
            }
          : {
              role: result.role,
              cohortSummary: result.cohortSummary,
            };
      },
    }),
  );
}
