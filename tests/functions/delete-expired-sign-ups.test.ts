import type { PendingSignUpRepositoryPort } from "../../src/application/ports/outbound/persistence/pending-sign-up-repository.port.js";
import { afterAll, describe, expect, it } from "vitest";
import { createDeleteExpiredSignUpsHandler } from "../../netlify/functions/accounts/delete-expired-sign-ups.js";
import { config as scheduledConfig } from "../../netlify/functions/delete-expired-sign-ups.js";
import { FakeClock } from "../../src/adapters/outbound/fake-clock.js";
import { InMemoryPasswordResetRepository } from "../../src/adapters/outbound/in-memory-password-reset-repository.js";
import { InMemoryPendingSignUpRepository } from "../../src/adapters/outbound/in-memory-pending-sign-up-repository.js";
import { MongoPendingSignUpRepository } from "../../src/adapters/outbound/mongo/mongo-pending-sign-up-repository.js";
import { PinoLogger } from "../../src/adapters/outbound/pino-logger.js";
import { PostgresPendingSignUpRepository } from "../../src/adapters/outbound/postgres/postgres-pending-sign-up-repository.js";
import { DeleteExpiredSignUpsUseCase } from "../../src/application/use-cases/delete-expired-sign-ups.use-case.js";
import { PasswordReset } from "../../src/domain/password-reset/password-reset.js";
import { PendingSignUp } from "../../src/domain/pending-sign-up/pending-sign-up.js";
import { startMongoTestServer, stopMongoTestServer } from "../integration/support/mongo-test-server.js";
import {
  clearPostgresTestDatabase,
  getPostgresTestDatabase,
  stopPostgresTestServer,
} from "../integration/support/postgres-test-server.js";
import { InMemoryLogSink } from "../support/in-memory-log-sink.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-19T03:00:00.000Z");

function pendingSignUpStarted(email: string, daysAgo: number): PendingSignUp {
  return PendingSignUp.start({
    email,
    passwordHash: "$argon2id$v=19$m=19456,t=2,p=1$c2FsdA$aGFzaA",
    code: { hash: "hmac-of-the-code", ciphertext: "v1.iv.tag.data" },
    now: new Date(NOW.getTime() - daysAgo * DAY_MS),
  });
}

/** One sign-up 31 days old, one exactly 30 days old (expires now), one 29 days old. */
async function storeThreeSignUps(repo: PendingSignUpRepositoryPort): Promise<void> {
  await repo.create(pendingSignUpStarted("old@aku.edu", 31));
  await repo.create(pendingSignUpStarted("thirty-days@aku.edu", 30));
  await repo.create(pendingSignUpStarted("recent@aku.edu", 29));
}

function capturingLogger() {
  const sink = new InMemoryLogSink();
  return {
    sink,
    logger: PinoLogger.create({ level: "debug", pretty: false, destination: sink }),
  };
}

describe("deleteExpiredSignUpsUseCase", () => {
  it("deletes the Pending Sign-ups 30 days old or older and keeps the younger ones", async () => {
    const repo = new InMemoryPendingSignUpRepository();
    await storeThreeSignUps(repo);
    const useCase = new DeleteExpiredSignUpsUseCase({
      pendingSignUpRepo: repo,
      clock: new FakeClock(NOW),
    });

    const result = await useCase.execute();

    expect(result).toEqual({ deleted: 2, deletedPasswordResets: 0 });
    expect(await repo.findByEmail("old@aku.edu")).toBeNull();
    expect(await repo.findByEmail("thirty-days@aku.edu")).toBeNull();
    expect(await repo.findByEmail("recent@aku.edu")).not.toBeNull();
  });

  it("logs only the number deleted, never an email", async () => {
    const repo = new InMemoryPendingSignUpRepository();
    await storeThreeSignUps(repo);
    const { sink, logger } = capturingLogger();

    await new DeleteExpiredSignUpsUseCase({
      pendingSignUpRepo: repo,
      clock: new FakeClock(NOW),
    }).execute(logger);

    expect(sink.lines()).toEqual([
      expect.objectContaining({ msg: "expired sign-ups deleted", count: 2 }),
    ]);
    expect(sink.raw).not.toContain("@aku.edu");
  });

  it("with nothing expired deletes nothing and logs a count of 0", async () => {
    const repo = new InMemoryPendingSignUpRepository();
    await repo.create(pendingSignUpStarted("recent@aku.edu", 1));
    const { sink, logger } = capturingLogger();

    const result = await new DeleteExpiredSignUpsUseCase({
      pendingSignUpRepo: repo,
      clock: new FakeClock(NOW),
    }).execute(logger);

    expect(result).toEqual({ deleted: 0, deletedPasswordResets: 0 });
    expect(sink.lines()).toEqual([
      expect.objectContaining({ msg: "expired sign-ups deleted", count: 0 }),
    ]);
  });
});

