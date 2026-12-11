import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { PostgresConnectionManager } from "../../src/adapters/outbound/postgres/postgres-connection-manager.js";
import { PostgresDevWorkerRelease } from "../../src/adapters/outbound/postgres/postgres-dev-worker-release.js";
import { startPostgresTestServer, stopPostgresTestServer } from "../integration/support/postgres-test-server.js";

/**
 * postgres-adapter 07: under `netlify dev` each invocation runs in a worker
 * thread that exits only once nothing keeps it alive, so the cached Postgres
 * pool is ended after each one (the twin of `MongoDevWorkerRelease`).
 */
let url: string;

beforeAll(async () => {
  url = await startPostgresTestServer();
});

afterEach(async () => {
  await PostgresConnectionManager.closeAll();
});

afterAll(async () => {
  await stopPostgresTestServer();
});

describe("postgresDevWorkerRelease.afterInvocation", () => {
  it("ends the cached pool in a netlify dev worker thread, so the next use opens a new one", async () => {
    const before = PostgresConnectionManager.getDatabase(url);

    await PostgresDevWorkerRelease.afterInvocation({ NETLIFY_DEV: "true" }, false);

    expect(PostgresConnectionManager.getDatabase(url)).not.toBe(before);
  });

  it.each([
    ["deployed function (no NETLIFY_DEV)", {}, false],
    [
      "netlify dev, main thread",
      { NETLIFY_DEV: "true" },
      true,
    ],
  ])("keeps the cached pool: %s", async (_label, env, mainThread) => {
    const before = PostgresConnectionManager.getDatabase(url);

    await PostgresDevWorkerRelease.afterInvocation(env, mainThread);

    expect(PostgresConnectionManager.getDatabase(url)).toBe(before);
  });
});
