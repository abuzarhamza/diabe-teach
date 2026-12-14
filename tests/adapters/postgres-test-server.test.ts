import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  clearPostgresTestDatabase,
  getPostgresTestDatabase,
  stopPostgresTestServer,
} from "../integration/support/postgres-test-server.js";

describe("postgres test server (postgres-adapter 02 smoke test)", () => {
  beforeAll(async () => {
    await getPostgresTestDatabase();
  });

  afterAll(async () => {
    await stopPostgresTestServer();
  });

  it("starts the in-memory Postgres, applies the migrations and answers a query through Drizzle", async () => {
    const db = await getPostgresTestDatabase();

    const result = await db.execute<{ answer: number }>(sql`select 41 + 1 as answer`);

    expect(result.rows).toEqual([
      { answer: 42 },
    ]);
  });

  it("stays usable after the tables are emptied between tests", async () => {
    await clearPostgresTestDatabase();
    const db = await getPostgresTestDatabase();

    const result = await db.execute<{ ok: boolean }>(sql`select true as ok`);

    expect(result.rows).toEqual([
      { ok: true },
    ]);
  });
});
