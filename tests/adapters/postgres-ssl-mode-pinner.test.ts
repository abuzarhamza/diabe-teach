import { describe, expect, it } from "vitest";
import { PostgresSslModePinner } from "../../src/adapters/outbound/postgres/postgres-ssl-mode-pinner.js";

const HOST = "postgres://app:secret@db.example.test/concept_chain";

describe("postgresSslModePinner", () => {
  it.each([
    "require",
    "prefer",
    "verify-ca",
    "REQUIRE",
  ])("turns sslmode=%s into verify-full", (mode) => {
    const pinned = new URL(PostgresSslModePinner.pin(`${HOST}?sslmode=${mode}&channel_binding=require`));
    expect(pinned.searchParams.get("sslmode")).toBe("verify-full");
    expect(pinned.searchParams.get("channel_binding")).toBe("require");
    expect(pinned.username).toBe("app");
    expect(pinned.password).toBe("secret");
    expect(pinned.host).toBe("db.example.test");
    expect(pinned.pathname).toBe("/concept_chain");
  });

  it.each([
    HOST,
    `${HOST}?sslmode=disable`,
    `${HOST}?sslmode=verify-full`,
    `${HOST}?sslmode=no-verify`,
    "not a url",
  ])("leaves %s as it is", (connectionString) => {
    expect(PostgresSslModePinner.pin(connectionString)).toBe(connectionString);
  });
});
