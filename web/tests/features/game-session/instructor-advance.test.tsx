import type { FakeReply, RecordedRequest } from "../../support/fake-fetch.ts";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { renderApp } from "../../support/render-app.tsx";
import { asha, instructorResultsReplies, learnerResultsReplies, pinnedPackReplies, seatIn, stateReply, storedSeats } from "../../support/session-fixtures.ts";

const STATE = "GET /api/v1/sessions/ses_1";
const ADVANCE = "POST /api/v1/sessions/ses_1/phase";

afterEach(() => {
  vi.unstubAllGlobals();
});

function sent(requests: RecordedRequest[], key: string): RecordedRequest[] {
  return requests.filter(request => `${request.method} ${request.path}` === key);
}

function openGame(role: "instructor" | "participant", phase: string, advance?: FakeReply | (() => Promise<FakeReply>)) {
  seatIn("ses_1", role, role === "participant"
    ? asha
    : null);
  const requests = installFakeFetch({
    ...pinnedPackReplies(),
    [STATE]: stateReply("ses_1", "K7Q2MX", [asha], phase, { phaseEndsAt: null }),
    ...(advance && { [ADVANCE]: advance }),
    ...(phase === "completed" && (role === "participant"
      ? learnerResultsReplies(asha)
      : instructorResultsReplies())),
  });
  renderApp("/sessions/ses_1");
  return requests;
}

function conflict(code: string): FakeReply {
  return {
    status: 409,
    body: { code, message: "Refused.", details: null },
  };
}

describe("instructor moves the class to the next phase (react-game-setup 04)", () => {
  it("gives an instructor seat in the pretest a control bar whose button names the trial round", async () => {
    openGame("instructor", "pretest");

    const bar = await screen.findByRole("region", { name: "Game controls" });
    expect(bar.textContent).toContain("Teacher-paced");
    expect(screen.getByRole("button", { name: "Start the trial round →" })).toBeTruthy();
  });

  it("gives a learner seat no control bar", async () => {
    openGame("participant", "pretest");

    expect(await screen.findByRole("timer", { name: "Phase timer" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Game controls" })).toBeNull();
    expect(screen.queryByRole("button", { name: /→/ })).toBeNull();
  });

  it("sends the advance with the instructor's Capability Token and shows the next phase from the reply", async () => {
    const requests = openGame("instructor", "pretest", stateReply("ses_1", "K7Q2MX", [asha], "trial-orientation"));

    fireEvent.click(await screen.findByRole("button", { name: "Start the trial round →" }));

    expect(await screen.findByRole("button", { name: "Start Round 1 →" })).toBeTruthy();
    const panel = screen.getByRole("region", { name: "How to play" });
    expect(within(panel).getByText("Trial round")).toBeTruthy();
    const [advance] = sent(requests, ADVANCE);
    expect(advance?.body).toEqual({ action: "advance" });
    expect(advance?.headers.authorization).toBe("Bearer cap.instructor");
    expect(sent(requests, STATE)).toHaveLength(1);
  });

  it("disables the button while the advance is pending", async () => {
    let answer: (reply: FakeReply) => void = () => {};
    openGame("instructor", "round-1:round-summary", () => new Promise((resolve) => {
      answer = resolve;
    }));

    const button = await screen.findByRole("button", { name: "Start Round 2 · new board →" });
    fireEvent.click(button);

    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(true));
    answer(stateReply("ses_1", "K7Q2MX", [asha], "round-2:chain-mapping", { activeRoundNumber: 2 }));
    const next = await screen.findByRole("button", { name: "Start Round 2 peer review →" });
    expect((next as HTMLButtonElement).disabled).toBe(false);
  });

  it.each(["INVALID_PHASE_TRANSITION", "CONCURRENT_UPDATE_CONFLICT", "SESSION_ALREADY_COMPLETED"])("says the game had already moved on for a 409 %s and asks for the state again", async (code) => {
    const requests = openGame("instructor", "pretest", conflict(code));

    fireEvent.click(await screen.findByRole("button", { name: "Start the trial round →" }));

    expect((await screen.findByRole("alert")).textContent).toContain("The game had already moved on.");
    await waitFor(() => expect(sent(requests, STATE)).toHaveLength(2));
  });

  it("shows the no-seat screen when the server refuses the instructor's token with a 403", async () => {
    openGame("instructor", "pretest", {
      status: 403,
      body: { code: "FORBIDDEN_ROLE", message: "Instructor only.", details: null },
    });

    fireEvent.click(await screen.findByRole("button", { name: "Start the trial round →" }));

    expect(await screen.findByRole("heading", { name: "You haven't joined this game" })).toBeTruthy();
    expect(storedSeats().ses_1).toBeUndefined();
  });

  it("replaces the bar with \"Start a new game\", linking to Game Setup, once the game has ended", async () => {
    openGame("instructor", "completed");

    const link = await screen.findByRole("link", { name: "Start a new game" });
    expect(link.getAttribute("href")).toBe("/setup");
    expect(screen.queryByRole("region", { name: "Game controls" })).toBeNull();
  });

  it("shows a learner no \"Start a new game\" once the game has ended", async () => {
    openGame("participant", "completed");

    expect(await screen.findByRole("heading", { name: "Keywords you never used" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Start a new game" })).toBeNull();
  });
});
