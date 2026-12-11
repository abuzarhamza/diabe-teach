import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { GameSessionSnapshot } from "../../src/domain/game-session/game-session.types.js";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PostgresGameSessionRepository } from "../../src/adapters/outbound/postgres/postgres-game-session-repository.js";
import { GameSession } from "../../src/domain/game-session/game-session.js";
import { RoomCode } from "../../src/domain/game-session/room-code.js";
import { SessionId } from "../../src/domain/game-session/session-id.js";
import {
  clearPostgresTestDatabase,
  getPostgresTestDatabase,
  stopPostgresTestServer,
} from "../integration/support/postgres-test-server.js";
import { fullyPopulatedSnapshot } from "../support/game-session-fixtures.js";

/** Every table holding a Game Session's rows, with the column naming its session. */
const SESSION_TABLES = [
  ["game_sessions", "id"],
  ["session_participants", "session_id"],
  ["round_boards", "session_id"],
  ["round_board_cells", "session_id"],
  ["concept_chains", "session_id"],
  ["concept_chain_path", "session_id"],
  ["chain_peer_votes", "session_id"],
  ["chain_verdicts", "session_id"],
  ["assessment_attempts", "session_id"],
  ["assessment_answers", "session_id"],
  ["survey_responses", "session_id"],
  ["survey_ratings", "session_id"],
] as const;

/**
 * Every stored row of a session as `table: row contents @ row version`.
 * Postgres gives each written row version a new `xmin` (the writing
 * transaction), so a row a save rewrote, even unchanged, shows up as new.
 */
async function storedRowVersions(db: NodePgDatabase, sessionId: string): Promise<Set<string>> {
  const versions = new Set<string>();
  for (const [table, idColumn] of SESSION_TABLES) {
    const result = await db.execute<{ row: string; xmin: string }>(
      sql`select t::text as row, t.xmin::text as xmin from ${sql.identifier(table)} t where ${sql.identifier(idColumn)} = ${sessionId}`,
    );
    for (const { row, xmin } of result.rows) {
      versions.add(`${table}: ${row} @ ${xmin}`);
    }
  }
  return versions;
}

/** The tables of the row versions in `after` that `before` did not hold: what a save wrote. */
function tablesWritten(before: Set<string>, after: Set<string>): string[] {
  return [...after].filter(version => !before.has(version)).map(version => version.split(":")[0]!).sort();
}

/** The fully populated session plus Bob, still present, and Bob's pending Round 2 chain with no votes and no verdict. */
function liveClassSnapshot(sessionId: string, roomCode: string): GameSessionSnapshot {
  const base = fullyPopulatedSnapshot(sessionId, roomCode);
  return {
    ...base,
    participants: [
      ...base.participants,
      {
        participantId: "p-bob",
        displayName: "Bob",
        joinedAt: new Date("2026-03-01T09:02:00.000Z"),
        leftAt: null,
      },
    ],
    chains: [
      ...base.chains,
      {
        chainId: "chain-2",
        participantId: "p-bob",
        roundNumber: 2,
        path: [
          { row: 0, col: 0 },
          { row: 0, col: 1 },
          { row: 0, col: 2 },
        ],
        keywordIds: ["card-0", "card-1", "card-2"],
        narrativeExplanation: "Glucose feeds insulin release.",
        stepRationales: [],
        status: "pending-review",
        peerVotes: [],
        verdict: null,
        submittedAt: new Date("2026-03-01T10:05:00.000Z"),
      },
    ],
  };
}

/**
 * Postgres-only behaviour of the Game Session repository. The in-memory
 * repository replaces a session stored under the same id or Room Code, and
 * MongoDB surfaces its own duplicate-key error, so these cases are not part
 * of the shared contract suite.
 */
