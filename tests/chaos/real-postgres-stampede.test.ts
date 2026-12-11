import { afterAll, beforeAll, describe, it } from "vitest";
import { PostgresGameSessionRepository } from "../../src/adapters/outbound/postgres/postgres-game-session-repository.js";
import {
  REAL_POSTGRES_ENABLED,
  startRealPostgres,
  stopRealPostgres,
} from "../integration/support/real-postgres-test-server.js";
import { runClassroomStampede } from "./support/classroom-stampede.js";

/**
 * The classroom stampede against a real Postgres server, where concurrent
 * saves of one session really queue on the header's row lock and lose to the
 * version guard. Opt-in: see real-postgres-test-server.ts.
 */
describe.skipIf(!REAL_POSTGRES_ENABLED)("chaos / classroom stampede on a real Postgres", () => {
  let repo: PostgresGameSessionRepository;

  beforeAll(async () => {
    repo = new PostgresGameSessionRepository(await startRealPostgres());
  }, 300_000);

  afterAll(async () => {
    await stopRealPostgres();
  }, 60_000);

  it("handles a 25-learner concurrent classroom stampede with zero 409s and zero lost updates", async () => {
    await runClassroomStampede(repo);
  }, 120_000);
});
