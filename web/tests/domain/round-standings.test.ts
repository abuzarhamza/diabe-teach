import { describe, expect, it } from "vitest";
import { standingsTable, toCheckCounts, winnerLine } from "../../src/domain/round-standings.ts";

const asha = { participantId: "par_asha", displayName: "Asha", leftAt: null };
const bilal = { participantId: "par_bilal", displayName: "Bilal", leftAt: null };
const chen = { participantId: "par_chen", displayName: "Chen", leftAt: null };
const dana = { participantId: "par_dana", displayName: "Dana", leftAt: null };

// A docs/api/openapi.yaml PlayerRoundStanding; `rank` is the server's own (consecutive) rank.
function standing(rank: number, learner: { participantId: string; displayName: string }, longest: number, approved: number) {
  return {
    rank,
    participantId: learner.participantId,
    displayName: learner.displayName,
    longestValidChainLength: longest,
    totalValidChainsCount: approved,
    approvedChainIds: [],
  };
}

// Each row as "rank name longest/approved", "—" for no rank.
function lines(rows: ReturnType<typeof standingsTable>): string[] {
  return rows.map(r => `${r.rank ?? "—"} ${r.name} ${r.longest}/${r.approved}`);
}

describe("standingsTable: shared ranks", () => {
  it("gives learners equal on longest chain and approved count the rank of the first of them (1, 1, 3)", () => {
    const standings = [
      standing(1, bilal, 5, 2),
      standing(2, asha, 5, 2),
      standing(3, chen, 4, 3),
    ];
    expect(lines(standingsTable(standings, [asha, bilal, chen]))).toEqual([
      "1 Bilal 5/2",
      "1 Asha 5/2",
      "3 Chen 4/3",
    ]);
  });

  it("shares rank 1 three ways and gives the next learner rank 4", () => {
    const standings = [
      standing(1, asha, 4, 1),
      standing(2, bilal, 4, 1),
      standing(3, chen, 4, 1),
      standing(4, dana, 3, 2),
    ];
    expect(lines(standingsTable(standings, [asha, bilal, chen, dana]))).toEqual([
      "1 Asha 4/1",
      "1 Bilal 4/1",
      "1 Chen 4/1",
      "4 Dana 3/2",
    ]);
  });
});

describe("standingsTable: every learner, by name", () => {
  it("lists every other learner in the state after the ranked ones, in join order, with no rank and 0 / 0", () => {
    const standings = [
      standing(1, chen, 4, 1),
    ];
    expect(lines(standingsTable(standings, [dana, asha, chen, bilal]))).toEqual([
      "1 Chen 4/1",
      "— Dana 0/0",
      "— Asha 0/0",
      "— Bilal 0/0",
    ]);
  });

  it("names each row from the state, marks learners who left, and uses the standing's name only for a learner missing from the state", () => {
    const erin = { participantId: "par_erin", displayName: "Erin", leftAt: null };
    const standings = [
      standing(1, { participantId: "par_chen", displayName: "Chen (old name)" }, 5, 1),
      standing(2, erin, 4, 1),
    ];
    const chenLeft = { ...chen, leftAt: "2026-11-27T09:05:00.000Z" };
    const danaLeft = { ...dana, leftAt: "2026-11-27T09:06:00.000Z" };
    expect(lines(standingsTable(standings, [asha, chenLeft, danaLeft]))).toEqual([
      "1 Chen (left) 5/1",
      "2 Erin 4/1",
      "— Asha 0/0",
      "— Dana (left) 0/0",
    ]);
  });
});

describe("winnerLine", () => {
  it("names the one learner at rank 1", () => {
    const rows = standingsTable([
      standing(1, bilal, 5, 1),
      standing(2, asha, 4, 3),
    ], [asha, bilal]);
    expect(winnerLine(1, rows)).toBe("Round 1 winner: Bilal");
  });

  it("names a tie when several learners share rank 1", () => {
    const two = standingsTable([
      standing(1, asha, 5, 2),
      standing(2, bilal, 5, 2),
      standing(3, chen, 3, 1),
    ], [asha, bilal, chen]);
    expect(winnerLine(2, two)).toBe("Round 2: Asha and Bilal tie");
    const three = standingsTable([
      standing(1, asha, 5, 2),
      standing(2, bilal, 5, 2),
      standing(3, chen, 5, 2),
    ], [asha, bilal, chen]);
    expect(winnerLine(1, three)).toBe("Round 1: Asha, Bilal and Chen tie");
  });

  it("says there is no winner when nobody has an approved chain, even with learners in the table", () => {
    expect(winnerLine(1, standingsTable([], [asha, bilal]))).toBe("No approved chains this round, so there's no winner");
  });
});

describe("toCheckCounts", () => {
  it("counts each learner's chains still pending review and not locked by a ruling", () => {
    const locked = { isLocked: true };
    const chains = [
      { participantId: "par_asha", status: "pending-review" as const, verdict: null },
      { participantId: "par_asha", status: "pending-review" as const, verdict: null },
      { participantId: "par_asha", status: "approved" as const, verdict: locked },
      { participantId: "par_bilal", status: "rejected" as const, verdict: locked },
      { participantId: "par_bilal", status: "pending-review" as const, verdict: locked },
      {
        participantId: "par_chen",
        status: "pending-review" as const,
        verdict: { isLocked: false },
      },
    ];
    expect(toCheckCounts(chains)).toEqual(new Map([
      ["par_asha", 2],
      ["par_chen", 1],
    ]));
  });
});
