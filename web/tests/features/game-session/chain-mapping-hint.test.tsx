import type { FakeClock } from "../../support/fake-clock.ts";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeClock } from "../../support/fake-clock.ts";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { renderApp } from "../../support/render-app.tsx";
import { asha, boardView, seatIn, stateReply } from "../../support/session-fixtures.ts";
import { sessionScreenReplies } from "../../support/session-replies.ts";

const DEADLINE = "2026-11-27T09:05:00.000Z";
const HINT = "Pick a keyword touching your last one (highlighted).";
const CLOSED_TEXT = "Time's up. Wait for your teacher to start peer review.";

let clock: FakeClock | undefined;

afterEach(() => {
  clock?.restore();
  clock = undefined;
  vi.unstubAllGlobals();
});

// Round 1 for Asha, closing at DEADLINE (plus the grace window), with the page clock a minute before it.
async function openRound() {
  seatIn("ses_1", "participant", asha);
  installFakeFetch(sessionScreenReplies("round-1:chain-mapping", "participant", {
    "GET /api/v1/sessions/ses_1": stateReply("ses_1", "K7Q2MX", [asha], "round-1:chain-mapping", {
      activeRoundNumber: 1,
      activeBoard: boardView(3),
      phaseStartedAt: "2026-11-27T09:00:00.000Z",
      phaseEndsAt: DEADLINE,
    }),
  }));
  clock = installFakeClock("2026-11-27T09:04:00.000Z");
  renderApp("/sessions/ses_1");
  return screen.findByRole("group", { name: "Board" });
}

describe("the keyword hint shows only while a chain can be built (react-bug-batch 03)", () => {
  it("shows the hint while the learner builds a chain in an open round", async () => {
    const board = await openRound();
    expect(screen.queryByText(HINT)).toBeNull();

    await userEvent.setup().click(within(board).getByRole("button", { name: "Insulin" }));

    expect(screen.getByText(HINT)).toBeTruthy();
  });

  it("drops the hint once the round has closed, with the chain still drawn on the board", async () => {
    const board = await openRound();
    const user = userEvent.setup();
    await user.click(within(board).getByRole("button", { name: "Insulin" }));
    await user.click(within(board).getByRole("button", { name: "GLUT4" }));

    clock!.advance(70);

    expect(screen.getByText(CLOSED_TEXT)).toBeTruthy();
    expect(within(screen.getByRole("list", { name: "Your chain" })).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.queryByText(HINT)).toBeNull();
  });
});
