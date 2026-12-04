import type { FakeClock } from "../../support/fake-clock.ts";
import type { FakeAnswer, FakeReply, RecordedRequest } from "../../support/fake-fetch.ts";
import type { SessionStateOverrides } from "../../support/session-fixtures.ts";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeClock } from "../../support/fake-clock.ts";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { renderApp } from "../../support/render-app.tsx";
import { asha, chainsReply, instructorResultsReplies, seatIn, standingsReply, stateReply } from "../../support/session-fixtures.ts";

const STATE = "GET /api/v1/sessions/ses_1";
const EXTEND = "POST /api/v1/sessions/ses_1/phase/extend";
const END = "POST /api/v1/sessions/ses_1/end";

// A timed Round 1 that started at 09:00 and ends at 09:05.
const TIMED: SessionStateOverrides = {
  phaseStartedAt: "2026-11-27T09:00:00.000Z",
  phaseEndsAt: "2026-11-27T09:05:00.000Z",
  activeRoundNumber: 1,
};

let clock: FakeClock | null = null;

afterEach(() => {
  clock?.restore();
  clock = null;
  vi.unstubAllGlobals();
});

function sent(requests: RecordedRequest[], key: string): RecordedRequest[] {
  return requests.filter(request => `${request.method} ${request.path}` === key);
}

function openGame(phase: string, overrides: SessionStateOverrides, actions: Record<string, FakeAnswer> = {}, now = "2026-11-27T09:03:00.000Z") {
  clock = installFakeClock(now);
  seatIn("ses_1", "instructor");
  const requests = installFakeFetch({
    [STATE]: stateReply("ses_1", "K7Q2MX", [asha], phase, overrides),
    // Ending the game shows the class Results, which read the analytics and the pinned pack.
    ...instructorResultsReplies(),
    // The round summary shows the round's standings and, for the teacher, the round's chains.
    "GET /api/v1/sessions/ses_1/rounds/1/standings": standingsReply(1),
    "GET /api/v1/sessions/ses_1/rounds/1/chains": chainsReply(1),
    ...actions,
  });
  renderApp("/sessions/ses_1");
  return requests;
}

function timerText(): string | null {
  return screen.getByRole("timer", { name: "Phase timer" }).textContent;
}

