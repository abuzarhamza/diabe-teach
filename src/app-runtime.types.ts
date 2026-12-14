import type { AccountTokenSignerPort, AccountTokenVerifierPort } from "./application/ports/outbound/account-token.port.js";
import type { BoardSeedGeneratorPort, SeededRandomPort } from "./application/ports/outbound/board-randomness.port.js";
import type { CapabilityTokenPort, CapabilityTokenSignerPort } from "./application/ports/outbound/capability-token.port.js";
import type { ClockPort } from "./application/ports/outbound/clock.port.js";
import type { IdGeneratorPort } from "./application/ports/outbound/id-generator.port.js";
import type { LoggerPort, LogLevel } from "./application/ports/outbound/logger.port.js";
import type { PasswordHasherPort } from "./application/ports/outbound/password-hasher.port.js";
import type { CurriculumPackRepositoryPort } from "./application/ports/outbound/persistence/curriculum-pack-repository.port.js";
import type { GameSessionRepositoryPort } from "./application/ports/outbound/persistence/game-session-repository.port.js";
import type { InstructorAccountRepositoryPort } from "./application/ports/outbound/persistence/instructor-account-repository.port.js";
import type { WriteConflictBackoffPort } from "./application/ports/outbound/write-conflict-backoff.port.js";

/** Which store backs the three repositories; one per deployment (ADR-0010). */
export type DatabaseProvider = "mongo" | "postgres";

export interface RuntimeEnvConfig {
  /** From DATABASE_PROVIDER / `database.provider`; `mongo` when unset. */
  readonly databaseProvider: DatabaseProvider;
  /** From DATABASE_URL, else NETLIFY_DB_URL, else `postgres.url`; only read when the provider is postgres. */
  readonly postgresUrl?: string;
  readonly mongoUri?: string;
  readonly mongoDbName: string;
  readonly capabilityTokenSecret?: string;
  /** Signs Account Tokens; kept apart so rotating one secret never invalidates the other token kind. */
  readonly accountTokenSecret?: string;
  readonly apiKey?: string;
  /** From LOG_LEVEL / `logging.level`; `info` by default, `debug` under netlify dev. */
  readonly logLevel: LogLevel;
  /** A LOG_LEVEL / `logging.level` value that isn't a level; `logLevel` is then `info`. */
  readonly invalidLogLevel?: string;
  /** From LOG_PRETTY / `logging.pretty`; only ever true under netlify dev. */
  readonly logPretty: boolean;
}

export interface ProductionDependencies {
  readonly packRepo: CurriculumPackRepositoryPort;
  readonly sessionRepo?: GameSessionRepositoryPort;
  readonly tokenSigner?: CapabilityTokenSignerPort;
  readonly tokenVerifier?: CapabilityTokenPort;
  readonly clock?: ClockPort;
  /** Jittered waits between Game Session write-conflict retries. */
  readonly writeConflictBackoff?: WriteConflictBackoffPort;
  readonly seededRandom?: SeededRandomPort;
  readonly seedGenerator?: BoardSeedGeneratorPort;
  readonly accountRepo: InstructorAccountRepositoryPort;
  readonly passwordHasher?: PasswordHasherPort;
  readonly accountTokenSigner?: AccountTokenSignerPort;
  readonly accountTokenVerifier?: AccountTokenVerifierPort;
  readonly idGenerator?: IdGeneratorPort;
  readonly apiKey?: string;
  readonly requireApiKey?: boolean;
  readonly logger?: LoggerPort;
}
