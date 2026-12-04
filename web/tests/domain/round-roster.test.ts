import { describe, expect, it } from "vitest";
import { roundRoster } from "../../src/domain/round-roster.ts";

const asha = { participantId: "par_asha", displayName: "Asha", leftAt: null };
const bilal = { participantId: "par_bilal", displayName: "Bilal", leftAt: null };
const chen = { participantId: "par_chen", displayName: "Chen", leftAt: "2026-11-27T09:05:00.000Z" };

describe("roundRoster", () => {
  it("counts each learner's chains this round by participantId, in the state's order", () => {
    const chains = [
      { participantId: "par_bilal" },
      { participantId: "par_asha" },
      { participantId: "par_bilal" },
    ];
    expect(roundRoster([asha, bilal], chains)).toEqual([
      { participantId: "par_asha", name: "Asha", chainCount: 1 },
      { participantId: "par_bilal", name: "Bilal", chainCount: 2 },
    ]);
  });

  it("gives zero to a learner with no chain and marks a learner who left", () => {
    expect(roundRoster([asha, chen], [
      { participantId: "par_chen" },
    ])).toEqual([
      { participantId: "par_asha", name: "Asha", chainCount: 0 },
      { participantId: "par_chen", name: "Chen (left)", chainCount: 1 },
    ]);
  });

  it("is empty when no one has joined", () => {
    expect(roundRoster([], [])).toEqual([]);
  });
});
