export interface PostgresPoolOptions {
  /** Most connections the pool opens at once. */
  readonly maxConnections: number;
  /** How long an unused connection stays open before the pool closes it. */
  readonly idleTimeoutMs: number;
}
