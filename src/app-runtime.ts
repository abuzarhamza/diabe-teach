import type { WrapLambdaHandlerOptions } from "./adapters/inbound/http/lambda-to-v2-wrapper.types.js";
import type { ResolvedEnvConfig } from "./adapters/outbound/env-yaml-config-loader.types.js";
import type {
  EmailConfig,
  ProductionDependencies,
  RuntimeEnvConfig,
} from "./app-runtime.types.js";
import type { SignUpEmailVerification } from "./application/ports/inbound/sign-up-without-verification.port.js";
import type { EmailSenderPort } from "./application/ports/outbound/email-sender.port.js";
import type { LoggerPort, LogLevel } from "./application/ports/outbound/logger.port.js";
import { Resend } from "resend";
import { Argon2PasswordHasher } from "./adapters/outbound/argon2-password-hasher.js";
import { CryptoBoardSeedGenerator } from "./adapters/outbound/crypto-board-seed-generator.js";
import { CryptoIdGenerator } from "./adapters/outbound/crypto-id-generator.js";
import { CryptoSignUpCodeSource } from "./adapters/outbound/crypto-sign-up-code-source.js";
import { ConceptChainPasswordResetEmailTemplate } from "./adapters/outbound/email/concept-chain-password-reset-email-template.js";
import { ConceptChainSignUpCodeEmailTemplate } from "./adapters/outbound/email/concept-chain-sign-up-code-email-template.js";
import { DEV_OUTBOX_PATH, OutboxEmailSender } from "./adapters/outbound/email/outbox-email-sender.js";
import { ResendEmailSender } from "./adapters/outbound/email/resend-email-sender.js";
import { UnconfiguredEmailSender } from "./adapters/outbound/email/unconfigured-email-sender.js";
import { EnvYamlConfigLoader } from "./adapters/outbound/env-yaml-config-loader.js";
import { FakeAccountTokenAdapter } from "./adapters/outbound/fake-account-token-adapter.js";
import { FakeCapabilityTokenAdapter } from "./adapters/outbound/fake-capability-token-adapter.js";
import { FixedSignUpCodeSource } from "./adapters/outbound/fixed-sign-up-code-source.js";
import { HmacAccountTokenAdapter } from "./adapters/outbound/hmac-account-token-adapter.js";
import { HmacAesSignUpCodeCipher } from "./adapters/outbound/hmac-aes-sign-up-code-cipher.js";
import { HmacCapabilityTokenAdapter } from "./adapters/outbound/hmac-capability-token-adapter.js";
import { HmacPasswordResetCodeHasher } from "./adapters/outbound/hmac-password-reset-code-hasher.js";
import { TurnstileHumanCheck } from "./adapters/outbound/human-check/turnstile-human-check.js";
import {
  DEFAULT_MONGODB_DB_NAME,
  MongoCurriculumPackRepository,
} from "./adapters/outbound/mongo/mongo-curriculum-pack-repository.js";
import { MongoDevWorkerRelease } from "./adapters/outbound/mongo/mongo-dev-worker-release.js";
import { MongoGameSessionRepository } from "./adapters/outbound/mongo/mongo-game-session-repository.js";
import { MongoInstructorAccountRepository } from "./adapters/outbound/mongo/mongo-instructor-account-repository.js";
import { MongoPasswordResetRepository } from "./adapters/outbound/mongo/mongo-password-reset-repository.js";
import { MongoPendingSignUpRepository } from "./adapters/outbound/mongo/mongo-pending-sign-up-repository.js";
import { PinoLogger } from "./adapters/outbound/pino-logger.js";
import {
  DEFAULT_POSTGRES_POOL_OPTIONS,
  PostgresConnectionManager,
} from "./adapters/outbound/postgres/postgres-connection-manager.js";
import { PostgresCurriculumPackRepository } from "./adapters/outbound/postgres/postgres-curriculum-pack-repository.js";
import { PostgresDevWorkerRelease } from "./adapters/outbound/postgres/postgres-dev-worker-release.js";
import { PostgresGameSessionRepository } from "./adapters/outbound/postgres/postgres-game-session-repository.js";
import { PostgresInstructorAccountRepository } from "./adapters/outbound/postgres/postgres-instructor-account-repository.js";
import { PostgresPasswordResetRepository } from "./adapters/outbound/postgres/postgres-password-reset-repository.js";
import { PostgresPendingSignUpRepository } from "./adapters/outbound/postgres/postgres-pending-sign-up-repository.js";
import { SeedrandomSeededRandom } from "./adapters/outbound/seedrandom-seeded-random.js";
import { SystemClock } from "./adapters/outbound/system-clock.js";
import { TimerWriteConflictBackoff } from "./adapters/outbound/timer-write-conflict-backoff.js";
import { UnconfiguredSignUpCodeCipher } from "./adapters/outbound/unconfigured-sign-up-code-cipher.js";

