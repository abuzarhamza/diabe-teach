import type { PhaseIdentifier } from "../../../src/domain/session-phase.ts";
import type { FakeClock } from "../../support/fake-clock.ts";
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeClock } from "../../support/fake-clock.ts";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { renderApp } from "../../support/render-app.tsx";
import { asha, seatIn, stateReply } from "../../support/session-fixtures.ts";
import { sessionScreenReplies } from "../../support/session-replies.ts";

const STARTED = "2026-11-27T09:00:00.000Z";

let clock: FakeClock | undefined;

afterEach(() => {
  clock?.restore();
  clock = undefined;
  vi.unstubAllGlobals();
});

function openGame(role: "instructor" | "participant", phase: PhaseIdentifier, phaseEndsAt: string | null) {
  seatIn("ses_1", role, role === "participant"
    ? asha
    : null);
  installFakeFetch(sessionScreenReplies(phase, role, {
    "GET /api/v1/sessions/ses_1": stateReply("ses_1", "K7Q2MX", [asha], phase, { phaseStartedAt: STARTED, phaseEndsAt }),
  }));
  clock = installFakeClock(STARTED);
  renderApp("/sessions/ses_1");
}

describe("phase timer for everyone in the game (react-game-setup 03)", () => {
  it.each(["instructor", "participant"] as const)("counts the %s down from phaseEndsAt, turns low, then shows \"Time's up\"", async (role) => {
    openGame(role, "round-1:chain-mapping", "2026-11-27T09:00:35.000Z");

    const timer = await screen.findByRole("timer", { name: "Phase timer" });
    expect(timer.textContent).toBe("00:35");
    expect(timer.className).not.toMatch(/\blow\b/);

    clock!.advance(1);
    expect(timer.textContent).toBe("00:34");

    clock!.advance(5);
    expect(timer.textContent).toBe("00:29");
    expect(timer.className).toMatch(/\blow\b/);

    clock!.advance(29);
    expect(timer.textContent).toBe("00:00");

    clock!.advance(1);
    expect(timer.textContent).toBe("Time's up");
    expect(timer.className).toMatch(/\bover\b/);
  });

  it("shows minutes past 59 as they are", async () => {
    openGame("participant", "round-1:chain-mapping", "2026-11-27T10:30:00.000Z");

    expect((await screen.findByRole("timer", { name: "Phase timer" })).textContent).toBe("90:00");
  });

  it.each(["instructor", "participant"] as const)("shows \"Teacher-paced\" to the %s for a null deadline", async (role) => {
    openGame(role, "pretest", null);

    const timer = await screen.findByRole("timer", { name: "Phase timer" });
    expect(timer.textContent).toBe("Teacher-paced");
    clock!.advance(60);
    expect(timer.textContent).toBe("Teacher-paced");
  });

  it.each(["instructor", "participant"] as const)("shows the %s no timer in a round summary", async (role) => {
    openGame(role, "round-1:round-summary", STARTED);

    expect(await screen.findAllByText("Round 1: results")).not.toHaveLength(0);
    expect(screen.queryByRole("timer")).toBeNull();
  });
});
