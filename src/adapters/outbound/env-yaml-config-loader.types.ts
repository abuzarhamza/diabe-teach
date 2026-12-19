export interface EnvYamlMongoConfig {
  readonly uri?: string;
  readonly database?: string;
}

/** `database.provider`: mongo (default) or postgres, like DATABASE_PROVIDER. */
export interface EnvYamlDatabaseConfig {
  readonly provider?: string;
}

/** `postgres.url`: the connection string, like DATABASE_URL. */
export interface EnvYamlPostgresConfig {
  readonly url?: string;
}

export interface EnvYamlAuthConfig {
  readonly capability_token_secret?: string;
  readonly account_token_secret?: string;
  readonly sign_up_code_secret?: string;
  readonly api_key?: string;
}

export interface EnvYamlLoggingConfig {
  readonly level?: string;
  readonly pretty?: boolean;
}

export interface EnvYamlConfig {
  readonly database?: EnvYamlDatabaseConfig;
  readonly mongodb?: EnvYamlMongoConfig;
  readonly postgres?: EnvYamlPostgresConfig;
  readonly auth?: EnvYamlAuthConfig;
  readonly logging?: EnvYamlLoggingConfig;
}

export interface ResolvedEnvConfig {
  readonly databaseProvider?: string;
  readonly postgresUrl?: string;
  readonly mongoUri?: string;
  readonly mongoDbName: string;
  readonly capabilityTokenSecret?: string;
  readonly accountTokenSecret?: string;
  readonly signUpCodeSecret?: string;
  readonly apiKey?: string;
  readonly logLevel?: string;
  readonly logPretty?: boolean;
}
