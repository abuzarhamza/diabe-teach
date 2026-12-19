import type { PendingSignUpRepositoryPort } from "../../src/application/ports/outbound/persistence/pending-sign-up-repository.port.js";
import mongoose from "mongoose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { InMemoryPendingSignUpRepository } from "../../src/adapters/outbound/in-memory-pending-sign-up-repository.js";
import { MongoPendingSignUpRepository } from "../../src/adapters/outbound/mongo/mongo-pending-sign-up-repository.js";
import { PostgresPendingSignUpRepository } from "../../src/adapters/outbound/postgres/postgres-pending-sign-up-repository.js";
import { PendingSignUpChangedError } from "../../src/domain/errors/domain-errors.js";
import { PendingSignUp } from "../../src/domain/pending-sign-up/pending-sign-up.js";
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
    passwordHash: "$argon2id$v=19$m=19456,t=2,p=1$c2FsdA$aGFzaA",
    code: { hash: "hmac-of-the-code", ciphertext: "v1.iv.tag.data" },
    now: STARTED_AT,
  };
}

function newPendingSignUp(email: string): PendingSignUp {
  return PendingSignUp.start(startInput(email));
}

function definePendingSignUpRepositoryContract(
  name: string,
  setup: () => Promise<PendingSignUpRepositoryPort>,
  teardown: () => Promise<void> = async () => {},
  options: { readonly skip?: boolean } = {},
): void {
  describe.skipIf(options.skip === true)(`${name} (pending sign-up repository contract)`, () => {
    let repo: PendingSignUpRepositoryPort;

    beforeAll(async () => {
      repo = await setup();
    }, 300_000);

    afterAll(async () => {
      await teardown();
    }, 60_000);

    it("finds a created pending sign-up by email with every field intact, at version 0", async () => {
      const pending = newPendingSignUp(`round-trip-${name}@aku.edu`);

      await repo.create(pending);
      const found = await repo.findByEmail(pending.email);

      expect(found?.toProps()).toEqual(pending.toProps());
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

    it("refuses a second pending sign-up for the same email and keeps the first", async () => {
      const first = newPendingSignUp(`duplicate-${name}@aku.edu`);
      const second = PendingSignUp.start({
        email: ` DUPLICATE-${name}@AKU.edu `,
        passwordHash: "another-hash",
        code: { hash: "another-code-hash", ciphertext: "another" },
        now: STARTED_AT,
      });
      await repo.create(first);

      await expect(repo.create(second)).rejects.toBeInstanceOf(PendingSignUpChangedError);
      expect((await repo.findByEmail(first.email))?.passwordHash).toBe(first.passwordHash);
    });

    it("stores the sends, the last send time, message id and wrong tries, and moves to the next version", async () => {
      const pending = newPendingSignUp(`update-${name}@aku.edu`);
      await repo.create(pending);
      const loaded = (await repo.findByEmail(pending.email))!;
      const firstSend = new Date("2026-12-19T09:00:01.000Z");
      const secondSend = new Date("2026-12-19T09:02:30.500Z");

      loaded.recordSent("message-1", firstSend);
      loaded.recordSent("message-2", secondSend);
      loaded.verify(false, secondSend);
      await repo.update(loaded);
      const stored = await repo.findByEmail(pending.email);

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
      const pending = newPendingSignUp(`stale-${name}@aku.edu`);
      await repo.create(pending);
      const first = (await repo.findByEmail(pending.email))!;
      const second = (await repo.findByEmail(pending.email))!;

      first.recordSent("from-first", STARTED_AT);
      await repo.update(first);
      second.recordSent("from-second", STARTED_AT);

      await expect(repo.update(second)).rejects.toBeInstanceOf(PendingSignUpChangedError);
      const stored = await repo.findByEmail(pending.email);
      expect(stored?.lastMessageId).toBe("from-first");
      expect(stored?.version).toBe(1);
    });

    it("two verifies racing: the first stores its wrong try, the second is refused and counts nothing", async () => {
      const pending = newPendingSignUp(`racing-verifies-${name}@aku.edu`);
      await repo.create(pending);
      const first = (await repo.findByEmail(pending.email))!;
      const second = (await repo.findByEmail(pending.email))!;

      first.verify(false, STARTED_AT);
      second.verify(false, STARTED_AT);
      await repo.update(first);

      await expect(repo.update(second)).rejects.toBeInstanceOf(PendingSignUpChangedError);
      const stored = await repo.findByEmail(pending.email);
      expect(stored?.wrongTries).toBe(1);
      expect(stored?.version).toBe(1);
    });

    it("signing up again stores the new password hash and keeps the code and the expiry", async () => {
      const pending = newPendingSignUp(`restart-${name}@aku.edu`);
      await repo.create(pending);
      const loaded = (await repo.findByEmail(pending.email))!;

      loaded.restart("$argon2id$the-new-password", new Date("2027-01-01T00:00:00.000Z"));
      await repo.update(loaded);
      const stored = await repo.findByEmail(pending.email);

      expect(stored?.toProps()).toEqual({
        ...pending.toProps(),
        passwordHash: "$argon2id$the-new-password",
        version: 1,
      });
    });

    it("refuses to update a pending sign-up that is not stored", async () => {
      const pending = newPendingSignUp(`never-stored-${name}@aku.edu`);

      await expect(repo.update(pending)).rejects.toBeInstanceOf(PendingSignUpChangedError);
      expect(await repo.findByEmail(pending.email)).toBeNull();
    });

    it("deletes a pending sign-up by email, and deleting an unknown one does nothing", async () => {
      const kept = newPendingSignUp(`kept-${name}@aku.edu`);
      const removed = newPendingSignUp(`removed-${name}@aku.edu`);
      await repo.create(kept);
      await repo.create(removed);

      await repo.delete(removed.email);
      await repo.delete("nobody@aku.edu");
      await repo.delete("nul\u0000byte@aku.edu");

      expect(await repo.findByEmail(removed.email)).toBeNull();
      expect(await repo.findByEmail(kept.email)).not.toBeNull();
    });

    it("a deleted email can start a new pending sign-up", async () => {
      const pending = newPendingSignUp(`again-${name}@aku.edu`);
      await repo.create(pending);
      await repo.delete(pending.email);

      await repo.create(newPendingSignUp(pending.email));

      expect((await repo.findByEmail(pending.email))?.version).toBe(0);
    });

    it("deletes the pending sign-ups expired by now, counts them, and keeps the others", async () => {
      // Started long before every other test's sign-ups (which expire 30 days
      // after STARTED_AT), so this `now` reaches only the ones made here.
      const longAgo = new Date("2026-06-01T00:00:00.000Z");
      const expired = PendingSignUp.start({
        ...startInput(`expired-${name}@aku.edu`),
        now: longAgo,
      });
      const expiresNow = PendingSignUp.start({
        ...startInput(`expires-now-${name}@aku.edu`),
        now: new Date("2026-06-02T00:00:00.000Z"),
      });
      const waiting = PendingSignUp.start({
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
      expect(await repo.findByEmail(newPendingSignUp(`round-trip-${name}@aku.edu`).email)).not.toBeNull();
    });

    it("deleting expired pending sign-ups when none are expired deletes nothing and counts 0", async () => {
      expect(await repo.deleteExpired(new Date("2026-01-01T00:00:00.000Z"))).toBe(0);
    });
  });
}

definePendingSignUpRepositoryContract(
  "inMemoryPendingSignUpRepository",
  async () => new InMemoryPendingSignUpRepository(),
);

const MONGO_DB_NAME = "pending-sign-up-contract";
let mongoUri = "";

definePendingSignUpRepositoryContract(
  "mongoPendingSignUpRepository",
  async () => {
    mongoUri = await startMongoTestServer();
    return MongoPendingSignUpRepository.fromConfig({ mongoUri, mongoDbName: MONGO_DB_NAME });
  },
);

describe("mongoPendingSignUpRepository indexes", () => {
  afterAll(stopMongoTestServer, 60_000);

  it("has a unique email index and a TTL index on expiresAt", async () => {
    const repo = MongoPendingSignUpRepository.fromConfig({ mongoUri, mongoDbName: MONGO_DB_NAME });
    // Any call builds the indexes.
    await repo.findByEmail("index-check@aku.edu");
    const connection = await mongoose.createConnection(mongoUri, { dbName: MONGO_DB_NAME }).asPromise();
    try {
      const indexes = await connection.collection(MongoPendingSignUpRepository.collectionName).indexes();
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

definePendingSignUpRepositoryContract(
  "postgresPendingSignUpRepository",
  async () => {
    const db = await getPostgresTestDatabase();
    await clearPostgresTestDatabase();
    return new PostgresPendingSignUpRepository(db);
  },
  stopPostgresTestServer,
);

// The same contract on a real Postgres server. Opt-in: see real-postgres-test-server.ts.
definePendingSignUpRepositoryContract(
  "realPostgresPendingSignUpRepository",
  async () => new PostgresPendingSignUpRepository(await startRealPostgres()),
  stopRealPostgres,
  { skip: !REAL_POSTGRES_ENABLED },
);
