import type { LoggerPort } from "../../../application/ports/outbound/logger.port.js";
import type { PostgresPoolOptions } from "./postgres-connection-manager.types.js";
import type { PostgresDatabase } from "./postgres-database.types.js";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { SilentLogger } from "../../../application/services/silent-logger.js";
import { PostgresSslModePinner } from "./postgres-ssl-mode-pinner.js";

interface CachedDatabase {
  readonly pool: Pool;
  readonly db: PostgresDatabase;
}

/** A pool for a long-lived process: a deployed function's warm container or a script. */
export const DEFAULT_POSTGRES_POOL_OPTIONS: PostgresPoolOptions = {
  maxConnections: 10,
  idleTimeoutMs: 10_000,
};

/**
 * Caches one Drizzle database, and the connection pool under it, per
 * connection URL: the Postgres twin of `MongoConnectionManager`. Opening is
 * lazy (no connection until the first query). Lifecycle lines go to `logger`
 * at `debug` and never name the URL, which may hold a password.
 *
 * The driver is chosen here and nowhere else: node-postgres (`pg` Pool) for
 * any `postgres://` URL. The deployed driver (postgres-adapter 08) replaces
 * `#open` only; adapters take the driver-neutral `PostgresDatabase`.
 */
export class PostgresConnectionManager {
  static readonly #cached = new Map<string, CachedDatabase>();

  public static getDatabase(
    url: string,
    options: PostgresPoolOptions = DEFAULT_POSTGRES_POOL_OPTIONS,
    logger: LoggerPort = new SilentLogger(),
  ): PostgresDatabase {
    let cached = PostgresConnectionManager.#cached.get(url);
    if (cached === undefined) {
      cached = PostgresConnectionManager.#open(url, options, logger);
      PostgresConnectionManager.#cached.set(url, cached);
      logger.debug({ maxConnections: options.maxConnections }, "postgres pool opened");
    }
    return cached.db;
  }

  /**
   * Ends every cached pool and forgets it; the next `getDatabase` opens a
   * fresh one. Ending waits for checked-out connections to be returned.
   */
  public static async closeAll(logger: LoggerPort = new SilentLogger()): Promise<void> {
    const pending = [
      ...PostgresConnectionManager.#cached.values(),
    ];
    PostgresConnectionManager.#cached.clear();
    await Promise.all(pending.map(async ({ pool }) => {
      try {
        await pool.end();
        logger.debug({}, "postgres pool closed");
      }
      catch {
        // Already ended.
      }
    }));
  }

  static #open(url: string, options: PostgresPoolOptions, logger: LoggerPort): CachedDatabase {
    const pool = new Pool({
      // sslmode=require → verify-full: the same check pg 8 makes, named so pg 9 keeps it (and no warning).
      connectionString: PostgresSslModePinner.pin(url),
      max: options.maxConnections,
      idleTimeoutMillis: options.idleTimeoutMs,
    });
    // An idle connection the server drops emits `error` on the pool; without
    // a listener that would crash the process. The next query reconnects.
    pool.on("error", (err) => {
      logger.warn({ err }, "postgres idle connection failed");
    });
    return {
      pool,
      db: drizzle({ client: pool }),
    };
  }
}
