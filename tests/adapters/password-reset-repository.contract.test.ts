import type { PasswordResetRepositoryPort } from "../../src/application/ports/outbound/persistence/password-reset-repository.port.js";
import mongoose from "mongoose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { InMemoryPasswordResetRepository } from "../../src/adapters/outbound/in-memory-password-reset-repository.js";
import { MongoPasswordResetRepository } from "../../src/adapters/outbound/mongo/mongo-password-reset-repository.js";
import { PostgresPasswordResetRepository } from "../../src/adapters/outbound/postgres/postgres-password-reset-repository.js";
import { PasswordResetChangedError } from "../../src/domain/errors/domain-errors.js";
import { PasswordReset } from "../../src/domain/password-reset/password-reset.js";
import { startMongoTestServer, stopMongoTestServer } from "../integration/support/mongo-test-server.js";
import {
  clearPostgresTestDatabase,
  getPostgresTestDatabase,
  stopPostgresTestServer,
} from "../integration/support/postgres-test-server.js";
import {
  REAL_POSTGRES_ENABLED,
  startRealPostgres,
  stopRealPostgres,
} from "../integration/support/real-postgres-test-server.js";

const STARTED_AT = new Date("2026-12-19T09:00:00.000Z");

function startInput(email: string) {
  return {
    email,
    accountId: "account-1",
    codeHash: "hmac-of-the-code",
    now: STARTED_AT,
  };
}

function newPasswordReset(email: string): PasswordReset {
  return PasswordReset.start(startInput(email));
}

function definePasswordResetRepositoryContract(
  name: string,
  setup: () => Promise<PasswordResetRepositoryPort>,
  teardown: () => Promise<void> = async () => {},
  options: { readonly skip?: boolean } = {},
): void {
  describe.skipIf(options.skip === true)(`${name} (password reset repository contract)`, () => {
    let repo: PasswordResetRepositoryPort;

    beforeAll(async () => {
      repo = await setup();
    }, 300_000);

    afterAll(async () => {
      await teardown();
    }, 60_000);

    it("finds a created password reset by email with every field intact, at version 0", async () => {
      const reset = newPasswordReset(`round-trip-${name}@aku.edu`);

      await repo.create(reset);
      const found = await repo.findByEmail(reset.email);

      expect(found?.toProps()).toEqual(reset.toProps());
      expect(found?.version).toBe(0);
    });

    it("returns null for an unknown or malformed email", async () => {
      for (const email of [
        "nobody@aku.edu",
        "nul\u0000byte@aku.edu",
        "",
        "'; drop table x; --",
      ]) {
        expect(await repo.findByEmail(email)).toBeNull();
      }
    });

    it("refuses a second password reset for the same email and keeps the first", async () => {
      const first = newPasswordReset(`duplicate-${name}@aku.edu`);
      const second = PasswordReset.start({
        email: ` DUPLICATE-${name}@AKU.edu `,
        accountId: "account-2",
        codeHash: "another-code-hash",
        now: STARTED_AT,
      });
      await repo.create(first);

      await expect(repo.create(second)).rejects.toBeInstanceOf(PasswordResetChangedError);
      expect((await repo.findByEmail(first.email))?.codeHash).toBe(first.codeHash);
    });

    it("stores the sends, the last send time, message id and wrong tries, and moves to the next version", async () => {
      const reset = newPasswordReset(`update-${name}@aku.edu`);
      await repo.create(reset);
      const loaded = (await repo.findByEmail(reset.email))!;
      const firstSend = new Date("2026-12-19T09:00:01.000Z");
      const secondSend = new Date("2026-12-19T09:02:30.500Z");

      loaded.recordSent("message-1", firstSend);
      loaded.recordSent("message-2", secondSend);
      loaded.confirm(false, secondSend);
      await repo.update(loaded);
      const stored = await repo.findByEmail(reset.email);

      expect(stored?.toProps()).toEqual({
        ...loaded.toProps(),
        version: 1,
      });
      expect(stored?.toProps().sentAt).toEqual([firstSend, secondSend]);
      expect(stored?.toProps().lastSentAt).toEqual(secondSend);
      expect(stored?.lastMessageId).toBe("message-2");
      expect(stored?.wrongTries).toBe(1);
    });

    it("refuses a stale update and keeps what the other request stored", async () => {
      const reset = newPasswordReset(`stale-${name}@aku.edu`);
      await repo.create(reset);
      const first = (await repo.findByEmail(reset.email))!;
      const second = (await repo.findByEmail(reset.email))!;

      first.recordSent("from-first", STARTED_AT);
      await repo.update(first);
      second.recordSent("from-second", STARTED_AT);

      await expect(repo.update(second)).rejects.toBeInstanceOf(PasswordResetChangedError);
      const stored = await repo.findByEmail(reset.email);
      expect(stored?.lastMessageId).toBe("from-first");
      expect(stored?.version).toBe(1);
    });

    it("two confirms racing: the first stores its wrong try, the second is refused and counts nothing", async () => {
      const reset = newPasswordReset(`racing-confirms-${name}@aku.edu`);
      await repo.create(reset);
      const first = (await repo.findByEmail(reset.email))!;
      const second = (await repo.findByEmail(reset.email))!;

      first.confirm(false, STARTED_AT);
      second.confirm(false, STARTED_AT);
      await repo.update(first);

      await expect(repo.update(second)).rejects.toBeInstanceOf(PasswordResetChangedError);
      const stored = await repo.findByEmail(reset.email);
      expect(stored?.wrongTries).toBe(1);
      expect(stored?.version).toBe(1);
    });

    it("asking again stores the new code hash, clears the tries and moves the expiry", async () => {
      const reset = newPasswordReset(`renew-${name}@aku.edu`);
      await repo.create(reset);
      const loaded = (await repo.findByEmail(reset.email))!;
      loaded.confirm(false, STARTED_AT);
      const later = new Date("2026-12-20T00:00:00.000Z");

      loaded.renew("hmac-of-the-new-code", later);
      await repo.update(loaded);
      const stored = await repo.findByEmail(reset.email);

      expect(stored?.toProps()).toEqual({
        ...reset.toProps(),
        codeHash: "hmac-of-the-new-code",
        wrongTries: 0,
        expiresAt: new Date(later.getTime() + PasswordReset.LIFETIME_MS),
        version: 1,
      });
    });

    it("refuses to update a password reset that is not stored", async () => {
      const reset = newPasswordReset(`never-stored-${name}@aku.edu`);

      await expect(repo.update(reset)).rejects.toBeInstanceOf(PasswordResetChangedError);
      expect(await repo.findByEmail(reset.email)).toBeNull();
    });

    it("deletes a password reset by email, and deleting an unknown one does nothing", async () => {
      const kept = newPasswordReset(`kept-${name}@aku.edu`);
      const removed = newPasswordReset(`removed-${name}@aku.edu`);
      await repo.create(kept);
      await repo.create(removed);

      await repo.delete(removed.email);
      await repo.delete("nobody@aku.edu");
      await repo.delete("nul\u0000byte@aku.edu");

      expect(await repo.findByEmail(removed.email)).toBeNull();
      expect(await repo.findByEmail(kept.email)).not.toBeNull();
    });

    it("a deleted email can start a new password reset", async () => {
      const reset = newPasswordReset(`again-${name}@aku.edu`);
      await repo.create(reset);
      await repo.delete(reset.email);

      await repo.create(newPasswordReset(reset.email));

      expect((await repo.findByEmail(reset.email))?.version).toBe(0);
    });

    it("deletes the password resets expired by now, counts them, and keeps the others", async () => {
      // Started long before every other test's resets (which expire 5 days
      // after STARTED_AT), so this `now` reaches only the ones made here.
      const longAgo = new Date("2026-06-01T00:00:00.000Z");
      const expired = PasswordReset.start({
        ...startInput(`expired-${name}@aku.edu`),
        now: longAgo,
      });
      const expiresNow = PasswordReset.start({
        ...startInput(`expires-now-${name}@aku.edu`),
        now: new Date("2026-06-02T00:00:00.000Z"),
      });
      const waiting = PasswordReset.start({
        ...startInput(`waiting-${name}@aku.edu`),
        now: new Date("2026-06-02T00:00:00.001Z"),
      });
      await repo.create(expired);
      await repo.create(expiresNow);
      await repo.create(waiting);

      const deleted = await repo.deleteExpired(expiresNow.toProps().expiresAt);

      expect(deleted).toBe(2);
      expect(await repo.findByEmail(expired.email)).toBeNull();
      expect(await repo.findByEmail(expiresNow.email)).toBeNull();
      expect(await repo.findByEmail(waiting.email)).not.toBeNull();
      expect(await repo.findByEmail(newPasswordReset(`round-trip-${name}@aku.edu`).email)).not.toBeNull();
    });

    it("deleting expired password resets when none are expired deletes nothing and counts 0", async () => {
      expect(await repo.deleteExpired(new Date("2026-01-01T00:00:00.000Z"))).toBe(0);
    });
  });
}

