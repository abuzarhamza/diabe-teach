import type { McpServer } from "@modelcontextprotocol/server";
import type { McpAuthResolver } from "../mcp-auth.js";
import type { McpServerDependencies } from "../mcp-server.types.js";
import type { McpToolExecutor } from "../mcp-tool-executor.js";
import { z } from "zod";
import { AdjudicateConceptChainUseCase } from "../../../../application/use-cases/adjudicate-concept-chain.use-case.js";
import { GetRoundStandingsUseCase } from "../../../../application/use-cases/get-round-standings.use-case.js";
import { ListRoundChainsUseCase } from "../../../../application/use-cases/list-round-chains.use-case.js";
import { SubmitConceptChainUseCase } from "../../../../application/use-cases/submit-concept-chain.use-case.js";

const ROUND_NUMBER_SCHEMA = z.union([
  z.literal(1),
  z.literal(2),
]);

const GRID_COORD_SCHEMA = z.object({
  row: z.number().int().min(0),
  col: z.number().int().min(0),
});

export function registerChainTools(
  server: McpServer,
  deps: McpServerDependencies,
  auth: McpAuthResolver,
  executor: McpToolExecutor,
): void {
  const listChainsUseCase = new ListRoundChainsUseCase({
    sessionRepo: deps.sessionRepo,
  });
  const submitChainUseCase = new SubmitConceptChainUseCase({
    sessionRepo: deps.sessionRepo,
    packRepo: deps.packRepo,
    clock: deps.clock,
    writeConflictBackoff: deps.writeConflictBackoff,
  });
  const adjudicateChainUseCase = new AdjudicateConceptChainUseCase({
    sessionRepo: deps.sessionRepo,
    writeConflictBackoff: deps.writeConflictBackoff,
  });
  const standingsUseCase = new GetRoundStandingsUseCase({
    sessionRepo: deps.sessionRepo,
  });

  server.registerTool(
    "list_round_chains",
    {
      title: "List Gameplay Round Concept Chains",
      description: "List Concept Chains submitted in Gameplay Round 1 or 2 visible to the caller's role and current phase. Requires a session-bound Capability Token.",
      inputSchema: z.object({
        sessionId: z.string().describe("Target Game Session identifier."),
        roundNumber: ROUND_NUMBER_SCHEMA.describe("Gameplay Round number (1 or 2)."),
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
      toolName: "list_round_chains",
      safeLogIds: { sessionId: args.sessionId, roundNumber: args.roundNumber },
      run: async () => {
        const verifiedCapability = await auth.requireCapabilityAuth(
          args.capabilityToken,
          ctx,
          executor.logger,
          args.sessionId,
        );
        const result = await listChainsUseCase.execute(
          {
            sessionId: args.sessionId,
            roundNumber: args.roundNumber,
            verifiedCapability,
          },
          executor.logger,
        );
        return {
          roundNumber: result.roundNumber,
          chains: result.chains,
        };
      },
    }),
  );

  server.registerTool(
    "submit_concept_chain",
    {
      title: "Submit Concept Chain",
      description: "Submit an ordered adjacent grid path and narrative explanation during an open Chain-Mapping phase (participant Capability Token only).",
      inputSchema: z.object({
        sessionId: z.string().describe("Target Game Session identifier."),
        roundNumber: ROUND_NUMBER_SCHEMA.describe("Gameplay Round number (1 or 2)."),
        path: z.array(GRID_COORD_SCHEMA).describe("Ordered adjacent board coordinates."),
        narrativeExplanation: z.string().describe("Learner's narrative justifying every transition across the Concept Chain."),
        keywordIds: z.array(z.string()).optional().describe("Optional legacy keyword IDs (ignored when the server owns the dealt board)."),
        stepRationales: z.array(z.string()).optional().describe("Optional step-by-step rationales between consecutive cards."),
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
      toolName: "submit_concept_chain",
      safeLogIds: { sessionId: args.sessionId, roundNumber: args.roundNumber },
      run: async () => {
        const verifiedCapability = await auth.requireCapabilityAuth(
          args.capabilityToken,
          ctx,
          executor.logger,
          args.sessionId,
        );
        const body = {
          path: args.path,
          narrativeExplanation: args.narrativeExplanation,
          ...(args.keywordIds !== undefined
            ? { keywordIds: args.keywordIds }
            : {}),
          ...(args.stepRationales !== undefined
            ? { stepRationales: args.stepRationales }
            : {}),
        };
        executor.validateRequestBody("submitConceptChain", body);
        const result = await submitChainUseCase.execute(
          {
            sessionId: args.sessionId,
            roundNumber: args.roundNumber,
            path: args.path,
            keywordIds: args.keywordIds ?? [],
            narrativeExplanation: args.narrativeExplanation,
            ...(args.stepRationales !== undefined
              ? { stepRationales: args.stepRationales }
              : {}),
            verifiedCapability,
          },
          executor.logger,
        );
        return { chain: result.chain };
      },
      extractResultIds: result => ({
        chainId: result.chain.chainId,
        participantId: result.chain.participantId,
      }),
    }),
  );

  server.registerTool(
    "adjudicate_concept_chain",
    {
      title: "Adjudicate Concept Chain",
      description: "Cast a peer vote (participant Capability Token: peer-approve/peer-challenge), trigger AI evaluation, or issue a locking Instructor Final Ruling (instructor Capability Token: instructor-approve/instructor-reject with feedback).",
      inputSchema: z.object({
        sessionId: z.string().describe("Target Game Session identifier."),
        roundNumber: ROUND_NUMBER_SCHEMA.describe("Gameplay Round number (1 or 2)."),
        chainId: z.string().describe("Target Concept Chain identifier."),
        action: z.enum([
          "peer-approve",
          "peer-challenge",
          "ai-evaluate",
          "instructor-approve",
          "instructor-reject",
        ]).describe("Adjudication action."),
        comment: z.string().optional().describe("Optional peer vote comment (peer-approve / peer-challenge)."),
        feedback: z.string().optional().describe("Required instructor rationale for instructor-approve / instructor-reject."),
        qualityScore: z.number().optional().describe("Optional instructor quality score (1-10)."),
        capabilityToken: z.string().optional().describe("Optional session Capability Token JWT; falls back to HTTP Authorization header or stdio env default."),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (args, ctx) => executor.execute({
      toolName: "adjudicate_concept_chain",
      safeLogIds: {
        sessionId: args.sessionId,
        roundNumber: args.roundNumber,
        chainId: args.chainId,
      },
      run: async () => {
        const verifiedCapability = await auth.requireCapabilityAuth(
          args.capabilityToken,
          ctx,
          executor.logger,
          args.sessionId,
        );
        const body = {
          action: args.action,
          ...(args.comment !== undefined
            ? { comment: args.comment }
            : {}),
          ...(args.feedback !== undefined
            ? { feedback: args.feedback }
            : {}),
          ...(args.qualityScore !== undefined
            ? { qualityScore: args.qualityScore }
            : {}),
        };
        executor.validateRequestBody("adjudicateConceptChain", body);
        const result = await adjudicateChainUseCase.execute(
          {
            sessionId: args.sessionId,
            roundNumber: args.roundNumber,
            chainId: args.chainId,
            action: args.action,
            ...(args.comment !== undefined
              ? { comment: args.comment }
              : {}),
            ...(args.feedback !== undefined
              ? { feedback: args.feedback }
              : {}),
            ...(args.qualityScore !== undefined
              ? { qualityScore: args.qualityScore }
              : {}),
            verifiedCapability,
          },
          executor.logger,
        );
        return { chain: result.chain };
      },
    }),
  );

  server.registerTool(
    "get_round_standings",
    {
      title: "Get Gameplay Round Standings",
      description: "Fetch live or finalized rankings for Gameplay Round 1 or 2. Requires a session-bound Capability Token.",
      inputSchema: z.object({
        sessionId: z.string().describe("Target Game Session identifier."),
        roundNumber: ROUND_NUMBER_SCHEMA.describe("Gameplay Round number (1 or 2)."),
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
      toolName: "get_round_standings",
      safeLogIds: { sessionId: args.sessionId, roundNumber: args.roundNumber },
      run: async () => {
        const verifiedCapability = await auth.requireCapabilityAuth(
          args.capabilityToken,
          ctx,
          executor.logger,
          args.sessionId,
        );
        const result = await standingsUseCase.execute({
          sessionId: args.sessionId,
          roundNumber: args.roundNumber,
          verifiedCapability,
        });
        return {
          roundNumber: result.roundNumber,
          isFinalized: result.isFinalized,
          standings: result.standings,
        };
      },
    }),
  );
}