/**
 * The sign-up code secret `netlify dev` uses when none is configured, so
 * local work and BDD need no setup. Public on purpose and never used outside
 * netlify dev: a deployed site needs its own SIGN_UP_CODE_SECRET.
 */
export const DEV_ONLY_SIGN_UP_CODE_SECRET = "diabe-teach-netlify-dev-only-sign-up-code-secret";

/**
 * Every sign-up code under `netlify dev`, so a developer can type it without
 * opening the outbox. Public on purpose and never used outside netlify dev:
 * a deployed site always picks a cryptographically secure random code.
 */
export const DEV_ONLY_SIGN_UP_CODE = "88888888";

/** The site address under `netlify dev`, for the sign-up email's button. */
const DEV_SITE_URL = "http://localhost:8888";

export interface LoadEnvConfigOptions {
  readonly yamlFilePath?: string | false;
}

export interface BuildLoggerOptions {
  /** Where lines go; stdout by default. Tests pass an in-memory stream. */
  readonly destination?: NodeJS.WritableStream;
}

export interface BuildProductionDependenciesOptions {
  /** Where structured logs go; defaults to stdout. MCP stdio binds stderr. */
  readonly loggerDestination?: NodeJS.WritableStream;
}

export class AppRuntime {
  static #cachedProductionDependencies: ProductionDependencies | null = null;

  /**
   * Passed by every route to `wrapLambdaHandler`. Under `netlify dev`, the
   * Mongo connections and Postgres pools are closed after each invocation so
   * the worker thread netlify-cli started for it can exit (see
   * `MongoDevWorkerRelease`, `PostgresDevWorkerRelease`). Each does nothing
   * when its store has no cached connection.
   * `logger` is read per invocation (a getter), so it is the production
   * logger currently cached, built on first use.
   */
  public static readonly invocationOptions: WrapLambdaHandlerOptions = {
    afterInvocation: async () => {
      const logger = AppRuntime.getProductionDependencies().logger;
      await MongoDevWorkerRelease.afterInvocation(process.env, undefined, logger);
      await PostgresDevWorkerRelease.afterInvocation(process.env, undefined, logger);
    },
    get logger(): LoggerPort | undefined {
      return AppRuntime.getProductionDependencies().logger;
    },
  };

