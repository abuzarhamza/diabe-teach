import type { McpServer } from "@modelcontextprotocol/server";
import type { PhaseIdentifier } from "../../../../domain/game-session/game-session.types.js";
import type { McpAuthResolver } from "../mcp-auth.js";
import type { McpServerDependencies } from "../mcp-server.types.js";
import type { McpToolExecutor } from "../mcp-tool-executor.js";
import { z } from "zod";
import { CreateGameSessionUseCase } from "../../../../application/use-cases/create-game-session.use-case.js";
import { EndGameSessionUseCase } from "../../../../application/use-cases/end-game-session.use-case.js";
import { ExtendSessionPhaseUseCase } from "../../../../application/use-cases/extend-session-phase.use-case.js";
import { GetGameSessionStateUseCase } from "../../../../application/use-cases/get-game-session-state.use-case.js";
import { JoinGameSessionUseCase } from "../../../../application/use-cases/join-game-session.use-case.js";
import { LeaveGameSessionUseCase } from "../../../../application/use-cases/leave-game-session.use-case.js";
import { TransitionSessionPhaseUseCase } from "../../../../application/use-cases/transition-session-phase.use-case.js";
import { PHASE_ORDER } from "../../../../domain/game-session/game-session.types.js";

const PHASE_ENUM = z.enum(PHASE_ORDER as readonly [PhaseIdentifier, ...PhaseIdentifier[]]);

const TIMER_VALUE = z.number().int().min(1).nullable().optional();

const TIMER_CONFIG_SCHEMA = z.object({
  pretestSec: TIMER_VALUE,
  trialOrientationSec: TIMER_VALUE,
  roundMappingSec: TIMER_VALUE,
  roundAdjudicationSec: TIMER_VALUE,
  posttestSec: TIMER_VALUE,
  feedbackSurveySec: TIMER_VALUE,
});

