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

/**
 * Postgres-only behaviour of the Game Session repository. The in-memory
 * repository replaces a session stored under the same id or Room Code, and
 * MongoDB surfaces its own duplicate-key error, so these cases are not part
 * of the shared contract suite.
 */
describe("postgresGameSessionRepository", () => {
  let repo: PostgresGameSessionRepository;

  beforeAll(async () => {
    repo = new PostgresGameSessionRepository(await getPostgresTestDatabase());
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
});
