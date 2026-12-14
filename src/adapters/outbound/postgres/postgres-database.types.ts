import type { PgAsyncDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";

/**
 * The Drizzle database every Postgres adapter is written against. Each
 * Drizzle Postgres driver (node-postgres for DATABASE_URL and the local test
 * Postgres, netlify-db or neon-serverless when deployed) returns a subclass of
 * it, so the adapters never depend on the driver ticket 01 picks.
 */
export type PostgresDatabase = PgAsyncDatabase<PgQueryResultHKT>;

/**
 * What a repository is built with: a database, or a function that returns the
 * current one. The runtime passes the function, so a repository built once per
 * warm container keeps working after the pool under it is ended and reopened
 * (`PostgresConnectionManager.closeAll`, between `netlify dev` invocations).
 */
export type PostgresDatabaseSource = PostgresDatabase | (() => PostgresDatabase);
