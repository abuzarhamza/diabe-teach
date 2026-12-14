import type { LoggerPort } from "../../../application/ports/outbound/logger.port.js";
import { isMainThread } from "node:worker_threads";
import { SilentLogger } from "../../../application/services/silent-logger.js";
import { PostgresConnectionManager } from "./postgres-connection-manager.js";

/**
 * The Postgres twin of `MongoDevWorkerRelease`. Under `netlify dev` each
 * invocation runs in a new worker thread that exits only once its event loop
 * is empty, and a cached pool's open connection keeps it alive; so the pools
 * are ended after each invocation there. A deployed function keeps its pool
 * between invocations.
 */
export class PostgresDevWorkerRelease {
  /** Ends the cached Postgres pools when running in a `netlify dev` worker thread. */
  public static async afterInvocation(
    env: NodeJS.ProcessEnv = process.env,
    mainThread: boolean = isMainThread,
    logger: LoggerPort = new SilentLogger(),
  ): Promise<void> {
    if (env.NETLIFY_DEV === "true" && !mainThread) {
      await PostgresConnectionManager.closeAll(logger);
    }
  }
}