describe("+1 min (react-game-setup 05)", () => {
  it("is shown in a timed Round 1 build-chains phase", async () => {
    openGame("round-1:chain-mapping", TIMED);

    expect(await screen.findByRole("button", { name: "+1 min" })).toBeTruthy();
  });

  it.each([
    [
      "a teacher-paced phase",
      "round-1:chain-mapping",
      { ...TIMED, phaseEndsAt: null },
    ],
    [
      "a round summary",
      "round-1:round-summary",
      { ...TIMED, phaseEndsAt: TIMED.phaseStartedAt },
    ],
  ] as const)("is hidden in %s", async (_name, phase, overrides) => {
    openGame(phase, overrides);

    await screen.findByRole("region", { name: "Game controls" });
    expect(screen.queryByRole("button", { name: "+1 min" })).toBeNull();
  });

  it("is hidden once the game has ended", async () => {
    openGame("completed", { ...TIMED, phaseEndsAt: TIMED.phaseStartedAt });

    await screen.findByRole("link", { name: "Start a new game" });
    expect(screen.queryByRole("button", { name: "+1 min" })).toBeNull();
  });

  it("sends 60 seconds with the instructor's Capability Token and shows the new time from the reply", async () => {
    const requests = openGame("round-1:chain-mapping", TIMED, {
      [EXTEND]: stateReply("ses_1", "K7Q2MX", [asha], "round-1:chain-mapping", { ...TIMED, phaseEndsAt: "2026-11-27T09:06:00.000Z" }),
    });

    fireEvent.click(await screen.findByRole("button", { name: "+1 min" }));

    await waitFor(() => expect(timerText()).toBe("03:00"));
    const [extend] = sent(requests, EXTEND);
    expect(extend?.body).toEqual({ seconds: 60 });
    expect(extend?.headers.authorization).toBe("Bearer cap.instructor");
    expect(sent(requests, STATE)).toHaveLength(1);
  });

  it("reopens a phase whose time had run out", async () => {
    openGame("round-1:chain-mapping", TIMED, {
      // The server extends from now (09:06), the later of the deadline and now.
      [EXTEND]: stateReply("ses_1", "K7Q2MX", [asha], "round-1:chain-mapping", { ...TIMED, phaseEndsAt: "2026-11-27T09:07:00.000Z" }),
    }, "2026-11-27T09:06:00.000Z");

    const button = await screen.findByRole("button", { name: "+1 min" });
    expect(timerText()).toBe("Time's up");
    fireEvent.click(button);

    await waitFor(() => expect(timerText()).toBe("01:00"));
  });

  it("disables every control while the extension is pending", async () => {
    let answer: (reply: FakeReply) => void = () => {};
    openGame("round-1:chain-mapping", TIMED, {
      [EXTEND]: () => new Promise((resolve) => {
        answer = resolve;
      }),
    });

    const extend = await screen.findByRole("button", { name: "+1 min" });
    fireEvent.click(extend);

    await waitFor(() => expect((extend as HTMLButtonElement).disabled).toBe(true));
    expect((screen.getByRole("button", { name: "Start Round 1 peer review →" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "End game" }) as HTMLButtonElement).disabled).toBe(true);
    answer(stateReply("ses_1", "K7Q2MX", [asha], "round-1:chain-mapping", TIMED));
    await waitFor(() => expect((extend as HTMLButtonElement).disabled).toBe(false));
  });

  it("says the game had already moved on for a 409 PHASE_HAS_NO_TIMER and asks for the state again", async () => {
    const requests = openGame("round-1:chain-mapping", TIMED, {
      [EXTEND]: {
        status: 409,
        body: { code: "PHASE_HAS_NO_TIMER", message: "No timer.", details: null },
      },
    });

    fireEvent.click(await screen.findByRole("button", { name: "+1 min" }));

    expect((await screen.findByRole("alert")).textContent).toContain("The game had already moved on.");
    await waitFor(() => expect(sent(requests, STATE)).toHaveLength(2));
  });
});

describe("end game (react-game-setup 05)", () => {
  it("only arms on the first click, sending nothing", async () => {
    const requests = openGame("round-1:chain-mapping", TIMED);

    fireEvent.click(await screen.findByRole("button", { name: "End game" }));

    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Yes, end the game" }));
    expect(screen.queryByRole("button", { name: "End game" })).toBeNull();
    expect(sent(requests, END)).toHaveLength(0);
  });

  it("can be cancelled once armed", async () => {
    const requests = openGame("round-1:chain-mapping", TIMED);

    fireEvent.click(await screen.findByRole("button", { name: "End game" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(document.activeElement).toBe(screen.getByRole("button", { name: "End game" }));
    expect(screen.queryByRole("button", { name: "Yes, end the game" })).toBeNull();
    expect(sent(requests, END)).toHaveLength(0);
  });

  it("sends the end call with no body on the second click and shows the ended game from the reply", async () => {
    const requests = openGame("round-1:chain-mapping", TIMED, {
      [END]: stateReply("ses_1", "K7Q2MX", [asha], "completed", { ...TIMED, phaseEndsAt: TIMED.phaseStartedAt }),
    });

    fireEvent.click(await screen.findByRole("button", { name: "End game" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, end the game" }));

    expect(await screen.findByRole("link", { name: "Start a new game" })).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "The class before and after" })).toBeTruthy();
    const [end] = sent(requests, END);
    expect(end?.body).toBeUndefined();
    expect(end?.headers.authorization).toBe("Bearer cap.instructor");
    expect(sent(requests, STATE)).toHaveLength(1);
  });

  it("says the game had already moved on for a 409 SESSION_ALREADY_COMPLETED and asks for the state again", async () => {
    const requests = openGame("round-1:chain-mapping", TIMED, {
      [END]: {
        status: 409,
        body: { code: "SESSION_ALREADY_COMPLETED", message: "Ended.", details: null },
      },
    });

    fireEvent.click(await screen.findByRole("button", { name: "End game" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, end the game" }));

    expect((await screen.findByRole("alert")).textContent).toContain("The game had already moved on.");
    await waitFor(() => expect(sent(requests, STATE)).toHaveLength(2));
  });
});
