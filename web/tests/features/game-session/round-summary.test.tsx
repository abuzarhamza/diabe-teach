import type { FakeAnswer, FakeReply, RecordedRequest } from "../../support/fake-fetch.ts";
import type { Learner } from "../../support/session-fixtures.ts";
import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { renderApp } from "../../support/render-app.tsx";
import { asha, bilal, boardView, roundStanding, seatIn, standingsReply, stateReply } from "../../support/session-fixtures.ts";

const chen: Learner = { participantId: "par_chen", displayName: "Chen" };
const dana: Learner = { participantId: "par_dana", displayName: "Dana" };

const STATE = "GET /api/v1/sessions/ses_1";
const STANDINGS_1 = "GET /api/v1/sessions/ses_1/rounds/1/standings";

// The round summary has no deadline: phaseEndsAt equals phaseStartedAt.
function summaryOf(roundNumber: 1 | 2) {
  return {
    activeRoundNumber: roundNumber,
    activeBoard: boardView(3),
    phaseStartedAt: "2026-11-27T09:30:00.000Z",
    phaseEndsAt: "2026-11-27T09:30:00.000Z",
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

interface OpenOptions {
  role?: "instructor" | "participant";
  learner?: Learner | null;
  learners?: Learner[];
  roundNumber?: 1 | 2;
  replies?: Record<string, FakeAnswer>;
}

function openSummary({ role = "participant", learner = asha, learners = [asha, bilal, chen, dana], roundNumber = 1, replies = {} }: OpenOptions = {}) {
  seatIn("ses_1", role, role === "participant"
    ? learner
    : null);
  const requests = installFakeFetch({
    [STATE]: stateReply("ses_1", "K7Q2MX", learners, `round-${roundNumber}:round-summary`, summaryOf(roundNumber)),
    ...replies,
  });
  renderApp("/sessions/ses_1");
  return requests;
}

function sent(requests: RecordedRequest[], key: string): RecordedRequest[] {
  return requests.filter(r => `${r.method} ${r.path}` === key);
}

// The standings table's body rows, each as its cells' text joined by " | ".
async function tableRows(caption = "Round 1 results"): Promise<string[]> {
  const table = await screen.findByRole("table", { name: caption });
  const [, ...rows] = within(table).getAllByRole("row");
  return rows.map(row => within(row).getAllByRole("cell").map(c => c.textContent).join(" | "));
}

describe("everyone sees the round's standings (react-round-summary 02)", () => {
  it("shows the learner every classmate: ranked rows in shared-rank order, then unranked learners in join order", async () => {
    openSummary({
      learner: bilal,
      replies: {
        [STANDINGS_1]: standingsReply(1, [
          roundStanding(1, chen, 5, 2),
          roundStanding(2, dana, 5, 2),
          roundStanding(3, asha, 4, 1),
        ]),
      },
    });

    expect(await tableRows()).toEqual([
      "1 | Chen | 5 | 2",
      "1 | Dana | 5 | 2",
      "3 | Asha | 4 | 1",
      "— | Bilal (you) | 0 | 0",
    ]);
    expect(screen.queryByText(/coming soon/i)).toBeNull();
    const headers = within(screen.getByRole("table", { name: "Round 1 results" })).getAllByRole("columnheader").map(h => h.textContent);
    expect(headers).toEqual([
      "#",
      "Learner",
      "Longest chain",
      "Approved chains",
    ]);
    expect(screen.getByText("Ranked by longest approved chain, then number of approved chains.")).toBeTruthy();
  });

  it.each([
    ["unranked", bilal, "— | Bilal (you) | 0 | 0"],
    ["ranked", dana, "1 | Dana (you) | 5 | 2"],
  ])("marks the learner's own row as current when %s", async (_case, learner, ownRow) => {
    openSummary({
      learner,
      replies: {
        [STANDINGS_1]: standingsReply(1, [
          roundStanding(1, chen, 5, 2),
          roundStanding(2, dana, 5, 2),
        ]),
      },
    });

    const table = await screen.findByRole("table", { name: "Round 1 results" });
    const current = within(table).getAllByRole("row").filter(r => r.getAttribute("aria-current") === "true");
    expect(current.map(r => within(r).getAllByRole("cell").map(c => c.textContent).join(" | "))).toEqual([ownRow]);
  });

  it.each([
    [
      "one learner at rank 1",
      [
        roundStanding(1, chen, 5, 2),
        roundStanding(2, asha, 5, 1),
      ],
      "Round 1 winner: Chen",
    ],
    [
      "learners sharing rank 1",
      [
        roundStanding(1, chen, 5, 2),
        roundStanding(2, asha, 5, 2),
      ],
      "Round 1: Chen and Asha tie",
    ],
    ["no approved chains", [], "No approved chains this round, so there's no winner"],
  ])("puts the winner line above the table: %s", async (_case, standings, line) => {
    openSummary({
      replies: {
        [STANDINGS_1]: standingsReply(1, standings),
      },
    });

    const winner = await screen.findByText(line);
    const table = screen.getByRole("table", { name: "Round 1 results" });
    expect(winner.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("shows the teacher the same winner line and table, with no row marked as theirs", async () => {
    openSummary({
      role: "instructor",
      replies: {
        [STANDINGS_1]: standingsReply(1, [
          roundStanding(1, chen, 5, 2),
          roundStanding(2, dana, 5, 2),
          roundStanding(3, asha, 4, 1),
        ]),
      },
    });

    expect(await tableRows()).toEqual([
      "1 | Chen | 5 | 2",
      "1 | Dana | 5 | 2",
      "3 | Asha | 4 | 1",
      "— | Bilal | 0 | 0",
    ]);
    expect(screen.getByText("Round 1: Chen and Dana tie")).toBeTruthy();
    expect(screen.queryByText(/\(you\)/)).toBeNull();
    const table = screen.getByRole("table", { name: "Round 1 results" });
    expect(within(table).getAllByRole("row").some(r => r.hasAttribute("aria-current"))).toBe(false);
  });
});

describe("the standings request (react-round-summary 02)", () => {
  it("asks for Round 2's standings in Round 2's summary with the seat's token, and polls them", { timeout: 8000 }, async () => {
    let calls = 0;
    const requests = openSummary({
      roundNumber: 2,
      replies: {
        "GET /api/v1/sessions/ses_1/rounds/2/standings": async (): Promise<FakeReply> => {
          calls += 1;
          return calls === 1
            ? standingsReply(2, [
                roundStanding(1, chen, 4, 1),
              ])
            : standingsReply(2, [
                roundStanding(1, bilal, 6, 1),
                roundStanding(2, chen, 4, 1),
              ]);
        },
      },
    });

    expect(await screen.findByText("Round 2 winner: Chen")).toBeTruthy();
    expect(await screen.findByText("Round 2 winner: Bilal", {}, { timeout: 4000 })).toBeTruthy();
    expect(await tableRows("Round 2 results")).toEqual([
      "1 | Bilal | 6 | 1",
      "2 | Chen | 4 | 1",
      "— | Asha (you) | 0 | 0",
      "— | Dana | 0 | 0",
    ]);
    const polls = sent(requests, "GET /api/v1/sessions/ses_1/rounds/2/standings");
    expect(polls.length).toBeGreaterThanOrEqual(2);
    polls.forEach(poll => expect(poll.headers.authorization).toBe("Bearer cap.par_asha"));
  });

  it("shows a failed read in the banner and tries again on the next poll", { timeout: 8000 }, async () => {
    let calls = 0;
    openSummary({
      replies: {
        [STANDINGS_1]: async (): Promise<FakeReply> => {
          calls += 1;
          return calls === 1
            ? {
                status: 500,
                body: { code: "INTERNAL_ERROR", message: "Something went wrong.", details: null },
              }
            : standingsReply(1, [
                roundStanding(1, chen, 4, 1),
              ]);
        },
      },
    });

    expect(await screen.findByText("The standings couldn't be read just now. Trying again in a few seconds.")).toBeTruthy();
    expect(await screen.findByText("Round 1 winner: Chen", {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.queryByText("The standings couldn't be read just now. Trying again in a few seconds.")).toBeNull();
  });

  it("shows the no-seat screen on a 403 FORBIDDEN_ROLE", async () => {
    openSummary({
      replies: {
        [STANDINGS_1]: {
          status: 403,
          body: { code: "FORBIDDEN_ROLE", message: "The token belongs to another session.", details: null },
        },
      },
    });

    expect(await screen.findByRole("heading", { name: "You haven't joined this game" })).toBeTruthy();
    await waitFor(() => expect(sessionStorage.getItem("cc-session-seats-v1")).toBe("{}"));
  });
});