  public static loadEnvConfig(
    env: NodeJS.ProcessEnv = process.env,
    options?: LoadEnvConfigOptions,
  ): RuntimeEnvConfig {
    const yamlConfig
      = options?.yamlFilePath === false
        ? {}
        : EnvYamlConfigLoader.loadFromFile(
            options?.yamlFilePath ?? ".env.dev.yaml",
          );
    const resolvedYaml = EnvYamlConfigLoader.toRuntimeEnvConfig(yamlConfig);

    return {
      ...AppRuntime.#resolveDatabase(env, resolvedYaml),
      mongoUri: AppRuntime.#trimOrFallback(
        env.MONGODB_URI,
        resolvedYaml.mongoUri,
      ),
      mongoDbName:
        AppRuntime.#trimOrFallback(
          env.MONGODB_DB_NAME,
          resolvedYaml.mongoDbName,
        ) ?? DEFAULT_MONGODB_DB_NAME,
      capabilityTokenSecret: AppRuntime.#trimOrFallback(
        env.CAPABILITY_TOKEN_SECRET,
        resolvedYaml.capabilityTokenSecret,
      ),
      accountTokenSecret: AppRuntime.#trimOrFallback(
        env.ACCOUNT_TOKEN_SECRET,
        resolvedYaml.accountTokenSecret,
      ),
      apiKey: AppRuntime.#apiKeyDisabledForDev(env)
        ? undefined
        : AppRuntime.#trimOrFallback(env.API_KEY, resolvedYaml.apiKey),
      ...AppRuntime.#resolveLogLevel(env, resolvedYaml.logLevel),
      logPretty: AppRuntime.#resolveLogPretty(env, resolvedYaml.logPretty),
      email: AppRuntime.#resolveEmail(env),
      signUpCodeSecret: AppRuntime.#trimOrFallback(
        env.SIGN_UP_CODE_SECRET,
        AppRuntime.#trimOrFallback(resolvedYaml.signUpCodeSecret),
      ) ?? (env.NETLIFY_DEV === "true"
        ? DEV_ONLY_SIGN_UP_CODE_SECRET
        : undefined),
      siteUrl: AppRuntime.#resolveSiteUrl(env),
      signUpEmailVerification: AppRuntime.#resolveSignUpEmailVerification(env),
      // The bot check is on exactly when the secret is set, under netlify dev too
      // (Cloudflare's test secret lets a developer try it); unset keeps it off.
      turnstileSecretKey: AppRuntime.#trimOrFallback(env.TURNSTILE_SECRET_KEY),
    };
  }

  /**
   * SIGN_UP_EMAIL_VERIFICATION: `off` (the default, so a new site works
   * before email is set up) creates the account at sign-up and needs no
   * SIGN_UP_CODE_SECRET or email provider; `on` emails a code first
   * (ADR-0011) and needs both. Any other value is a startup error, so a typo
   * never silently picks one.
   */
  static #resolveSignUpEmailVerification(env: NodeJS.ProcessEnv): SignUpEmailVerification {
    const value = AppRuntime.#trimOrFallback(env.SIGN_UP_EMAIL_VERIFICATION)?.toLowerCase() ?? "off";
    if (value !== "on" && value !== "off") {
      throw new Error(
        `SIGN_UP_EMAIL_VERIFICATION "${value}" is not supported: use "off" (the default) or "on".`,
      );
    }
    return value;
  }

  /**
   * This site's own address, for the sign-up email's button: SITE_URL (a
   * custom domain) wins over Netlify's built-in URL; under netlify dev it is
   * localhost:8888. A deployed site with neither gets none, and the email
   * then has no button rather than a broken link.
   */
  static #resolveSiteUrl(env: NodeJS.ProcessEnv): string | undefined {
    return AppRuntime.#trimOrFallback(
      env.SITE_URL,
      AppRuntime.#trimOrFallback(env.URL),
    ) ?? (env.NETLIFY_DEV === "true"
      ? DEV_SITE_URL
      : undefined);
  }

  /**
   * EMAIL_PROVIDER picks the email sender, like DATABASE_PROVIDER picks the
   * store: `resend` needs RESEND_API_KEY and EMAIL_FROM. Under netlify dev
   * the local outbox is always used, so local work needs no email account.
   * Unset on a deployed site gives `none` (sends fail closed); any other value
   * is a startup error, so a typo never silently drops email.
   */
  static #resolveEmail(env: NodeJS.ProcessEnv): EmailConfig {
    if (env.NETLIFY_DEV === "true") {
      return { provider: "outbox", outboxPath: DEV_OUTBOX_PATH };
    }
    const provider = AppRuntime.#trimOrFallback(env.EMAIL_PROVIDER)?.toLowerCase();
    if (provider === undefined) {
      return { provider: "none" };
    }
    if (provider !== "resend") {
      throw new Error(
        `EMAIL_PROVIDER "${provider}" is not supported: use "resend", or leave it unset to turn email off.`,
      );
    }
    const resendApiKey = AppRuntime.#trimOrFallback(env.RESEND_API_KEY);
    const from = AppRuntime.#trimOrFallback(env.EMAIL_FROM);
    if (resendApiKey === undefined || from === undefined) {
      const missing = Object.entries({ RESEND_API_KEY: resendApiKey, EMAIL_FROM: from })
        .filter(([, value]) => value === undefined)
        .map(([name]) => name);
      throw new Error(`EMAIL_PROVIDER is resend but not set: ${missing.join(", ")}.`);
    }
    return { provider: "resend", resendApiKey, from };
  }

  /**
   * DATABASE_PROVIDER picks the one store behind the three repositories:
   * `mongo` (the default) or `postgres`. Anything else, or `postgres` without
   * a connection string, is a startup error, so a typo never silently falls
   * back to MongoDB. The Postgres URL comes from DATABASE_URL, falling back
   * to NETLIFY_DB_URL (Netlify Database); `database.provider` and
   * `postgres.url` in the YAML dev config apply when the variables are unset.
   */
  static #resolveDatabase(
    env: NodeJS.ProcessEnv,
    yaml: Pick<ResolvedEnvConfig, "databaseProvider" | "postgresUrl">,
  ): Pick<RuntimeEnvConfig, "databaseProvider" | "postgresUrl"> {
    const provider = AppRuntime.#trimOrFallback(
      env.DATABASE_PROVIDER,
      yaml.databaseProvider?.trim() || undefined,
    )?.toLowerCase() ?? "mongo";
    if (provider === "mongo") {
      return { databaseProvider: "mongo" };
    }
    if (provider !== "postgres") {
      throw new Error(
        `DATABASE_PROVIDER "${provider}" is not supported: use "mongo" (the default) or "postgres".`,
      );
    }
    const postgresUrl = AppRuntime.#trimOrFallback(
      env.DATABASE_URL,
      AppRuntime.#trimOrFallback(env.NETLIFY_DB_URL, yaml.postgresUrl?.trim() || undefined),
    );
    if (postgresUrl === undefined) {
      throw new Error(
        "DATABASE_PROVIDER is postgres but no connection string is set: set DATABASE_URL (or NETLIFY_DB_URL, which Netlify Database provides).",
      );
    }
    return { databaseProvider: "postgres", postgresUrl };
  }

  /**
   * LOG_LEVEL wins over `logging.level`. Without either, `info`, or `debug`
   * under netlify dev. A value that isn't a level falls back to `info` and is
   * reported as `invalidLogLevel`, so a typo never crashes or silences logs.
   */
  static #resolveLogLevel(
    env: NodeJS.ProcessEnv,
    yamlLevel?: string,
  ): { logLevel: LogLevel; invalidLogLevel?: string } {
    const configured = AppRuntime.#trimOrFallback(env.LOG_LEVEL, yamlLevel?.trim());
    if (configured === undefined) {
      return {
        logLevel: env.NETLIFY_DEV === "true"
          ? "debug"
          : "info",
      };
    }
    const normalised = configured.toLowerCase();
    return PinoLogger.isLogLevel(normalised)
      ? { logLevel: normalised }
      : { logLevel: "info", invalidLogLevel: configured };
  }

  /**
   * Pretty output is on by default under netlify dev and can be turned off
   * with LOG_PRETTY=false (or `logging.pretty: false`). Outside netlify dev it
   * is always off, the same guard as DEV_DISABLE_API_KEY, so a copied
   * variable can't change a deployed function's log format.
   */
  static #resolveLogPretty(env: NodeJS.ProcessEnv, yamlPretty?: boolean): boolean {
    if (env.NETLIFY_DEV !== "true") {
      return false;
    }
    const fromEnv = env.LOG_PRETTY?.trim().toLowerCase();
    if (fromEnv === "true" || fromEnv === "false") {
      return fromEnv === "true";
    }
    return yamlPretty ?? true;
  }

  /**
   * Builds the logger for the resolved config, and writes the one warning for
   * an invalid LOG_LEVEL through it.
   */
  public static buildLogger(
    config: Pick<RuntimeEnvConfig, "logLevel" | "logPretty" | "invalidLogLevel">,
    options?: BuildLoggerOptions,
  ): LoggerPort {
    const logger = PinoLogger.create({
      level: config.logLevel,
      pretty: config.logPretty,
      destination: options?.destination,
    });
    if (config.invalidLogLevel !== undefined) {
      logger.warn(
        { invalidLogLevel: config.invalidLogLevel, logLevel: config.logLevel },
        "LOG_LEVEL is not a known level; using info",
      );
    }
    return logger;
  }

  /**
   * `npm run dev:prototype` turns the x-api-key check off so the Concept
   * Chain prototype pages never hold the key. Honoured only under
   * `netlify dev` (which sets NETLIFY_DEV=true), never in a deployed function.
   */
  static #apiKeyDisabledForDev(env: NodeJS.ProcessEnv): boolean {
    return env.DEV_DISABLE_API_KEY === "true" && env.NETLIFY_DEV === "true";
  }

  static #trimOrFallback(
    value: string | undefined,
    fallback?: string,
  ): string | undefined {
    const trimmed = value?.trim();
    return trimmed && trimmed.length > 0
      ? trimmed
      : fallback;
  }

  public static buildProductionDependencies(
    env: NodeJS.ProcessEnv = process.env,
    options?: BuildProductionDependenciesOptions,
  ): ProductionDependencies {
    const config = AppRuntime.loadEnvConfig(env);

    // HmacCapabilityTokenAdapter implements both signer and verifier ports
    // Falls back to FakeCapabilityTokenAdapter for local development without secrets
    const tokenAdapter = HmacCapabilityTokenAdapter.fromSecret(
      config.capabilityTokenSecret,
    ) ?? new FakeCapabilityTokenAdapter();

    // Account Tokens have their own secret. Without one (local development),
    // tokens live only in this process's memory, like the capability fallback.
    const accountTokenAdapter = HmacAccountTokenAdapter.fromSecret(
      config.accountTokenSecret,
    ) ?? new FakeAccountTokenAdapter();

    const logger = AppRuntime.buildLogger(config, {
      destination: options?.loggerDestination,
    });

    const repositories = AppRuntime.#buildRepositories(config, env, logger);
    return {
      ...repositories,
      // Reset needs a way to send the code and a secret to scramble it with;
      // without both, the reset routes answer 503 PASSWORD_RESET_UNAVAILABLE.
      passwordReset: config.email.provider === "none" || config.signUpCodeSecret === undefined
        ? undefined
        : {
            repo: repositories.passwordResetRepo,
            codeHasher: new HmacPasswordResetCodeHasher(config.signUpCodeSecret),
            emailTemplate: new ConceptChainPasswordResetEmailTemplate({ siteUrl: config.siteUrl }),
          },
      // Only netlify dev gets the fixed code; same guard as the dev-only secret.
      signUpCodeSource: env.NETLIFY_DEV === "true"
        ? new FixedSignUpCodeSource(DEV_ONLY_SIGN_UP_CODE)
        : new CryptoSignUpCodeSource(),
      // Without a secret on a deployed site, sign-up and verify fail closed.
      signUpCodeCipher: config.signUpCodeSecret === undefined
        ? new UnconfiguredSignUpCodeCipher()
        : new HmacAesSignUpCodeCipher(config.signUpCodeSecret),
      tokenSigner: tokenAdapter,
      tokenVerifier: tokenAdapter,
      clock: new SystemClock(),
      writeConflictBackoff: new TimerWriteConflictBackoff(),
      seededRandom: new SeedrandomSeededRandom(),
      seedGenerator: new CryptoBoardSeedGenerator(),
      passwordHasher: new Argon2PasswordHasher(),
      accountTokenSigner: accountTokenAdapter,
      accountTokenVerifier: accountTokenAdapter,
      idGenerator: new CryptoIdGenerator(),
      apiKey: config.apiKey,
      requireApiKey: Boolean(config.apiKey),
      logger,
      emailSender: AppRuntime.#buildEmailSender(config.email, logger),
      signUpCodeEmailTemplate: new ConceptChainSignUpCodeEmailTemplate({ siteUrl: config.siteUrl }),
      signUpEmailVerification: config.signUpEmailVerification,
      humanCheck: config.turnstileSecretKey === undefined
        ? undefined
        : new TurnstileHumanCheck({ secretKey: config.turnstileSecretKey }),
    };
  }

  /** One case per EMAIL_PROVIDER; a new provider is one adapter plus one case. */
  static #buildEmailSender(email: EmailConfig, logger: LoggerPort): EmailSenderPort {
    switch (email.provider) {
      case "resend":
        return new ResendEmailSender({
          client: new Resend(email.resendApiKey),
          from: email.from,
          logger,
        });
      case "outbox":
        return new OutboxEmailSender({ filePath: email.outboxPath });
      case "none":
        return new UnconfiguredEmailSender();
    }
  }

  /**
   * The repositories, all from the one store DATABASE_PROVIDER picks.
   * `mongo` builds exactly what it always did. `postgres` opens no MongoDB
   * connection; it builds one repository of each kind per runtime (the
   * session repository's diff baseline lives in its instance).
   */
  static #buildRepositories(
    config: RuntimeEnvConfig,
    env: NodeJS.ProcessEnv,
    logger: LoggerPort,
  ): Pick<ProductionDependencies, "packRepo" | "sessionRepo" | "accountRepo" | "pendingSignUpRepo">
    & { readonly passwordResetRepo: NonNullable<ProductionDependencies["passwordResetRepo"]> } {
    if (config.databaseProvider === "postgres") {
      const url = config.postgresUrl!;
      const poolOptions = AppRuntime.#postgresPoolOptions(env);
      const database = () => PostgresConnectionManager.getDatabase(url, poolOptions, logger);
      return {
        packRepo: new PostgresCurriculumPackRepository(database),
        sessionRepo: new PostgresGameSessionRepository(database),
        accountRepo: new PostgresInstructorAccountRepository(database),
        pendingSignUpRepo: new PostgresPendingSignUpRepository(database),
        passwordResetRepo: new PostgresPasswordResetRepository(database),
      };
    }
    return {
      packRepo: MongoCurriculumPackRepository.fromConfig(config, logger),
      sessionRepo: MongoGameSessionRepository.fromConfig(config, logger),
      accountRepo: MongoInstructorAccountRepository.fromConfig(config, logger),
      pendingSignUpRepo: MongoPendingSignUpRepository.fromConfig(config, logger),
      passwordResetRepo: MongoPasswordResetRepository.fromConfig(config, logger),
    };
  }

  /**
   * Under `netlify dev` every invocation runs in its own worker thread and
   * ends its pool afterwards, so one connection is enough; it also keeps an
   * invocation from holding two sessions of the single-session local
   * Postgres (`dev:local:postgres`). Idle connections close after a second.
   */
  static #postgresPoolOptions(env: NodeJS.ProcessEnv) {
    return env.NETLIFY_DEV === "true"
      ? { maxConnections: 1, idleTimeoutMs: 1_000 }
      : DEFAULT_POSTGRES_POOL_OPTIONS;
  }

  public static getProductionDependencies(): ProductionDependencies {
    if (!AppRuntime.#cachedProductionDependencies) {
      AppRuntime.#cachedProductionDependencies
        = AppRuntime.buildProductionDependencies();
    }
    return AppRuntime.#cachedProductionDependencies;
  }

  public static setProductionDependencies(
    deps: ProductionDependencies | null,
  ): void {
    AppRuntime.#cachedProductionDependencies = deps;
  }
}
