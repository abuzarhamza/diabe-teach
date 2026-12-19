import type {
  EnvYamlAuthConfig,
  EnvYamlConfig,
  EnvYamlDatabaseConfig,
  EnvYamlLoggingConfig,
  EnvYamlMongoConfig,
  EnvYamlPostgresConfig,
  ResolvedEnvConfig,
} from "./env-yaml-config-loader.types.js";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse as parseYaml } from "yaml";
import { DEFAULT_MONGODB_DB_NAME } from "./mongo/curriculum-pack.schema.js";

export class EnvYamlConfigLoader {
  public static parseYamlString(content: string): EnvYamlConfig {
    if (!content || !content.trim()) {
      return {};
    }

    try {
      const parsed = parseYaml(content) as Record<string, unknown> | null;
      if (!parsed || typeof parsed !== "object") {
        return {};
      }

      const result: EnvYamlConfig = {};

      if (parsed.mongodb && typeof parsed.mongodb === "object") {
        const mongo = parsed.mongodb as Record<string, unknown>;
        (result as { mongodb: EnvYamlMongoConfig }).mongodb = {
          uri: typeof mongo.uri === "string"
            ? mongo.uri
            : undefined,
          database: typeof mongo.database === "string"
            ? mongo.database
            : undefined,
        };
      }

      if (parsed.database && typeof parsed.database === "object") {
        const database = parsed.database as Record<string, unknown>;
        (result as { database: EnvYamlDatabaseConfig }).database = {
          provider: typeof database.provider === "string"
            ? database.provider
            : undefined,
        };
      }

      if (parsed.postgres && typeof parsed.postgres === "object") {
        const postgres = parsed.postgres as Record<string, unknown>;
        (result as { postgres: EnvYamlPostgresConfig }).postgres = {
          url: typeof postgres.url === "string"
            ? postgres.url
            : undefined,
        };
      }

      if (parsed.auth && typeof parsed.auth === "object") {
        const auth = parsed.auth as Record<string, unknown>;
        (result as { auth: EnvYamlAuthConfig }).auth = {
          capability_token_secret:
            typeof auth.capability_token_secret === "string"
              ? auth.capability_token_secret
              : undefined,
          account_token_secret:
            typeof auth.account_token_secret === "string"
              ? auth.account_token_secret
              : undefined,
          sign_up_code_secret:
            typeof auth.sign_up_code_secret === "string"
              ? auth.sign_up_code_secret
              : undefined,
          api_key: typeof auth.api_key === "string"
            ? auth.api_key
            : undefined,
        };
      }

      if (parsed.logging && typeof parsed.logging === "object") {
        const logging = parsed.logging as Record<string, unknown>;
        (result as { logging: EnvYamlLoggingConfig }).logging = {
          level: typeof logging.level === "string"
            ? logging.level
            : undefined,
          pretty: EnvYamlConfigLoader.#toBoolean(logging.pretty),
        };
      }

      return result;
    }
    catch {
      return {};
    }
  }

  static #toBoolean(value: unknown): boolean | undefined {
    if (typeof value === "boolean") {
      return value;
    }
    if (value === "true" || value === "false") {
      return value === "true";
    }
    return undefined;
  }

  public static loadFromFile(filePath: string): EnvYamlConfig {
    try {
      const resolvedPath = resolve(process.cwd(), filePath);
      if (!existsSync(resolvedPath)) {
        return {};
      }
      const fileContent = readFileSync(resolvedPath, "utf-8");
      return EnvYamlConfigLoader.parseYamlString(fileContent);
    }
    catch {
      return {};
    }
  }

  public static toRuntimeEnvConfig(config: EnvYamlConfig): ResolvedEnvConfig {
    return {
      databaseProvider: config.database?.provider,
      postgresUrl: config.postgres?.url,
      mongoUri: config.mongodb?.uri,
      mongoDbName: config.mongodb?.database ?? DEFAULT_MONGODB_DB_NAME,
      capabilityTokenSecret: config.auth?.capability_token_secret,
      accountTokenSecret: config.auth?.account_token_secret,
      signUpCodeSecret: config.auth?.sign_up_code_secret,
      apiKey: config.auth?.api_key,
      logLevel: config.logging?.level,
      logPretty: config.logging?.pretty,
    };
  }
}
