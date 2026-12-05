import type { FakeAnswer, FakeReply, RecordedRequest } from "../../support/fake-fetch.ts";
import type { Learner } from "../../support/session-fixtures.ts";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { renderApp } from "../../support/render-app.tsx";
import { asha, bilal, boardView, chainsReply, instructorVerdict, peerVote, roundStanding, seatIn, standingsReply, stateReply, submittedChain } from "../../support/session-fixtures.ts";
import { sessionScreenReplies } from "../../support/session-replies.ts";

const chen: Learner = { participantId: "par_chen", displayName: "Chen" };
const dana: Learner = { participantId: "par_dana", displayName: "Dana" };

const STATE = "GET /api/v1/sessions/ses_1";
const STANDINGS_1 = "GET /api/v1/sessions/ses_1/rounds/1/standings";
const CHAINS_1 = "GET /api/v1/sessions/ses_1/rounds/1/chains";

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
  // Changes to the summary's state, such as a legacy round with no board.
  state?: Record<string, unknown>;
}

function openSummary({ role = "participant", learner = asha, learners = [asha, bilal, chen, dana], roundNumber = 1, replies = {}, state = {} }: OpenOptions = {}) {
  seatIn("ses_1", role, role === "participant"
    ? learner
    : null);
  const requests = installFakeFetch(sessionScreenReplies(`round-${roundNumber}:round-summary`, role, {
    [STATE]: stateReply("ses_1", "K7Q2MX", learners, `round-${roundNumber}:round-summary`, {
      ...summaryOf(roundNumber),
      ...state,
    }),
    ...replies,
  }));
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

    // The teacher's table adds To check (react-round-summary 04); no chains here, so 0 for everyone.
    expect(await tableRows()).toEqual([
      "1 | Chen | 5 | 2 | 0",
      "1 | Dana | 5 | 2 | 0",
      "3 | Asha | 4 | 1 | 0",
      "— | Bilal | 0 | 0 | 0",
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

// Asha's two chains this round: one the teacher approved after the class voted, one never checked.
const ASHA_APPROVED = submittedChain("chn_1", asha, [
  { row: 0, col: 0 },
  { row: 0, col: 1 },
  { row: 0, col: 2 },
], {
  status: "approved",
  verdict: instructorVerdict(true, "Every link holds."),
  peerVotes: [
    peerVote(bilal, "approve", "Clear story"),
    peerVote(chen, "challenge", "GLUT4 needs a step"),
    peerVote(dana, "approve"),
  ],
});
const ASHA_UNCHECKED = submittedChain("chn_3", asha, [
  { row: 2, col: 0 },
  { row: 1, col: 0 },
  { row: 1, col: 1 },
], { submittedAt: "2026-11-27T09:03:00.000Z" });
const BILAL_CHAIN = submittedChain("chn_2", bilal, [
  { row: 2, col: 1 },
  { row: 2, col: 2 },
  { row: 1, col: 2 },
], { submittedAt: "2026-11-27T09:02:00.000Z" });

function myChains(): HTMLElement {
  return screen.getByRole("heading", { name: "My chains" }).closest("section") as HTMLElement;
}

function tiles(): HTMLButtonElement[] {
  return within(screen.getByRole("group", { name: "Board" })).getAllByRole("button") as HTMLButtonElement[];
}

describe("the learner's summary shows the board and their chains (react-round-summary 03)", () => {
  it("lists the learner's own chains with status, class votes, comments and the teacher's feedback, and no review controls", async () => {
    openSummary({
      replies: {
        [STANDINGS_1]: standingsReply(1, [
          roundStanding(1, asha, 3, 1),
        ]),
        [CHAINS_1]: chainsReply(1, [ASHA_APPROVED, BILAL_CHAIN, ASHA_UNCHECKED]),
      },
    });

    await screen.findByRole("heading", { name: "My chains" });
    const cards = await waitFor(() => {
      const found = within(myChains()).getAllByRole("article");
      expect(found).toHaveLength(2);
      return found;
    });
    const [approved, unchecked] = cards as [HTMLElement, HTMLElement];
    expect(within(approved).getByText("Insulin → GLUT4 → Glucose")).toBeTruthy();
    expect(within(approved).getByText("Approved")).toBeTruthy();
    expect(within(approved).getByText("Class votes: 👍 2 · ✋ 1")).toBeTruthy();
    expect(within(approved).getAllByRole("listitem").map(li => li.textContent)).toEqual([
      "Bilal: Clear story",
      "Chen: GLUT4 needs a step",
    ]);
    expect(within(approved).getByText("Teacher: Every link holds.")).toBeTruthy();
    expect(within(unchecked).getByText("Pancreas → Liver → Glycogen")).toBeTruthy();
    expect(within(unchecked).getByText("To check")).toBeTruthy();
    expect(within(unchecked).getByText("Class votes: 👍 0 · ✋ 0")).toBeTruthy();
    expect(within(myChains()).queryByText("Beta cell → HbA1c → Glucagon")).toBeNull();
    expect(screen.queryByRole("button", { name: /Approve|Challenge/ })).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("traces one of the learner's chains on the read-only board with Show on board, and Hide on board clears it", async () => {
    openSummary({
      replies: {
        [STANDINGS_1]: standingsReply(1, [
          roundStanding(1, asha, 3, 1),
        ]),
        [CHAINS_1]: chainsReply(1, [ASHA_APPROVED, BILAL_CHAIN, ASHA_UNCHECKED]),
      },
    });
    const user = userEvent.setup();

    await screen.findByRole("heading", { name: "My chains" });
    const unchecked = (await within(myChains()).findByText("Pancreas → Liver → Glycogen")).closest("article") as HTMLElement;
    expect(tiles()).toHaveLength(9);
    expect(tiles().every(t => t.disabled)).toBe(true);
    expect(tiles().some(t => t.getAttribute("aria-pressed") === "true")).toBe(false);

    await user.click(within(unchecked).getByRole("button", { name: "Show on board" }));
    expect(tiles().filter(t => t.getAttribute("aria-pressed") === "true").map(t => t.getAttribute("aria-label"))).toEqual([
      "Liver, step 2",
      "Glycogen, step 3",
      "Pancreas, step 1",
    ]);
    expect(tiles().every(t => t.disabled)).toBe(true);

    await user.click(within(unchecked).getByRole("button", { name: "Hide on board" }));
    expect(tiles().some(t => t.getAttribute("aria-pressed") === "true")).toBe(false);
  });

  it("says the learner didn't submit a chain this round when none of the round's chains is theirs", async () => {
    openSummary({
      learner: dana,
      replies: {
        [STANDINGS_1]: standingsReply(1, [
          roundStanding(1, asha, 3, 1),
        ]),
        [CHAINS_1]: chainsReply(1, [ASHA_APPROVED, BILAL_CHAIN]),
      },
    });

    await screen.findByRole("heading", { name: "My chains" });
    expect(await within(myChains()).findByText("You didn't submit a chain this round.")).toBeTruthy();
    expect(within(myChains()).queryAllByRole("article")).toHaveLength(0);
  });

  it("leaves the board out of a round that has none, and still shows the standings", async () => {
    openSummary({
      state: { activeBoard: null },
      replies: {
        [STANDINGS_1]: standingsReply(1, [
          roundStanding(1, asha, 3, 1),
        ]),
      },
    });

    expect(await tableRows()).toEqual([
      "1 | Asha (you) | 3 | 1",
      "— | Bilal | 0 | 0",
      "— | Chen | 0 | 0",
      "— | Dana | 0 | 0",
    ]);
    expect(screen.queryByRole("group", { name: "Board" })).toBeNull();
  });
});

// Chen's chain the teacher rejected: ruled, so it is not left to check.
const CHEN_REJECTED = submittedChain("chn_4", chen, [
  { row: 1, col: 1 },
  { row: 1, col: 2 },
], {
  status: "rejected",
  verdict: instructorVerdict(false, "Glycogen doesn't follow."),
  submittedAt: "2026-11-27T09:04:00.000Z",
});

describe("the teacher's summary shows the chains and what was never checked (react-round-summary 04)", () => {
  it("adds a To check column per learner and says how many chains were never checked", async () => {
    openSummary({
      role: "instructor",
      replies: {
        [STANDINGS_1]: standingsReply(1, [
          roundStanding(1, asha, 3, 1),
        ]),
        [CHAINS_1]: chainsReply(1, [
          ASHA_APPROVED,
          BILAL_CHAIN,
          ASHA_UNCHECKED,
          CHEN_REJECTED,
        ]),
      },
    });

    expect(await screen.findByText("2 chains were never checked, so they don't count.")).toBeTruthy();
    const headers = within(screen.getByRole("table", { name: "Round 1 results" })).getAllByRole("columnheader").map(h => h.textContent);
    expect(headers).toEqual([
      "#",
      "Learner",
      "Longest chain",
      "Approved chains",
      "To check",
    ]);
    expect(await tableRows()).toEqual([
      "1 | Asha | 3 | 1 | 1",
      "— | Bilal | 0 | 0 | 1",
      "— | Chen | 0 | 0 | 0",
      "— | Dana | 0 | 0 | 0",
    ]);
  });

  it("says one chain was never checked when only one was left", async () => {
    openSummary({
      role: "instructor",
      replies: {
        [STANDINGS_1]: standingsReply(1, [
          roundStanding(1, asha, 3, 1),
        ]),
        [CHAINS_1]: chainsReply(1, [ASHA_APPROVED, ASHA_UNCHECKED, CHEN_REJECTED]),
      },
    });

    expect(await screen.findByText("1 chain was never checked, so it doesn't count.")).toBeTruthy();
  });

  it("has no unchecked note when every chain was ruled", async () => {
    openSummary({
      role: "instructor",
      replies: {
        [STANDINGS_1]: standingsReply(1, [
          roundStanding(1, asha, 3, 1),
        ]),
        [CHAINS_1]: chainsReply(1, [ASHA_APPROVED, CHEN_REJECTED]),
      },
    });

    expect(await tableRows()).toEqual([
      "1 | Asha | 3 | 1 | 0",
      "— | Bilal | 0 | 0 | 0",
      "— | Chen | 0 | 0 | 0",
      "— | Dana | 0 | 0 | 0",
    ]);
    await screen.findByText("Glycogen doesn't follow.", { exact: false });
    expect(screen.queryByText(/never checked/)).toBeNull();
  });

  it("lists every chain of the round read-only with its votes and ruling, and traces one on the board", async () => {
    openSummary({
      role: "instructor",
      replies: {
        [STANDINGS_1]: standingsReply(1, [
          roundStanding(1, asha, 3, 1),
        ]),
        [CHAINS_1]: chainsReply(1, [
          CHEN_REJECTED,
          ASHA_UNCHECKED,
          BILAL_CHAIN,
          ASHA_APPROVED,
        ]),
      },
    });
    const user = userEvent.setup();

    const section = (await screen.findByRole("heading", { name: "Chains this round" })).closest("section") as HTMLElement;
    const cards = await waitFor(() => {
      const found = within(section).getAllByRole("article");
      expect(found).toHaveLength(4);
      return found;
    });
    expect(cards.map(c => within(c).getByText(/ · \d keywords$/).textContent)).toEqual([
      "Asha · 3 keywords",
      "Bilal · 3 keywords",
      "Asha · 3 keywords",
      "Chen · 2 keywords",
    ]);
    const [approved, bilals, unchecked, rejected] = cards as [HTMLElement, HTMLElement, HTMLElement, HTMLElement];
    expect(within(approved).getByText("Insulin → GLUT4 → Glucose")).toBeTruthy();
    expect(within(approved).getByText("Peer votes: 👍 2 · ✋ 1")).toBeTruthy();
    expect(within(approved).getAllByRole("listitem").map(li => li.textContent)).toEqual([
      "Bilal: 👍 Approve — Clear story",
      "Chen: ✋ Challenge — GLUT4 needs a step",
      "Dana: 👍 Approve",
    ]);
    expect(within(approved).getByText("Your ruling: Approved — Every link holds.")).toBeTruthy();
    expect(within(rejected).getByText("Your ruling: Not approved — Glycogen doesn't follow.")).toBeTruthy();
    expect(within(unchecked).getByText("To check")).toBeTruthy();
    expect(within(unchecked).queryByText(/Your ruling/)).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: /Approve|Reject/ })).toBeNull();
    expect(screen.queryByRole("group", { name: "Filter chains" })).toBeNull();

    await user.click(within(bilals).getByRole("button", { name: "Trace on board" }));
    expect(tiles().filter(t => t.getAttribute("aria-pressed") === "true").map(t => t.getAttribute("aria-label"))).toEqual([
      "Glucagon, step 3",
      "Beta cell, step 1",
      "HbA1c, step 2",
    ]);
    expect(tiles().every(t => t.disabled)).toBe(true);
    await user.click(within(bilals).getByRole("button", { name: "Hide on board" }));
    expect(tiles().some(t => t.getAttribute("aria-pressed") === "true")).toBe(false);
  });

  it.each([
    [1, "Start Round 2 · new board →"],
    [2, "Start the feedback survey →"],
  ] as const)("offers no +1 min in Round %i's summary, and Next reads %s", async (roundNumber, next) => {
    openSummary({
      role: "instructor",
      roundNumber,
      replies: {
        [`GET /api/v1/sessions/ses_1/rounds/${roundNumber}/standings`]: standingsReply(roundNumber),
      },
    });

    expect(await screen.findByRole("button", { name: next })).toBeTruthy();
    expect(screen.getByRole("button", { name: /End game/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "+1 min" })).toBeNull();
  });
});
