import type { PendingSignUpRepositoryPort } from "../../src/application/ports/outbound/persistence/pending-sign-up-repository.port.js";
import { describe, expect, it } from "vitest";
import { FakeClock } from "../../src/adapters/outbound/fake-clock.js";
import { InMemoryPendingSignUpRepository } from "../../src/adapters/outbound/in-memory-pending-sign-up-repository.js";
import { PinoLogger } from "../../src/adapters/outbound/pino-logger.js";
import { DeleteExpiredSignUpsUseCase } from "../../src/application/use-cases/delete-expired-sign-ups.use-case.js";
import { PendingSignUp } from "../../src/domain/pending-sign-up/pending-sign-up.js";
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

    expect(result).toEqual({ deleted: 2 });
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

    expect(result).toEqual({ deleted: 0 });
    expect(sink.lines()).toEqual([
      expect.objectContaining({ msg: "expired sign-ups deleted", count: 0 }),
    ]);
  });
});