definePasswordResetRepositoryContract(
  "inMemoryPasswordResetRepository",
  async () => new InMemoryPasswordResetRepository(),
);

const MONGO_DB_NAME = "password-reset-contract";
let mongoUri = "";

definePasswordResetRepositoryContract(
  "mongoPasswordResetRepository",
  async () => {
    mongoUri = await startMongoTestServer();
    return MongoPasswordResetRepository.fromConfig({ mongoUri, mongoDbName: MONGO_DB_NAME });
  },
);

describe("mongoPasswordResetRepository indexes", () => {
  afterAll(stopMongoTestServer, 60_000);

  it("has a unique email index and a TTL index on expiresAt", async () => {
    const repo = MongoPasswordResetRepository.fromConfig({ mongoUri, mongoDbName: MONGO_DB_NAME });
    // Any call builds the indexes.
    await repo.findByEmail("index-check@aku.edu");
    const connection = await mongoose.createConnection(mongoUri, { dbName: MONGO_DB_NAME }).asPromise();
    try {
      const indexes = await connection.collection(MongoPasswordResetRepository.collectionName).indexes();
      expect(indexes).toEqual(expect.arrayContaining([
        expect.objectContaining({
          key: { email: 1 },
          unique: true,
        }),
        expect.objectContaining({
          key: { expiresAt: 1 },
          expireAfterSeconds: 0,
        }),
      ]));
    }
    finally {
      await connection.close();
    }
  });
});

definePasswordResetRepositoryContract(
  "postgresPasswordResetRepository",
  async () => {
    const db = await getPostgresTestDatabase();
    await clearPostgresTestDatabase();
    return new PostgresPasswordResetRepository(db);
  },
  stopPostgresTestServer,
);

// The same contract on a real Postgres server. Opt-in: see real-postgres-test-server.ts.
definePasswordResetRepositoryContract(
  "realPostgresPasswordResetRepository",
  async () => new PostgresPasswordResetRepository(await startRealPostgres()),
  stopRealPostgres,
  { skip: !REAL_POSTGRES_ENABLED },
);