describe("postgresGameSessionRepository", () => {
  let db: NodePgDatabase;
  let repo: PostgresGameSessionRepository;

  beforeAll(async () => {
    db = await getPostgresTestDatabase();
    repo = new PostgresGameSessionRepository(db);
  }, 60_000);

  beforeEach(async () => {
    await clearPostgresTestDatabase();
  });

  afterAll(async () => {
    await stopPostgresTestServer();
  });

  function sessionWith(sessionId: string, roomCode: string, learner: string): GameSession {
    const session = GameSession.create({
      sessionId,
      roomCode,
      packId: "diabe-teach",
      mode: "classroom",
      adjudicationMode: "peer-instructor",
    });
    session.addParticipant(learner);
    return session;
  }

  it("refuses a second session with a stored Room Code and keeps the first, writing none of the second's rows", async () => {
    await repo.create(sessionWith("session-first", "DUPE01", "Alice"));

    await expect(repo.create(sessionWith("session-second", "DUPE01", "Bob"))).rejects.toThrow();

    expect(await repo.findById(SessionId.from("session-second"))).toBeNull();
    const stored = await repo.findByRoomCode(RoomCode.from("DUPE01"));
    expect(stored?.sessionId.value).toBe("session-first");
    expect(stored?.participants.map(p => p.displayName)).toEqual(["Alice"]);
  });

  it("refuses a second session with a stored id and keeps the first", async () => {
    await repo.create(sessionWith("session-same", "DUPE02", "Alice"));

    await expect(repo.create(sessionWith("session-same", "DUPE03", "Bob"))).rejects.toThrow();

    expect(await repo.findByRoomCode(RoomCode.from("DUPE03"))).toBeNull();
    const stored = await repo.findById(SessionId.from("session-same"));
    expect(stored?.roomCode.value).toBe("DUPE02");
    expect(stored?.participants.map(p => p.displayName)).toEqual(["Alice"]);
  });

  describe("saving only what changed", () => {
    async function storedLiveClass(sessionId: string): Promise<GameSession> {
      await repo.create(GameSession.fromSnapshot(liveClassSnapshot(sessionId, sessionId.slice(-6).toUpperCase())));
      return (await repo.findById(SessionId.from(sessionId)))!;
    }

    it("writes only the new peer vote and the header's version after one peer vote", async () => {
      const loaded = await storedLiveClass("session-one-vote");
      const before = await storedRowVersions(db, "session-one-vote");

      loaded.getChain("chain-2")!.addPeerVote({ voterParticipantId: "p-alice", decision: "approve" });
      await repo.update(loaded);

      expect(tablesWritten(before, await storedRowVersions(db, "session-one-vote"))).toEqual([
        "chain_peer_votes",
        "game_sessions",
      ]);
      const stored = await repo.findById(SessionId.from("session-one-vote"));
      expect(stored?.version).toBe(1);
      expect(stored?.getChain("chain-2")?.peerVotes.map(vote => vote.voterParticipantId)).toEqual(["p-alice"]);
    });

    it("rewrites only that vote when a learner changes their vote", async () => {
      const first = await storedLiveClass("session-revote");
      first.getChain("chain-2")!.addPeerVote({ voterParticipantId: "p-alice", decision: "approve" });
      await repo.update(first);
      const loaded = (await repo.findById(SessionId.from("session-revote")))!;
      const before = await storedRowVersions(db, "session-revote");

      loaded.getChain("chain-2")!.addPeerVote({ voterParticipantId: "p-alice", decision: "challenge", comment: "Second thoughts" });
      await repo.update(loaded);

      expect(tablesWritten(before, await storedRowVersions(db, "session-revote"))).toEqual([
        "chain_peer_votes",
        "game_sessions",
      ]);
      const votes = (await repo.findById(SessionId.from("session-revote")))?.getChain("chain-2")?.peerVotes;
      expect(votes?.map(vote => [vote.decision, vote.comment])).toEqual([
        ["challenge", "Second thoughts"],
      ]);
    });

    it("writes only the learner's row and the header when a learner leaves", async () => {
      const loaded = await storedLiveClass("session-leave");
      const before = await storedRowVersions(db, "session-leave");

      loaded.leave("p-bob", new Date("2026-03-01T10:20:00.000Z"));
      await repo.update(loaded);

      expect(tablesWritten(before, await storedRowVersions(db, "session-leave"))).toEqual([
        "game_sessions",
        "session_participants",
      ]);
      const bob = (await repo.findById(SessionId.from("session-leave")))?.getParticipant("p-bob");
      expect(bob?.leftAt?.toISOString()).toBe("2026-03-01T10:20:00.000Z");
    });

    it("writes only the chain's status, its verdict and the header when a chain is ruled on", async () => {
      const loaded = await storedLiveClass("session-verdict");
      const before = await storedRowVersions(db, "session-verdict");

      loaded.getChain("chain-2")!.setVerdict({
        isApproved: false,
        isLocked: true,
        decidedBy: "instructor",
        decidedAt: new Date("2026-03-01T10:25:00.000Z"),
      });
      await repo.update(loaded);

      expect(tablesWritten(before, await storedRowVersions(db, "session-verdict"))).toEqual([
        "chain_verdicts",
        "concept_chains",
        "game_sessions",
      ]);
      const chain = (await repo.findById(SessionId.from("session-verdict")))?.getChain("chain-2");
      expect(chain?.status).toBe("rejected");
      expect(chain?.verdict?.decidedBy).toBe("instructor");
    });

    it("saves a session this repository did not load by rewriting it whole, losing nothing", async () => {
      await storedLiveClass("session-other-repo");
      const loadedElsewhere = (await new PostgresGameSessionRepository(db).findById(SessionId.from("session-other-repo")))!;
      const before = await storedRowVersions(db, "session-other-repo");

      loadedElsewhere.getChain("chain-2")!.addPeerVote({ voterParticipantId: "p-alice", decision: "approve" });
      await new PostgresGameSessionRepository(db).update(loadedElsewhere);

      expect(tablesWritten(before, await storedRowVersions(db, "session-other-repo"))).toContain("round_board_cells");
      const stored = await repo.findById(SessionId.from("session-other-repo"));
      const expected = loadedElsewhere.toSnapshot();
      expect(stored?.toSnapshot()).toEqual({ ...expected, version: expected.version + 1 });
    });
  });
});
