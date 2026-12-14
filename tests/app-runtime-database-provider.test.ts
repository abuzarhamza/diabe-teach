import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { AppRuntime } from "../src/app-runtime.js";

const noYaml = { yamlFilePath: false } as const;
const tempDirs: string[] = [];

function yamlFile(content: string): { yamlFilePath: string } {
  const dir = mkdtempSync(join(tmpdir(), "diabe-teach-env-"));
  tempDirs.push(dir);
  const yamlFilePath = join(dir, ".env.dev.yaml");
  writeFileSync(yamlFilePath, content);
  return { yamlFilePath };
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("appRuntime.loadEnvConfig database provider switch (postgres-adapter 02)", () => {
  it("defaults to the mongo provider when nothing is set", () => {
    const config = AppRuntime.loadEnvConfig({}, noYaml);

    expect(config.databaseProvider).toBe("mongo");
  });

  it("selects postgres with the URL from DATABASE_URL", () => {
    const config = AppRuntime.loadEnvConfig({
      DATABASE_PROVIDER: "postgres",
      DATABASE_URL: "postgres://app@db.example:5432/diabe",
    }, noYaml);

    expect(config.databaseProvider).toBe("postgres");
    expect(config.postgresUrl).toBe("postgres://app@db.example:5432/diabe");
  });

  it("falls back to NETLIFY_DB_URL, and prefers DATABASE_URL when both are set", () => {
    const netlifyOnly = AppRuntime.loadEnvConfig({
      DATABASE_PROVIDER: "postgres",
      NETLIFY_DB_URL: "postgres://netlify@db.example:5432/site",
    }, noYaml);
    const both = AppRuntime.loadEnvConfig({
      DATABASE_PROVIDER: "postgres",
      DATABASE_URL: "postgres://app@db.example:5432/diabe",
      NETLIFY_DB_URL: "postgres://netlify@db.example:5432/site",
    }, noYaml);

    expect(netlifyOnly.postgresUrl).toBe("postgres://netlify@db.example:5432/site");
    expect(both.postgresUrl).toBe("postgres://app@db.example:5432/diabe");
  });

  it("refuses postgres without a URL, naming the variables to set", () => {
    const load = () => AppRuntime.loadEnvConfig({ DATABASE_PROVIDER: "postgres" }, noYaml);

    expect(load).toThrow(/DATABASE_URL/);
    expect(load).toThrow(/NETLIFY_DB_URL/);
  });

  it("refuses an unknown provider instead of falling back to mongo", () => {
    const load = () => AppRuntime.loadEnvConfig({ DATABASE_PROVIDER: "postgress" }, noYaml);

    expect(load).toThrow(/DATABASE_PROVIDER.*postgress/);
  });

  it("reads the provider and URL from the YAML dev config, with environment variables winning", () => {
    const yaml = yamlFile(`
database:
  provider: postgres
postgres:
  url: "postgres://yaml@localhost:5432/dev"
`);

    const fromYaml = AppRuntime.loadEnvConfig({}, yaml);
    const envWins = AppRuntime.loadEnvConfig({
      DATABASE_PROVIDER: "mongo",
    }, yaml);
    const envUrlWins = AppRuntime.loadEnvConfig({
      DATABASE_URL: "postgres://env@localhost:5432/dev",
    }, yaml);

    expect(fromYaml.databaseProvider).toBe("postgres");
    expect(fromYaml.postgresUrl).toBe("postgres://yaml@localhost:5432/dev");
    expect(envWins.databaseProvider).toBe("mongo");
    expect(envUrlWins.postgresUrl).toBe("postgres://env@localhost:5432/dev");
  });

  it("leaves the MongoDB settings as they were, whichever provider is chosen", () => {
    const mongoEnv = {
      MONGODB_URI: "mongodb://localhost:27017",
      MONGODB_DB_NAME: "concept_chain_dev",
    };

    const mongo = AppRuntime.loadEnvConfig({
      ...mongoEnv,
      DATABASE_URL: "postgres://app@db.example:5432/diabe",
    }, noYaml);
    const postgres = AppRuntime.loadEnvConfig({
      ...mongoEnv,
      DATABASE_PROVIDER: "postgres",
      DATABASE_URL: "postgres://app@db.example:5432/diabe",
    }, noYaml);

    expect(mongo).toMatchObject({
      databaseProvider: "mongo",
      mongoUri: "mongodb://localhost:27017",
      mongoDbName: "concept_chain_dev",
    });
    expect(mongo.postgresUrl).toBeUndefined();
    expect(postgres).toMatchObject({
      mongoUri: "mongodb://localhost:27017",
      mongoDbName: "concept_chain_dev",
    });
  });
});
