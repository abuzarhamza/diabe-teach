import { describe, expect, it } from "vitest";
import { DIABE_TEACH_PACK } from "../../src/domain/curriculum-pack/diabe-teach-pack.js";
import { createConnectedMcpHarness, parseToolJson } from "./mcp-test-harness.js";

describe("mcp server: Concept Chain, Narrative Adjudicator and standings tools", () => {
  it("lists all 4 Gameplay Round tools with accurate annotations", async () => {
    const harness = await createConnectedMcpHarness();
    try {
      const { tools } = await harness.client.listTools();
      const byName = new Map(tools.map(t => [t.name, t]));

      expect(byName.get("list_round_chains")?.annotations).toMatchObject({
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      });
      expect(byName.get("submit_concept_chain")?.annotations).toMatchObject({
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      });
      expect(byName.get("adjudicate_concept_chain")?.annotations).toMatchObject({
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      });
      expect(byName.get("get_round_standings")?.annotations).toMatchObject({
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

  it("runs multi-role chain submission, visibility, peer votes, self-vote refusal, locking rulings, standings, and log redaction", async () => {
    const harness = await createConnectedMcpHarness();
    const secretNarrative = "Insulin resistance leads to hyperglycemia and microvascular stress across kidneys.";
    try {
      const { accountToken } = parseToolJson<{ accountToken: string }>(
        await harness.client.callTool({
          name: "sign_up_instructor",
          arguments: { email: "chains@aku.edu", password: "valid-password-123" },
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
      const learnerA = parseToolJson<{ participantId: string; participantToken: string }>(
        await harness.client.callTool({
          name: "join_game_session",
          arguments: { roomCode: session.roomCode, displayName: "AshaLearner" },
        }),
      );
      const learnerB = parseToolJson<{ participantId: string; participantToken: string }>(
        await harness.client.callTool({
          name: "join_game_session",
          arguments: { roomCode: session.roomCode, displayName: "BilalLearner" },
        }),
      );

      // Advance pretest -> trial-orientation -> round-1:chain-mapping
      await harness.client.callTool({
        name: "transition_session_phase",
        arguments: {
          sessionId: session.sessionId,
          action: "advance",
          capabilityToken: session.instructorToken,
        },
      });
      await harness.client.callTool({
        name: "transition_session_phase",
        arguments: {
          sessionId: session.sessionId,
          action: "advance",
          capabilityToken: session.instructorToken,
        },
      });

      // Empty path returns structured INVALID_REQUEST_BODY; non-adjacent path returns CHAIN_TOPOLOGY_INVALID
      const emptyPath = await harness.client.callTool({
        name: "submit_concept_chain",
        arguments: {
          sessionId: session.sessionId,
          roundNumber: 1,
          path: [],
          narrativeExplanation: "Empty path should hit OpenAPI schema validation.",
          capabilityToken: learnerA.participantToken,
        },
      });
      expect(emptyPath.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(emptyPath).code).toBe("INVALID_REQUEST_BODY");

      const nonAdjacentPath = await harness.client.callTool({
        name: "submit_concept_chain",
        arguments: {
          sessionId: session.sessionId,
          roundNumber: 1,
          path: [
            { row: 0, col: 0 },
            { row: 2, col: 2 },
            { row: 2, col: 3 },
          ],
          narrativeExplanation: "Non-adjacent jump across grid cells.",
          capabilityToken: learnerA.participantToken,
        },
      });
      expect(nonAdjacentPath.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(nonAdjacentPath).code).toBe("CHAIN_TOPOLOGY_INVALID");

      // Foreign session tokens refused on all 4 chain tools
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
      const crossSubmit = await harness.client.callTool({
        name: "submit_concept_chain",
        arguments: {
          sessionId: session.sessionId,
          roundNumber: 1,
          path: [
            { row: 0, col: 0 },
            { row: 0, col: 1 },
            { row: 0, col: 2 },
            { row: 0, col: 3 },
          ],
          narrativeExplanation: "Cross-session submit attempt.",
          capabilityToken: foreignSession.participantToken,
        },
      });
      expect(crossSubmit.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(crossSubmit).code).toBe("FORBIDDEN_ROLE");

      const crossList = await harness.client.callTool({
        name: "list_round_chains",
        arguments: {
          sessionId: session.sessionId,
          roundNumber: 1,
          capabilityToken: foreignSession.instructorToken,
        },
      });
      expect(crossList.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(crossList).code).toBe("FORBIDDEN_ROLE");

      // Learner A submits a valid 4-cell chain on the dealt board
      const submitted = parseToolJson<{
        chain: { chainId: string; keywordIds: string[]; chainLength: number };
      }>(
        await harness.client.callTool({
          name: "submit_concept_chain",
          arguments: {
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
          },
        }),
      );
      expect(submitted.chain.chainLength).toBe(4);
      expect(submitted.chain.keywordIds).toHaveLength(4);

      // During chain-mapping, Learner B cannot see Learner A's chain, while Instructor sees it
      const learnerBList = parseToolJson<{ chains: unknown[] }>(
        await harness.client.callTool({
          name: "list_round_chains",
          arguments: {
            sessionId: session.sessionId,
            roundNumber: 1,
            capabilityToken: learnerB.participantToken,
          },
        }),
      );
      expect(learnerBList.chains).toHaveLength(0);

      const instructorList = parseToolJson<{ chains: Array<{ chainId: string }> }>(
        await harness.client.callTool({
          name: "list_round_chains",
          arguments: {
            sessionId: session.sessionId,
            roundNumber: 1,
            capabilityToken: session.instructorToken,
          },
        }),
      );
      expect(instructorList.chains).toHaveLength(1);

      // Advance to round-1:peer-adjudication
      await harness.client.callTool({
        name: "transition_session_phase",
        arguments: {
          sessionId: session.sessionId,
          action: "advance",
          capabilityToken: session.instructorToken,
        },
      });

      // Learner A cannot vote on own chain
      const selfVote = await harness.client.callTool({
        name: "adjudicate_concept_chain",
        arguments: {
          sessionId: session.sessionId,
          roundNumber: 1,
          chainId: submitted.chain.chainId,
          action: "peer-approve",
          capabilityToken: learnerA.participantToken,
        },
      });
      expect(selfVote.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(selfVote).code).toBe("CANNOT_VOTE_ON_OWN_CHAIN");

      // Learner B peer-approves Learner A's chain
      const peerApprove = parseToolJson<{ chain: { peerVotes: unknown[] } }>(
        await harness.client.callTool({
          name: "adjudicate_concept_chain",
          arguments: {
            sessionId: session.sessionId,
            roundNumber: 1,
            chainId: submitted.chain.chainId,
            action: "peer-approve",
            comment: "Clear physiological link.",
            capabilityToken: learnerB.participantToken,
          },
        }),
      );
      expect(peerApprove.chain.peerVotes).toHaveLength(1);

      // Instructor triggers AI evaluation, then issues locking Instructor Final Ruling
      const aiEval = await harness.client.callTool({
        name: "adjudicate_concept_chain",
        arguments: {
          sessionId: session.sessionId,
          roundNumber: 1,
          chainId: submitted.chain.chainId,
          action: "ai-evaluate",
          capabilityToken: session.instructorToken,
        },
      });
      expect(aiEval.isError).not.toBe(true);

      // Out-of-range qualityScore returns structured INVALID_REQUEST_BODY
      const badScore = await harness.client.callTool({
        name: "adjudicate_concept_chain",
        arguments: {
          sessionId: session.sessionId,
          roundNumber: 1,
          chainId: submitted.chain.chainId,
          action: "instructor-approve",
          feedback: "Out of range score test.",
          qualityScore: 11,
          capabilityToken: session.instructorToken,
        },
      });
      expect(badScore.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(badScore).code).toBe("INVALID_REQUEST_BODY");

      // Cross-session token refused on adjudicate_concept_chain and get_round_standings
      const crossAdjudicate = await harness.client.callTool({
        name: "adjudicate_concept_chain",
        arguments: {
          sessionId: session.sessionId,
          roundNumber: 1,
          chainId: submitted.chain.chainId,
          action: "peer-approve",
          capabilityToken: foreignSession.participantToken,
        },
      });
      expect(crossAdjudicate.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(crossAdjudicate).code).toBe("FORBIDDEN_ROLE");

      const crossStandings = await harness.client.callTool({
        name: "get_round_standings",
        arguments: {
          sessionId: session.sessionId,
          roundNumber: 1,
          capabilityToken: foreignSession.instructorToken,
        },
      });
      expect(crossStandings.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(crossStandings).code).toBe("FORBIDDEN_ROLE");

      const ruling = parseToolJson<{ chain: { verdict: { isApproved: boolean; isLocked: boolean } } }>(
        await harness.client.callTool({
          name: "adjudicate_concept_chain",
          arguments: {
            sessionId: session.sessionId,
            roundNumber: 1,
            chainId: submitted.chain.chainId,
            action: "instructor-approve",
            feedback: "Sound clinical continuity across all four cards.",
            qualityScore: 9,
            capabilityToken: session.instructorToken,
          },
        }),
      );
      expect(ruling.chain.verdict.isApproved).toBe(true);
      expect(ruling.chain.verdict.isLocked).toBe(true);

      // Locked chain refuses subsequent votes or rulings
      const lockedRetry = await harness.client.callTool({
        name: "adjudicate_concept_chain",
        arguments: {
          sessionId: session.sessionId,
          roundNumber: 1,
          chainId: submitted.chain.chainId,
          action: "peer-challenge",
          capabilityToken: learnerB.participantToken,
        },
      });
      expect(lockedRetry.isError).toBe(true);
      expect(parseToolJson<{ code: string }>(lockedRetry).code).toBe("ADJUDICATION_LOCKED_BY_INSTRUCTOR");

      // Round standings reflect Learner A's approved 4-card chain
      const standings = parseToolJson<{
        roundNumber: number;
        standings: Array<{ participantId: string; longestValidChainLength: number }>;
      }>(
        await harness.client.callTool({
          name: "get_round_standings",
          arguments: {
            sessionId: session.sessionId,
            roundNumber: 1,
            capabilityToken: learnerA.participantToken,
          },
        }),
      );
      expect(standings.roundNumber).toBe(1);
      expect(standings.standings[0]).toMatchObject({
        participantId: learnerA.participantId,
        longestValidChainLength: 4,
      });

      // Logs must never leak learner display names or chain narratives
      const rawLogs = harness.logSink.raw;
      expect(rawLogs).not.toContain("AshaLearner");
      expect(rawLogs).not.toContain("BilalLearner");
      expect(rawLogs).not.toContain(secretNarrative);
    }
    finally {
      await harness.close();
    }
  });
});
