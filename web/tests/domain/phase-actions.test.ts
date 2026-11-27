import { describe, expect, it } from "vitest";
import { ALREADY_MOVED_ON, phaseActionRefusal } from "../../src/domain/phase-actions.ts";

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
