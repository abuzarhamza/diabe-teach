import { describe, expect, it } from "vitest";
import { DIABE_TEACH_PACK } from "../../src/domain/curriculum-pack/diabe-teach-pack.js";
import { createConnectedMcpHarness, parseToolJson } from "./mcp-test-harness.js";

describe("mcp server: Game Session lifecycle tools", () => {
  it("lists all 7 Game Session lifecycle tools with accurate annotations", async () => {
    const harness = await createConnectedMcpHarness();
    try {
      const { tools } = await harness.client.listTools();
      const byName = new Map(tools.map(t => [t.name, t]));

      expect(byName.get("create_game_session")?.annotations).toMatchObject({
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      });
      expect(byName.get("join_game_session")?.annotations).toMatchObject({
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      });
      expect(byName.get("get_game_session_state")?.annotations).toMatchObject({
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      });
      expect(byName.get("transition_session_phase")?.annotations).toMatchObject({
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      });
      expect(byName.get("extend_session_phase")?.annotations).toMatchObject({
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      });
      expect(byName.get("end_game_session")?.annotations).toMatchObject({
        readOnlyHint: false,
        destructiveHint: true,
        openWorldHint: false,
      });
      expect(byName.get("leave_game_session")?.annotations).toMatchObject({
        readOnlyHint: false,
        destructiveHint: true,
        openWorldHint: false,
      });
    }
    finally {
      await harness.close();
    }
  });

  it("runs classroom, solo, reproducible seed, extend, leave, end, and role/cross-session refusals", async () => {
    const harness = await createConnectedMcpHarness();
    try {
      const { accountToken } = parseToolJson<{ accountToken: string }>(
        await harness.client.callTool({
          name: "sign_up_instructor",
          arguments: { email: "host@aku.edu", password: "valid-password-123" },
        }),
      );

      // Classroom without AccountToken refused
      const anonClassroom = await harness.client.callTool({
        name: "create_game_session",
        arguments: {
          packId: DIABE_TEACH_PACK.id.value,
          mode: "classroom",
          adjudicationMode: "hybrid",
        },
      });
      expect(anonClassroom.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(anonClassroom).code).toBe("UNAUTHORIZED_TOKEN");

      // Solo succeeds anonymously and refuses join
      const solo = parseToolJson<{
        sessionId: string;
        roomCode: string;
        instructorToken: string;
        participantId: string | null;
        participantToken: string | null;
      }>(
        await harness.client.callTool({
          name: "create_game_session",
          arguments: {
            packId: DIABE_TEACH_PACK.id.value,
            mode: "solo",
            adjudicationMode: "peer-instructor",
            creatorDisplayName: "Solo Learner",
          },
        }),
      );
      expect(solo.participantId).toBeTruthy();
      expect(solo.participantToken).toBeTruthy();

      const soloJoin = await harness.client.callTool({
        name: "join_game_session",
        arguments: { roomCode: solo.roomCode, displayName: "Intruder" },
      });
      expect(soloJoin.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(soloJoin).code).toBe("SOLO_SESSION_NOT_JOINABLE");

      // Classroom succeeds with AccountToken
      const classroom = parseToolJson<{
        sessionId: string;
        roomCode: string;
        instructorToken: string;
        state: { packVersion: string | null; currentPhase: string };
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
      expect(classroom.state.packVersion).toBe(DIABE_TEACH_PACK.version);
      expect(classroom.state.currentPhase).toBe("pretest");

      // Learner joins anonymously
      const joined = parseToolJson<{
        sessionId: string;
        participantId: string;
        participantToken: string;
        state: { participantCount: number };
      }>(
        await harness.client.callTool({
          name: "join_game_session",
          arguments: { roomCode: classroom.roomCode, displayName: "Asha" },
        }),
      );
      expect(joined.sessionId).toBe(classroom.sessionId);
      expect(joined.state.participantCount).toBe(1);

      // AccountToken is refused on CapabilityToken session tools
      const acctOnSession = await harness.client.callTool({
        name: "get_game_session_state",
        arguments: { sessionId: classroom.sessionId, capabilityToken: accountToken },
      });
      expect(acctOnSession.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(acctOnSession).code).toBe("UNAUTHORIZED_TOKEN");

      // Foreign session CapabilityToken refused on all 5 session-scoped tools
      const crossState = await harness.client.callTool({
        name: "get_game_session_state",
        arguments: { sessionId: classroom.sessionId, capabilityToken: solo.instructorToken },
      });
      expect(crossState.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(crossState).code).toBe("FORBIDDEN_ROLE");

      const crossTransition = await harness.client.callTool({
        name: "transition_session_phase",
        arguments: {
          sessionId: classroom.sessionId,
          action: "advance",
          capabilityToken: solo.instructorToken,
        },
      });
      expect(crossTransition.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(crossTransition).code).toBe("FORBIDDEN_ROLE");

      const crossExtend = await harness.client.callTool({
        name: "extend_session_phase",
        arguments: {
          sessionId: classroom.sessionId,
          seconds: 60,
          capabilityToken: solo.instructorToken,
        },
      });
      expect(crossExtend.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(crossExtend).code).toBe("FORBIDDEN_ROLE");

      const crossEnd = await harness.client.callTool({
        name: "end_game_session",
        arguments: {
          sessionId: classroom.sessionId,
          capabilityToken: solo.instructorToken,
        },
      });
      expect(crossEnd.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(crossEnd).code).toBe("FORBIDDEN_ROLE");

      const crossLeave = await harness.client.callTool({
        name: "leave_game_session",
        arguments: {
          sessionId: classroom.sessionId,
          capabilityToken: solo.participantToken!,
        },
      });
      expect(crossLeave.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(crossLeave).code).toBe("FORBIDDEN_ROLE");

      // Participant cannot transition, extend, or end; instructor cannot leave
      const participantTransition = await harness.client.callTool({
        name: "transition_session_phase",
        arguments: {
          sessionId: classroom.sessionId,
          action: "advance",
          capabilityToken: joined.participantToken,
        },
      });
      expect(participantTransition.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(participantTransition).code).toBe("FORBIDDEN_ROLE");

      const participantExtend = await harness.client.callTool({
        name: "extend_session_phase",
        arguments: {
          sessionId: classroom.sessionId,
          seconds: 60,
          capabilityToken: joined.participantToken,
        },
      });
      expect(participantExtend.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(participantExtend).code).toBe("FORBIDDEN_ROLE");

      const participantEnd = await harness.client.callTool({
        name: "end_game_session",
        arguments: {
          sessionId: classroom.sessionId,
          capabilityToken: joined.participantToken,
        },
      });
      expect(participantEnd.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(participantEnd).code).toBe("FORBIDDEN_ROLE");

      const instructorLeave = await harness.client.callTool({
        name: "leave_game_session",
        arguments: {
          sessionId: classroom.sessionId,
          capabilityToken: classroom.instructorToken,
        },
      });
      expect(instructorLeave.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(instructorLeave).code).toBe("FORBIDDEN_ROLE");

      // extend_session_phase bounds return structured INVALID_REQUEST_BODY
      for (const badSeconds of [0, 601]) {
        const outOfBounds = await harness.client.callTool({
          name: "extend_session_phase",
          arguments: {
            sessionId: classroom.sessionId,
            seconds: badSeconds,
            capabilityToken: classroom.instructorToken,
          },
        });
        expect(outOfBounds.isError).toBe(true);
        expect(parseToolJson<{ code: string }>(outOfBounds).code).toBe("INVALID_REQUEST_BODY");
      }

      // Untimed phase refuses extend_session_phase with PHASE_HAS_NO_TIMER
      const untimed = parseToolJson<{ sessionId: string; instructorToken: string }>(
        await harness.client.callTool({
          name: "create_game_session",
          arguments: {
            packId: DIABE_TEACH_PACK.id.value,
            mode: "solo",
            adjudicationMode: "peer-instructor",
            timerConfig: { pretestSec: null },
          },
        }),
      );
      const untimedExtend = await harness.client.callTool({
        name: "extend_session_phase",
        arguments: {
          sessionId: untimed.sessionId,
          seconds: 60,
          capabilityToken: untimed.instructorToken,
        },
      });
      expect(untimedExtend.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(untimedExtend).code).toBe("PHASE_HAS_NO_TIMER");

      // Extend timed pretest phase by 120 seconds
      const extended = parseToolJson<{ state: { phaseEndsAt: string | null } }>(
        await harness.client.callTool({
          name: "extend_session_phase",
          arguments: {
            sessionId: classroom.sessionId,
            seconds: 120,
            capabilityToken: classroom.instructorToken,
          },
        }),
      );
      expect(extended.state.phaseEndsAt).toBeTruthy();

      // Advance to trial-orientation, then jump into round-1:chain-mapping with reproducible seed
      await harness.client.callTool({
        name: "transition_session_phase",
        arguments: {
          sessionId: classroom.sessionId,
          action: "advance",
          capabilityToken: classroom.instructorToken,
        },
      });
      const r1A = parseToolJson<{ state: { currentPhase: string; activeBoard: { cells: unknown } } }>(
        await harness.client.callTool({
          name: "transition_session_phase",
          arguments: {
            sessionId: classroom.sessionId,
            action: "jump",
            targetPhase: "round-1:chain-mapping",
            seed: "rct-seed-42",
            capabilityToken: classroom.instructorToken,
          },
        }),
      );
      expect(r1A.state.currentPhase).toBe("round-1:chain-mapping");
      expect(r1A.state.activeBoard).toBeTruthy();

      // Same seed on a second session deals the exact same board
      const studyB = parseToolJson<{ sessionId: string; instructorToken: string }>(
        await harness.client.callTool({
          name: "create_game_session",
          arguments: {
            packId: DIABE_TEACH_PACK.id.value,
            mode: "study-rct",
            adjudicationMode: "hybrid",
            accountToken,
          },
        }),
      );
      await harness.client.callTool({
        name: "transition_session_phase",
        arguments: {
          sessionId: studyB.sessionId,
          action: "advance",
          capabilityToken: studyB.instructorToken,
        },
      });
      const r1B = parseToolJson<{ state: { activeBoard: { cells: unknown } } }>(
        await harness.client.callTool({
          name: "transition_session_phase",
          arguments: {
            sessionId: studyB.sessionId,
            action: "advance",
            seed: "rct-seed-42",
            capabilityToken: studyB.instructorToken,
          },
        }),
      );
      expect(r1B.state.activeBoard.cells).toEqual(r1A.state.activeBoard.cells);

      // Participant leaves and instructor ends session early
      const left = parseToolJson<{ state: { participantCount: number } }>(
        await harness.client.callTool({
          name: "leave_game_session",
          arguments: {
            sessionId: classroom.sessionId,
            capabilityToken: joined.participantToken,
          },
        }),
      );
      expect(left.state.participantCount).toBe(0);

      const ended = parseToolJson<{ state: { currentPhase: string } }>(
        await harness.client.callTool({
          name: "end_game_session",
          arguments: {
            sessionId: classroom.sessionId,
            capabilityToken: classroom.instructorToken,
          },
        }),
      );
      expect(ended.state.currentPhase).toBe("completed");
    }
    finally {
      await harness.close();
    }
  });
});
