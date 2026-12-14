import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { MongoCurriculumPackRepository } from "../src/adapters/outbound/mongo/mongo-curriculum-pack-repository.js";
import { MongoGameSessionRepository } from "../src/adapters/outbound/mongo/mongo-game-session-repository.js";
import { MongoInstructorAccountRepository } from "../src/adapters/outbound/mongo/mongo-instructor-account-repository.js";
import { PostgresConnectionManager } from "../src/adapters/outbound/postgres/postgres-connection-manager.js";
import { PostgresCurriculumPackRepository } from "../src/adapters/outbound/postgres/postgres-curriculum-pack-repository.js";
import { PostgresGameSessionRepository } from "../src/adapters/outbound/postgres/postgres-game-session-repository.js";
import { PostgresInstructorAccountRepository } from "../src/adapters/outbound/postgres/postgres-instructor-account-repository.js";
import { AppRuntime } from "../src/app-runtime.js";
import { InstructorAccount } from "../src/domain/instructor-account/instructor-account.js";
import {
  clearPostgresTestDatabase,
  getPostgresTestDatabaseForAdapters,
  startPostgresTestServer,
  stopPostgresTestServer,
} from "./integration/support/postgres-test-server.js";

/**
 * postgres-adapter 07: DATABASE_PROVIDER picks which repositories the
 * composition root builds. The Postgres runtime talks to the test Postgres
 * (Netlify's in-memory one) at the URL it is given.
 */
let postgresUrl: string;

beforeAll(async () => {
  postgresUrl = await startPostgresTestServer();
});

afterEach(async () => {
  await PostgresConnectionManager.closeAll();
  await clearPostgresTestDatabase();
});

afterAll(async () => {
  await stopPostgresTestServer();
});

function anAccount(accountId: string, email: string): InstructorAccount {
  return InstructorAccount.register({
    accountId,
    email,
    passwordHash: "argon2-hash-not-checked-here",
    createdAt: new Date("2026-12-11T09:00:00.000Z"),
  });
}

describe("appRuntime.buildProductionDependencies database provider (postgres-adapter 07)", () => {
  it("builds the MongoDB repositories by default, as before", () => {
    const deps = AppRuntime.buildProductionDependencies({
      LOG_LEVEL: "silent",
      MONGODB_URI: "mongodb://localhost:27017",
    });

    expect(deps.packRepo).toBeInstanceOf(MongoCurriculumPackRepository);
    expect(deps.sessionRepo).toBeInstanceOf(MongoGameSessionRepository);
    expect(deps.accountRepo).toBeInstanceOf(MongoInstructorAccountRepository);
  });

  it("builds the three Postgres repositories with DATABASE_PROVIDER=postgres", () => {
    const deps = AppRuntime.buildProductionDependencies({
      LOG_LEVEL: "silent",
      DATABASE_PROVIDER: "postgres",
      DATABASE_URL: postgresUrl,
    });

    expect(deps.packRepo).toBeInstanceOf(PostgresCurriculumPackRepository);
    expect(deps.sessionRepo).toBeInstanceOf(PostgresGameSessionRepository);
    expect(deps.accountRepo).toBeInstanceOf(PostgresInstructorAccountRepository);
  });

  it("stores through the Postgres at DATABASE_URL", async () => {
    const deps = AppRuntime.buildProductionDependencies({
      LOG_LEVEL: "silent",
      DATABASE_PROVIDER: "postgres",
      DATABASE_URL: postgresUrl,
    });

    await deps.accountRepo.create(anAccount("account-wired-1", "wired@example.edu"));

    const stored = await new PostgresInstructorAccountRepository(
      await getPostgresTestDatabaseForAdapters(),
    ).findByEmail("wired@example.edu");
    expect(stored?.accountId).toBe("account-wired-1");
  });

  it("keeps working after the connections are released between invocations", async () => {
    const deps = AppRuntime.buildProductionDependencies({
      LOG_LEVEL: "silent",
      DATABASE_PROVIDER: "postgres",
      DATABASE_URL: postgresUrl,
    });
    await deps.accountRepo.create(anAccount("account-wired-2", "released@example.edu"));

    await PostgresConnectionManager.closeAll();

    const found = await deps.accountRepo.findByEmail("released@example.edu");
    expect(found?.accountId).toBe("account-wired-2");
  });
});
