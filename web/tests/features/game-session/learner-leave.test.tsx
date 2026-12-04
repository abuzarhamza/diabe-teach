import type { FakeAnswer, RecordedRequest } from "../../support/fake-fetch.ts";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { renderApp } from "../../support/render-app.tsx";
import { asha, instructorResultsReplies, learnerResultsReplies, pinnedPackReplies, seatIn, stateReply, storedSeats } from "../../support/session-fixtures.ts";

const STATE = "GET /api/v1/sessions/ses_1";
const LEAVE = "POST /api/v1/sessions/ses_1/leave";

afterEach(() => {
  vi.unstubAllGlobals();
});

function sent(requests: RecordedRequest[], key: string): RecordedRequest[] {
  return requests.filter(request => `${request.method} ${request.path}` === key);
}

function openGame(role: "instructor" | "participant", phase: string, actions: Record<string, FakeAnswer> = {}) {
  seatIn("ses_1", role, role === "participant"
    ? asha
    : null);
  const requests = installFakeFetch({
    ...pinnedPackReplies(),
    [STATE]: stateReply("ses_1", "K7Q2MX", [asha], phase, {
      activeRoundNumber: phase.startsWith("round-1")
        ? 1
        : null,
    }),
    ...actions,
  });
  const { router } = renderApp("/sessions/ses_1");
  return { requests, router };
}

describe("leave game (react-game-setup 06)", () => {
  it.each(["pretest", "round-1:chain-mapping"])("is offered to a learner in %s", async (phase) => {
    openGame("participant", phase);

    expect(await screen.findByRole("button", { name: "Leave game" })).toBeTruthy();
  });

  it("is not offered to a learner once the game has ended", async () => {
    openGame("participant", "completed", learnerResultsReplies(asha));

    await screen.findByRole("heading", { name: "Keywords you never used" });
    expect(screen.queryByRole("button", { name: "Leave game" })).toBeNull();
  });

  it.each(["pretest", "round-1:chain-mapping", "completed"])("is never offered to the instructor (%s)", async (phase) => {
    openGame("instructor", phase, phase === "completed"
      ? instructorResultsReplies()
      : {});

    await screen.findByTitle(/^Step /);
    expect(screen.queryByRole("button", { name: "Leave game" })).toBeNull();
  });

  it("only arms on the first click, sending nothing", async () => {
    const { requests } = openGame("participant", "pretest");

    fireEvent.click(await screen.findByRole("button", { name: "Leave game" }));

    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Yes, leave the game" }));
    expect(sent(requests, LEAVE)).toHaveLength(0);
  });

  it("sends the leave call with the learner's token on the second click, forgets the seat and lands on /login", async () => {
    const { requests, router } = openGame("participant", "round-1:chain-mapping", {
      [LEAVE]: stateReply("ses_1", "K7Q2MX", [
        { ...asha, leftAt: "2026-11-27T09:05:00.000Z" },
      ], "round-1:chain-mapping"),
    });

    fireEvent.click(await screen.findByRole("button", { name: "Leave game" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, leave the game" }));

    expect(await screen.findByRole("form", { name: "Join a game" })).toBeTruthy();
    expect(router.state.location.pathname).toBe("/login");
    const [leave] = sent(requests, LEAVE);
    expect(leave?.body).toBeUndefined();
    expect(leave?.headers.authorization).toBe("Bearer cap.par_asha");
    expect(storedSeats().ses_1).toBeUndefined();
  });

  it("shows a plain error when leaving fails, and keeps the learner in the game", async () => {
    const { router } = openGame("participant", "pretest", {
      [LEAVE]: {
        status: 409,
        body: { code: "CONCURRENT_UPDATE_CONFLICT", message: "Try again.", details: null },
      },
    });

    fireEvent.click(await screen.findByRole("button", { name: "Leave game" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, leave the game" }));

    expect((await screen.findByRole("alert")).textContent).toContain("You couldn't leave the game. Please try again.");
    expect(router.state.location.pathname).toBe("/sessions/ses_1");
    expect(storedSeats().ses_1).toBeDefined();
    await waitFor(() => expect((screen.getByRole("button", { name: "Leave game" }) as HTMLButtonElement).disabled).toBe(false));
    expect(screen.getByRole("heading", { name: /You're in, Asha!/ })).toBeTruthy();
  });
});
