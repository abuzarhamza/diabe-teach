import type { StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { randomBytes } from "node:crypto";
import { PostgreSqlContainer } from "@testcontainers/postgresql";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { POSTGRES_MIGRATIONS_FOLDER } from "./postgres-test-server.js";

/**
 * A real Postgres server in Docker, for the cases the in-memory test Postgres
 * cannot prove: NetlifyDB's PGlite is one session shared by every connection,
 * so concurrent writers there run one after another and never contend for a
 * row lock. Here each pooled connection is its own server session.
 *
 * Opt-in. Start Docker, then run `npm run test:postgres:real`, which is:
 *
 *   POSTGRES_REAL_TEST=1 npx vitest run --no-file-parallelism \
 *     tests/adapters/instructor-account-repository.contract.test.ts \
 *     tests/chaos/real-postgres-stampede.test.ts
 *
 * Without `POSTGRES_REAL_TEST=1` those cases are skipped, not failed, so the
 * default `npx vitest run` needs no Docker. With it, one throwaway container
 * (`REAL_POSTGRES_IMAGE`) starts on a random free host port with a password
 * generated for this run (never stored or printed), the committed migrations
 * are applied, and `stopRealPostgres` stops and removes that container.
 * testcontainers also starts its own Ryuk reaper, which removes the container
 * if the test process dies before teardown.
 */
export const REAL_POSTGRES_ENABLED = process.env.POSTGRES_REAL_TEST === "1";

export const REAL_POSTGRES_IMAGE = "postgres:17.7-alpine";

/** Enough connections for every concurrent writer in the stampede to hold its own server session. */
const POOL_SIZE = 30;

let container: StartedPostgreSqlContainer | null = null;
let pool: Pool | null = null;
let database: NodePgDatabase | null = null;

/** Starts the container (once) and returns a node-postgres Drizzle database on a pool of real sessions, migrations applied. */
export async function startRealPostgres(): Promise<NodePgDatabase> {
  if (database === null) {
    container = await new PostgreSqlContainer(REAL_POSTGRES_IMAGE)
      .withPassword(randomBytes(24).toString("hex"))
      .start();
    pool = new Pool({
      connectionString: container.getConnectionUri(),
      max: POOL_SIZE,
    });
    database = drizzle({ client: pool });
    await migrate(database, { migrationsFolder: POSTGRES_MIGRATIONS_FOLDER });
  }
  return database;
}

/** Closes the pool, then stops and removes the container this module started. */
export async function stopRealPostgres(): Promise<void> {
  await pool?.end();
  await container?.stop({ remove: true, removeVolumes: true });
  pool = null;
  database = null;
  container = null;
}