export function registerSessionTools(
  server: McpServer,
  deps: McpServerDependencies,
  auth: McpAuthResolver,
  executor: McpToolExecutor,
): void {
  const createUseCase = new CreateGameSessionUseCase({
    packRepo: deps.packRepo,
    sessionRepo: deps.sessionRepo,
    tokenSigner: deps.tokenSigner,
    clock: deps.clock,
  });
  const joinUseCase = new JoinGameSessionUseCase({
    sessionRepo: deps.sessionRepo,
    tokenSigner: deps.tokenSigner,
    writeConflictBackoff: deps.writeConflictBackoff,
  });
  const getStateUseCase = new GetGameSessionStateUseCase({
    sessionRepo: deps.sessionRepo,
  });
  const transitionUseCase = new TransitionSessionPhaseUseCase({
    sessionRepo: deps.sessionRepo,
    packRepo: deps.packRepo,
    clock: deps.clock,
    seededRandom: deps.seededRandom,
    seedGenerator: deps.seedGenerator,
    writeConflictBackoff: deps.writeConflictBackoff,
  });
  const extendUseCase = new ExtendSessionPhaseUseCase({
    sessionRepo: deps.sessionRepo,
    clock: deps.clock,
    writeConflictBackoff: deps.writeConflictBackoff,
  });
  const endUseCase = new EndGameSessionUseCase({
    sessionRepo: deps.sessionRepo,
    clock: deps.clock,
    writeConflictBackoff: deps.writeConflictBackoff,
  });
  const leaveUseCase = new LeaveGameSessionUseCase({
    sessionRepo: deps.sessionRepo,
    clock: deps.clock,
    writeConflictBackoff: deps.writeConflictBackoff,
  });

  server.registerTool(
    "create_game_session",
    {
      title: "Create Game Session",
      description: "Start a new Game Session pinned to the Curriculum Pack's latest Pack Version. Classroom and study-rct modes require an Account Token; solo mode is anonymous.",
      inputSchema: z.object({
        packId: z.string().describe("Curriculum Pack slug identifier."),
        mode: z.enum(["solo", "classroom", "study-rct"]).describe("Session mode."),
        adjudicationMode: z.enum(["ai", "peer-instructor", "hybrid"]).describe("Narrative Adjudicator mode."),
        timerConfig: TIMER_CONFIG_SCHEMA.optional().describe("Optional per-phase durations in seconds (null disables a timer)."),
        seed: z.string().optional().describe("Optional board seed for Round 1 reproducibility."),
        creatorDisplayName: z.string().optional().describe("Optional display name for solo learner or instructor."),
        includeSurvey: z.boolean().optional().describe("Whether to include the feedback survey phase (default true)."),
        accountToken: z.string().optional().describe("Optional Account Token JWT (required for classroom/study-rct; falls back to HTTP Authorization header or stdio env default)."),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (args, ctx) => executor.execute({
      toolName: "create_game_session",
      safeLogIds: { packId: args.packId },
      run: async () => {
        const account = await auth.optionalAccountAuth(args.accountToken, ctx, executor.logger);
        const body = {
          packId: args.packId,
          mode: args.mode,
          adjudicationMode: args.adjudicationMode,
          ...(args.timerConfig !== undefined
            ? { timerConfig: args.timerConfig }
            : {}),
          ...(args.seed !== undefined
            ? { seed: args.seed }
            : {}),
          ...(args.creatorDisplayName !== undefined
            ? { creatorDisplayName: args.creatorDisplayName }
            : {}),
          ...(args.includeSurvey !== undefined
            ? { includeSurvey: args.includeSurvey }
            : {}),
        };
        executor.validateRequestBody("createGameSession", body);
        const result = await createUseCase.execute(
          {
            ...body,
            ownerAccountId: account?.accountId ?? null,
          },
          executor.logger,
        );
        return {
          sessionId: result.sessionId,
          roomCode: result.roomCode,
          instructorToken: result.instructorToken,
          participantId: result.participantId,
          participantToken: result.participantToken,
          state: result.state,
        };
      },
      extractResultIds: result => ({ sessionId: result.sessionId }),
    }),
  );

  server.registerTool(
    "join_game_session",
    {
      title: "Join Game Session",
      description: "Join an active Classroom Game or Study RCT session by room code and receive a participant Capability Token. Refuses Solo Practice sessions.",
      inputSchema: z.object({
        roomCode: z.string().describe("6-character room code."),
        displayName: z.string().optional().describe("Optional learner display name."),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async args => executor.execute({
      toolName: "join_game_session",
      run: async () => {
        const body = {
          roomCode: args.roomCode,
          ...(args.displayName !== undefined
            ? { displayName: args.displayName }
            : {}),
        };
        executor.validateRequestBody("joinGameSession", body);
        const result = await joinUseCase.execute(body, executor.logger);
        return {
          sessionId: result.sessionId,
          participantId: result.participantId,
          participantToken: result.participantToken,
          state: result.state,
        };
      },
      extractResultIds: result => ({
        sessionId: result.sessionId,
        participantId: result.participantId,
      }),
    }),
  );

  server.registerTool(
    "get_game_session_state",
    {
      title: "Get Game Session State",
      description: "Fetch the current phase, timer deadline, participant roster, and active board grid for a Game Session. Requires a session-bound Capability Token.",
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
      toolName: "get_game_session_state",
      safeLogIds: { sessionId: args.sessionId },
      run: async () => {
        const verifiedCapability = await auth.requireCapabilityAuth(
          args.capabilityToken,
          ctx,
          executor.logger,
          args.sessionId,
        );
        const result = await getStateUseCase.execute({
          sessionId: args.sessionId,
          verifiedCapability,
        });
        return { state: result.state };
      },
    }),
  );

  server.registerTool(
    "transition_session_phase",
    {
      title: "Transition Session Phase",
      description: "Advance or jump a Game Session to the next phase (instructor Capability Token only). Optional seed makes dealt Gameplay Round boards reproducible.",
      inputSchema: z.object({
        sessionId: z.string().describe("Target Game Session identifier."),
        action: z.enum(["advance", "jump"]).describe("Transition action."),
        targetPhase: PHASE_ENUM.optional().describe("Required when action is 'jump'."),
        seed: z.string().optional().describe("Optional board seed when entering a Gameplay Round."),
        capabilityToken: z.string().optional().describe("Optional instructor Capability Token JWT; falls back to HTTP Authorization header or stdio env default."),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (args, ctx) => executor.execute({
      toolName: "transition_session_phase",
      safeLogIds: { sessionId: args.sessionId },
      run: async () => {
        const verifiedCapability = await auth.requireCapabilityAuth(
          args.capabilityToken,
          ctx,
          executor.logger,
          args.sessionId,
        );
        const body = {
          action: args.action,
          ...(args.targetPhase !== undefined
            ? { targetPhase: args.targetPhase }
            : {}),
          ...(args.seed !== undefined
            ? { seed: args.seed }
            : {}),
        };
        executor.validateRequestBody("transitionSessionPhase", body);
        const result = await transitionUseCase.execute(
          {
            sessionId: args.sessionId,
            action: args.action,
            ...(args.targetPhase !== undefined
              ? { targetPhase: args.targetPhase }
              : {}),
            ...(args.seed !== undefined
              ? { seed: args.seed }
              : {}),
            verifiedCapability,
          },
          executor.logger,
        );
        return { state: result.state };
      },
    }),
  );

  server.registerTool(
    "extend_session_phase",
    {
      title: "Extend Session Phase",
      description: "Add 1 to 600 seconds to the active timed phase of a Game Session (instructor Capability Token only).",
      inputSchema: z.object({
        sessionId: z.string().describe("Target Game Session identifier."),
        seconds: z.number().describe("Whole seconds to add (1 to 600)."),
        capabilityToken: z.string().optional().describe("Optional instructor Capability Token JWT; falls back to HTTP Authorization header or stdio env default."),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (args, ctx) => executor.execute({
      toolName: "extend_session_phase",
      safeLogIds: { sessionId: args.sessionId },
      run: async () => {
        const verifiedCapability = await auth.requireCapabilityAuth(
          args.capabilityToken,
          ctx,
          executor.logger,
          args.sessionId,
        );
        executor.validateRequestBody("extendSessionPhase", { seconds: args.seconds });
        const result = await extendUseCase.execute(
          {
            sessionId: args.sessionId,
            seconds: args.seconds,
            verifiedCapability,
          },
          executor.logger,
        );
        return { state: result.state };
      },
    }),
  );

  server.registerTool(
    "end_game_session",
    {
      title: "End Game Session",
      description: "Irreversibly end a Game Session early from any phase and move it to completed (instructor Capability Token only).",
      inputSchema: z.object({
        sessionId: z.string().describe("Target Game Session identifier."),
        capabilityToken: z.string().optional().describe("Optional instructor Capability Token JWT; falls back to HTTP Authorization header or stdio env default."),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (args, ctx) => executor.execute({
      toolName: "end_game_session",
      safeLogIds: { sessionId: args.sessionId },
      run: async () => {
        const verifiedCapability = await auth.requireCapabilityAuth(
          args.capabilityToken,
          ctx,
          executor.logger,
          args.sessionId,
        );
        const result = await endUseCase.execute(
          {
            sessionId: args.sessionId,
            verifiedCapability,
          },
          executor.logger,
        );
        return { state: result.state };
      },
    }),
  );

  server.registerTool(
    "leave_game_session",
    {
      title: "Leave Game Session",
      description: "Mark the calling participant as having left the Game Session while keeping their Concept Chains and votes intact (participant Capability Token only).",
      inputSchema: z.object({
        sessionId: z.string().describe("Target Game Session identifier."),
        capabilityToken: z.string().optional().describe("Optional participant Capability Token JWT; falls back to HTTP Authorization header or stdio env default."),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (args, ctx) => executor.execute({
      toolName: "leave_game_session",
      safeLogIds: { sessionId: args.sessionId },
      run: async () => {
        const verifiedCapability = await auth.requireCapabilityAuth(
          args.capabilityToken,
          ctx,
          executor.logger,
          args.sessionId,
        );
        const result = await leaveUseCase.execute(
          {
            sessionId: args.sessionId,
            verifiedCapability,
          },
          executor.logger,
        );
        return { state: result.state };
      },
    }),
  );
}
