import type { PhaseIdentifier } from "../../../src/domain/session-phase.ts";
import type { FakeAnswer, RecordedRequest } from "../../support/fake-fetch.ts";
import type { Learner } from "../../support/session-fixtures.ts";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { renderApp } from "../../support/render-app.tsx";
import { asha, bilal, boardView, chainsReply, seatIn, stateReply, submittedChain } from "../../support/session-fixtures.ts";
import { sessionScreenReplies } from "../../support/session-replies.ts";

// Teacher-paced, so nothing here depends on the real clock.
const ROUND_1 = {
  activeRoundNumber: 1,
  activeBoard: boardView(3),
  phaseEndsAt: null,
} as const;

const CHAINS_1 = "GET /api/v1/sessions/ses_1/rounds/1/chains";

const chen: Learner = { participantId: "par_chen", displayName: "Chen", leftAt: "2026-11-27T09:05:00.000Z" };

const ASHA_CHAIN = submittedChain("chn_1", asha, [
  { row: 0, col: 0 },
  { row: 0, col: 1 },
  { row: 0, col: 2 },
], { narrativeExplanation: "Insulin opens GLUT4 to let glucose in." });

const BILAL_CHAINS = [
  submittedChain("chn_2", bilal, [
    { row: 2, col: 0 },
    { row: 1, col: 0 },
    { row: 1, col: 1 },
  ], { narrativeExplanation: "The pancreas tells the liver to store glycogen.", submittedAt: "2026-11-27T09:02:00.000Z" }),
  submittedChain("chn_3", bilal, [
    { row: 1, col: 2 },
    { row: 1, col: 1 },
    { row: 1, col: 0 },
  ], { status: "approved", submittedAt: "2026-11-27T09:03:00.000Z" }),
];

afterEach(() => {
  vi.unstubAllGlobals();
});

function openRound(learners: Learner[], replies: Record<string, FakeAnswer> = {}, phase: PhaseIdentifier = "round-1:chain-mapping") {
  seatIn("ses_1", "instructor");
  const requests = installFakeFetch(sessionScreenReplies(phase, "instructor", {
    "GET /api/v1/sessions/ses_1": stateReply("ses_1", "K7Q2MX", learners, phase, ROUND_1),
    ...replies,
  }));
  renderApp("/sessions/ses_1");
  return requests;
}

function sent(requests: RecordedRequest[], key: string): RecordedRequest[] {
  return requests.filter(r => `${r.method} ${r.path}` === key);
}

function tiles(): HTMLButtonElement[] {
  return within(screen.getByRole("group", { name: "Board" })).getAllByRole("button") as HTMLButtonElement[];
}

function chainCard(text: string): HTMLElement {
  return screen.getByText(text).closest("article") as HTMLElement;
}

describe("the teacher follows the round live (react-chain-mapping 05)", () => {
  it("shows the board read-only, with no Submit, story or rationale controls", async () => {
    openRound([asha]);

    await screen.findByRole("group", { name: "Board" });
    expect(tiles()).toHaveLength(9);
    expect(tiles().every(t => t.disabled)).toBe(true);
    expect(screen.queryByText(/coming soon/i)).toBeNull();
    expect(screen.queryByRole("button", { name: "Submit chain" })).toBeNull();
    expect(screen.queryByRole("textbox", { name: "The story of your chain" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Build a chain" })).toBeNull();
    expect(screen.queryAllByRole("textbox")).toHaveLength(0);
  });

  it("counts each learner's chains this round, and marks a learner who left", async () => {
    openRound([asha, bilal, chen], {
      [CHAINS_1]: chainsReply(1, [ASHA_CHAIN, ...BILAL_CHAINS]),
    });

    const roster = await screen.findByRole("list", { name: "Learners" });
    await waitFor(() => expect(within(roster).getAllByRole("listitem").map(li => li.textContent)).toEqual([
      "Asha1",
      "Bilal2",
      "Chen (left)0",
    ]));
  });

  it("lists every chain with its learner, labels, story and status; selecting one traces it, selecting again clears it", async () => {
    openRound([asha, bilal], {
      [CHAINS_1]: chainsReply(1, [...BILAL_CHAINS, ASHA_CHAIN]),
    });
    const user = userEvent.setup();

    await screen.findByText("Insulin → GLUT4 → Glucose");
    const list = screen.getByRole("heading", { name: "Chains this round" }).closest("section") as HTMLElement;
    const cards = within(list).getAllByRole("article");
    // Oldest first.
    expect(cards.map(c => within(c).getByText(/→/).textContent)).toEqual([
      "Insulin → GLUT4 → Glucose",
      "Pancreas → Liver → Glycogen",
      "Glucagon → Glycogen → Liver",
    ]);
    const ashas = chainCard("Insulin → GLUT4 → Glucose");
    expect(within(ashas).getByText("Asha · 3 keywords")).toBeTruthy();
    expect(within(ashas).getByText("Insulin opens GLUT4 to let glucose in.")).toBeTruthy();
    expect(within(ashas).getByText("To check")).toBeTruthy();
    expect(within(chainCard("Glucagon → Glycogen → Liver")).getByText("Approved")).toBeTruthy();
    expect(screen.getByText("Round 1 · select a chain to trace it")).toBeTruthy();

    await user.click(within(ashas).getByRole("button", { name: "Trace on board" }));
    expect(tiles().filter(t => t.getAttribute("aria-pressed") === "true").map(t => t.getAttribute("aria-label"))).toEqual([
      "Insulin, step 1",
      "GLUT4, step 2",
      "Glucose, step 3",
    ]);
    expect(tiles().every(t => t.disabled)).toBe(true);
    expect(screen.getByText("Showing Asha's chain")).toBeTruthy();

    // Another chain replaces the trace.
    const bilals = chainCard("Pancreas → Liver → Glycogen");
    await user.click(within(bilals).getByRole("button", { name: "Trace on board" }));
    expect(tiles().filter(t => t.getAttribute("aria-pressed") === "true").map(t => t.getAttribute("aria-label"))).toEqual([
      "Liver, step 2",
      "Glycogen, step 3",
      "Pancreas, step 1",
    ]);

    await user.click(within(bilals).getByRole("button", { name: "Hide on board" }));
    expect(tiles().some(t => t.getAttribute("aria-pressed") === "true")).toBe(false);
    expect(screen.getByText("Round 1 · select a chain to trace it")).toBeTruthy();
  });

  it("says when no chain is in yet", async () => {
    openRound([asha]);

    expect(await screen.findByText("No chains submitted yet this round.")).toBeTruthy();
  });

  it("polls the round's chain list with the instructor's Capability Token, round 2 included", async () => {
    const requests = openRound([asha], {
      "GET /api/v1/sessions/ses_1": stateReply("ses_1", "K7Q2MX", [asha], "round-2:chain-mapping", {
        ...ROUND_1,
        activeRoundNumber: 2,
      }),
      "GET /api/v1/sessions/ses_1/rounds/2/chains": chainsReply(2),
    });

    await waitFor(() => expect(sent(requests, "GET /api/v1/sessions/ses_1/rounds/2/chains").length).toBeGreaterThanOrEqual(2), { timeout: 3500 });
    sent(requests, "GET /api/v1/sessions/ses_1/rounds/2/chains").forEach((poll) => {
      expect(poll.headers.authorization).toBe("Bearer cap.instructor");
    });
    expect(sent(requests, CHAINS_1)).toHaveLength(0);
  });
});
