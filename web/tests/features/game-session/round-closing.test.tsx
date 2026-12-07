import type { UserEvent } from "@testing-library/user-event";
import type { FakeClock } from "../../support/fake-clock.ts";
import type { FakeAnswer } from "../../support/fake-fetch.ts";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CHAIN_NETWORK_ERROR_SENTENCE } from "../../../src/domain/chain-path.ts";
import { installFakeClock } from "../../support/fake-clock.ts";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { renderApp } from "../../support/render-app.tsx";
import { asha, boardView, seatIn, stateReply, storedSeats } from "../../support/session-fixtures.ts";
import { sessionScreenReplies } from "../../support/session-replies.ts";

const STARTED = "2026-11-27T09:00:00.000Z";
const DEADLINE = "2026-11-27T09:05:00.000Z";
const CLOSED_TEXT = "Time's up. Wait for your teacher to start peer review.";

const STATE = "GET /api/v1/sessions/ses_1";
const SUBMIT_1 = "POST /api/v1/sessions/ses_1/rounds/1/chains";

let clock: FakeClock | undefined;

afterEach(() => {
  clock?.restore();
  clock = undefined;
  vi.unstubAllGlobals();
});

function round1(phaseEndsAt: string | null) {
  return stateReply("ses_1", "K7Q2MX", [asha], "round-1:chain-mapping", {
    activeRoundNumber: 1,
    activeBoard: boardView(3),
    phaseStartedAt: STARTED,
    phaseEndsAt,
  });
}

// Opens round 1 for Asha with the page clock standing at `nowIso`.
function openRound(nowIso: string, replies: Record<string, FakeAnswer>) {
  seatIn("ses_1", "participant", asha);
  installFakeFetch(sessionScreenReplies("round-1:chain-mapping", "participant", {
    [STATE]: round1(DEADLINE),
    ...replies,
  }));
  clock = installFakeClock(nowIso);
  renderApp("/sessions/ses_1");
}

function tile(name: string): HTMLButtonElement {
  return within(screen.getByRole("group", { name: "Board" })).getByRole("button", { name }) as HTMLButtonElement;
}

function button(name: string): HTMLButtonElement {
  return screen.getByRole("button", { name }) as HTMLButtonElement;
}

function story(): HTMLTextAreaElement {
  return screen.getByRole("textbox", { name: "The story of your chain" }) as HTMLTextAreaElement;
}

function steps(): string[] {
  const list = screen.queryByRole("list", { name: "Your chain" });
  return list
    ? within(list).getAllByRole("listitem").map(li => li.textContent ?? "")
    : [];
}

async function draftChain(user: UserEvent) {
  await screen.findByRole("group", { name: "Board" });
  for (const name of ["Insulin", "GLUT4", "Glucose"])
    await user.click(tile(name));
  await user.type(story(), "Insulin opens GLUT4.");
}

describe("the round closes and refusals are explained (react-chain-mapping 04)", () => {
  it("keeps Submit usable 4 s past the deadline, closes the builder at 6 s, and reopens it on an extended deadline", async () => {
    let extended = false;
    openRound(DEADLINE, {
      [STATE]: async () => extended
        ? round1("2026-11-27T09:06:00.000Z")
        : round1(DEADLINE),
    });
    const user = userEvent.setup();
    await draftChain(user);

    clock!.advance(4);
    expect(button("Submit chain").disabled).toBe(false);
    expect(screen.queryByText(CLOSED_TEXT)).toBeNull();

    clock!.advance(2);
    expect(screen.getByText(CLOSED_TEXT)).toBeTruthy();
    expect(button("Submit chain").disabled).toBe(true);
    expect(button("Undo").disabled).toBe(true);
    expect(button("Clear").disabled).toBe(true);
    expect(story().disabled).toBe(true);
    expect((screen.getByRole("textbox", { name: "How does Insulin lead to GLUT4?" }) as HTMLInputElement).disabled).toBe(true);
    const tiles = within(screen.getByRole("group", { name: "Board" })).getAllByRole("button") as HTMLButtonElement[];
    expect(tiles.every(t => t.disabled)).toBe(true);
    // The draft stays on screen.
    expect(steps()).toEqual(["1. Insulin", "2. GLUT4", "3. Glucose"]);

    // The teacher's "+1 min" arrives with the next state poll.
    extended = true;
    await waitFor(() => expect(screen.queryByText(CLOSED_TEXT)).toBeNull(), { timeout: 3500 });
    expect(button("Submit chain").disabled).toBe(false);
    expect(tile("Glucose, step 3").disabled).toBe(false);
    expect(story().value).toBe("Insulin opens GLUT4.");
  });

  it.each([
    [
      "409 PHASE_CLOSED_FOR_SUBMISSIONS",
      {
        status: 409,
        body: { code: "PHASE_CLOSED_FOR_SUBMISSIONS", message: "closed", details: null },
      },
      "The round has closed.",
    ],
    [
      "409 CHAIN_ALREADY_SUBMITTED",
      {
        status: 409,
        body: { code: "CHAIN_ALREADY_SUBMITTED", message: "dup", details: null },
      },
      "You've already submitted this chain.",
    ],
    [
      "403 PARTICIPANT_HAS_LEFT",
      {
        status: 403,
        body: { code: "PARTICIPANT_HAS_LEFT", message: "left", details: null },
      },
      "You've left this game.",
    ],
    [
      "422 CHAIN_TOPOLOGY_INVALID",
      {
        status: 422,
        body: {
          code: "CHAIN_TOPOLOGY_INVALID",
          message: "bad",
          details: { reason: "Step 3 does not touch step 2." },
        },
      },
      "Step 3 does not touch step 2.",
    ],
    [
      "409 CONCURRENT_UPDATE_CONFLICT",
      {
        status: 409,
        body: { code: "CONCURRENT_UPDATE_CONFLICT", message: "busy", details: null },
      },
      "Try again.",
    ],
    ["a network failure", "network-error", CHAIN_NETWORK_ERROR_SENTENCE],
  ] as const)("explains %s in the banner, with focus on it and the draft kept", async (_name, reply, sentence) => {
    openRound("2026-11-27T09:01:00.000Z", { [SUBMIT_1]: reply as FakeAnswer });
    const user = userEvent.setup();
    await draftChain(user);
    await user.type(screen.getByRole("textbox", { name: "How does GLUT4 lead to Glucose?" }), "lets it in");

    await user.click(button("Submit chain"));

    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain(sentence);
    expect(document.activeElement).toBe(banner);
    expect(steps()).toEqual(["1. Insulin", "2. GLUT4", "3. Glucose"]);
    expect(story().value).toBe("Insulin opens GLUT4.");
    expect((screen.getByRole("textbox", { name: "How does GLUT4 lead to Glucose?" }) as HTMLInputElement).value).toBe("lets it in");
  });

  it("shows the no-seat screen for a 403 FORBIDDEN_ROLE", async () => {
    openRound("2026-11-27T09:01:00.000Z", {
      [SUBMIT_1]: {
        status: 403,
        body: { code: "FORBIDDEN_ROLE", message: "Participant only.", details: null },
      },
    });
    const user = userEvent.setup();
    await draftChain(user);

    await user.click(button("Submit chain"));

    expect(await screen.findByRole("heading", { name: "You haven't joined this game" })).toBeTruthy();
    expect(storedSeats().ses_1).toBeUndefined();
  });
});
