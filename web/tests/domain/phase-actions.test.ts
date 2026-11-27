import { describe, expect, it } from "vitest";
import { ALREADY_MOVED_ON, offersExtend, phaseActionRefusal } from "../../src/domain/phase-actions.ts";
import { phaseScreen } from "../../src/domain/session-phase.ts";

describe("phase-actions: what an instructor's refused phase action means", () => {
  it.each([
    "INVALID_PHASE_TRANSITION",
    "CONCURRENT_UPDATE_CONFLICT",
    "SESSION_ALREADY_COMPLETED",
    "PHASE_HAS_NO_TIMER",
  ])("reads a 409 %s as the game having moved on", (code) => {
    expect(phaseActionRefusal({ status: 409, code })).toBe("moved-on");
  });

  it.each(["FORBIDDEN_ROLE", "PARTICIPANT_HAS_LEFT"])("reads a 403 %s as this tab holding no seat", (code) => {
    expect(phaseActionRefusal({ status: 403, code })).toBe("no-seat");
  });

  it("leaves any other refusal to its own message", () => {
    expect(phaseActionRefusal({ status: 409, code: "SOMETHING_ELSE" })).toBe("other");
    expect(phaseActionRefusal({ status: 0, code: "NETWORK_ERROR" })).toBe("other");
    expect(phaseActionRefusal({ status: 404, code: "NOT_FOUND" })).toBe("other");
  });

  it("says the game had already moved on in one sentence", () => {
    expect(ALREADY_MOVED_ON).toBe("The game had already moved on.");
  });
});

describe("phase-actions: whether \"+1 min\" is offered", () => {
  const timed = { phaseStartedAt: "2026-11-27T09:00:00.000Z", phaseEndsAt: "2026-11-27T09:05:00.000Z" };

  it("offers it to an instructor in a timed phase with a countdown, even once its time is up", () => {
    expect(offersExtend(phaseScreen("round-1:chain-mapping", "instructor"), timed)).toBe(true);
  });

  it("does not offer it in a teacher-paced phase", () => {
    expect(offersExtend(phaseScreen("round-1:chain-mapping", "instructor"), { ...timed, phaseEndsAt: null })).toBe(false);
  });

  it("does not offer it in a round summary or once the game has ended", () => {
    const noCountdown = { ...timed, phaseEndsAt: timed.phaseStartedAt };
    expect(offersExtend(phaseScreen("round-1:round-summary", "instructor"), noCountdown)).toBe(false);
    expect(offersExtend(phaseScreen("completed", "instructor"), noCountdown)).toBe(false);
  });

  it("does not offer it to a learner", () => {
    expect(offersExtend(phaseScreen("round-1:chain-mapping", "participant"), timed)).toBe(false);
  });
});