describe("deleteExpiredSignUpsUseCase with Password Resets (ADR-0012)", () => {
  it("also deletes the Password Resets 5 days old or older, keeps the younger ones, and logs only the count", async () => {
    const pendingSignUpRepo = new InMemoryPendingSignUpRepository();
    const passwordResetRepo = new InMemoryPasswordResetRepository();
    for (const [email, daysAgo] of [
      ["old@aku.edu", 6],
      ["five-days@aku.edu", 5],
      ["recent@aku.edu", 4],
    ] as const) {
      await passwordResetRepo.create(PasswordReset.start({
        email,
        accountId: `account-${email}`,
        codeHash: "hmac-of-the-code",
        now: new Date(NOW.getTime() - daysAgo * DAY_MS),
      }));
    }
    const { sink, logger } = capturingLogger();

    const result = await new DeleteExpiredSignUpsUseCase({
      pendingSignUpRepo,
      passwordResetRepo,
      clock: new FakeClock(NOW),
    }).execute(logger);

    expect(result).toEqual({ deleted: 0, deletedPasswordResets: 2 });
    expect(await passwordResetRepo.findByEmail("old@aku.edu")).toBeNull();
    expect(await passwordResetRepo.findByEmail("five-days@aku.edu")).toBeNull();
    expect(await passwordResetRepo.findByEmail("recent@aku.edu")).not.toBeNull();
    expect(sink.lines()).toEqual([
      expect.objectContaining({ msg: "expired sign-ups deleted", count: 0 }),
      expect.objectContaining({ msg: "expired password resets deleted", count: 2 }),
    ]);
    expect(sink.raw).not.toContain("@aku.edu");
  });
});

/** The body Netlify posts to a scheduled function. */
function scheduledInvocation(): Request {
  return new Request("http://localhost/.netlify/functions/delete-expired-sign-ups", {
    method: "POST",
    body: JSON.stringify({ next_run: "2026-12-20T00:00:00.000Z" }),
  });
}

describe("delete-expired-sign-ups scheduled function", () => {
  it("runs daily and has no HTTP route", () => {
    expect(scheduledConfig).toEqual({ schedule: "@daily" });
  });

  const stores: Array<{
    readonly name: string;
    readonly open: () => Promise<PendingSignUpRepositoryPort>;
    readonly close: () => Promise<void>;
  }> = [
    {
      name: "MongoDB",
      open: async () => MongoPendingSignUpRepository.fromConfig({
        mongoUri: await startMongoTestServer(),
        mongoDbName: "delete-expired-sign-ups",
      }),
      close: stopMongoTestServer,
    },
    {
      name: "PostgreSQL",
      open: async () => {
        const db = await getPostgresTestDatabase();
        await clearPostgresTestDatabase();
        return new PostgresPendingSignUpRepository(db);
      },
      close: stopPostgresTestServer,
    },
  ];

  describe.each(stores)("on $name", ({ open, close }) => {
    afterAll(close, 60_000);

    it("deletes the expired Pending Sign-ups, keeps the others, logs only the count, then releases the store", async () => {
      const repo = await open();
      await storeThreeSignUps(repo);
      const { sink, logger } = capturingLogger();
      let released = 0;
      const handler = createDeleteExpiredSignUpsHandler(
        {
          pendingSignUpRepo: repo,
          passwordResetRepo: undefined,
          clock: new FakeClock(NOW),
          logger,
        },
        {
          afterInvocation: async () => {
            released += 1;
          },
        },
      );

      await handler(scheduledInvocation());

      expect(await repo.findByEmail("old@aku.edu")).toBeNull();
      expect(await repo.findByEmail("thirty-days@aku.edu")).toBeNull();
      expect(await repo.findByEmail("recent@aku.edu")).not.toBeNull();
      expect(sink.lines()).toEqual([
        expect.objectContaining({ msg: "expired sign-ups deleted", count: 2 }),
      ]);
      expect(sink.raw).not.toContain("@aku.edu");
      expect(released).toBe(1);
    }, 300_000);
  });
});
