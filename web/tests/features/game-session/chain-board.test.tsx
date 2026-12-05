import type { UserEvent } from "@testing-library/user-event";
import type { FakeAnswer } from "../../support/fake-fetch.ts";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { renderApp } from "../../support/render-app.tsx";
import { asha, boardView, chainsReply, seatIn, stateReply } from "../../support/session-fixtures.ts";
import { sessionScreenReplies } from "../../support/session-replies.ts";

// Teacher-paced, so the round stays open whatever the real clock says (closing is round-closing.test.tsx).
const ROUND_1 = {
  activeRoundNumber: 1,
  activeBoard: boardView(3),
  phaseEndsAt: null,
} as const;

afterEach(() => {
  vi.unstubAllGlobals();
});

function openBoard(state: FakeAnswer = stateReply("ses_1", "K7Q2MX", [asha], "round-1:chain-mapping", ROUND_1)) {
  seatIn("ses_1", "participant", asha);
  const requests = installFakeFetch(sessionScreenReplies("round-1:chain-mapping", "participant", {
    "GET /api/v1/sessions/ses_1": state,
    "GET /api/v1/sessions/ses_1/rounds/2/chains": chainsReply(2),
  }));
  renderApp("/sessions/ses_1");
  return requests;
}

function tile(name: string | RegExp): HTMLButtonElement {
  return within(screen.getByRole("group", { name: "Board" })).getByRole("button", { name }) as HTMLButtonElement;
}

function enabledTiles(): string[] {
  return within(screen.getByRole("group", { name: "Board" }))
    .getAllByRole("button")
    .filter(b => !(b as HTMLButtonElement).disabled)
    .map(b => b.getAttribute("aria-label")!);
}

function highlighted(): string[] {
  return within(screen.getByRole("group", { name: "Board" }))
    .getAllByRole("button")
    .filter(b => b.classList.contains("near"))
    .map(b => b.getAttribute("aria-label")!);
}

function steps(): string[] {
  const list = screen.queryByRole("list", { name: "Your chain" });
  return list
    ? within(list).getAllByRole("listitem").map(li => li.textContent ?? "")
    : [];
}

async function pick(user: UserEvent, ...names: string[]) {
  for (const name of names)
    await user.click(tile(name));
}

describe("a learner builds a Concept Chain on the dealt board (react-chain-mapping 02)", () => {
  it("shows the board's display labels as buttons, all pickable before the first pick", async () => {
    openBoard();

    const board = await screen.findByRole("group", { name: "Board" });
    expect(within(board).getAllByRole("button").map(b => b.textContent)).toEqual([
      "Insulin",
      "GLUT4",
      "Glucose",
      "Liver",
      "Glycogen",
      "Glucagon",
      "Pancreas",
      "Beta cell",
      "HbA1c",
    ]);
    expect(enabledTiles()).toHaveLength(9);
    expect(tile("Insulin").getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByText("Pick at least 3 touching keywords.")).toBeTruthy();
  });

  it("after a pick, enables and highlights only the touching unpicked cards, and keeps the last pick pressable", async () => {
    openBoard();
    const user = userEvent.setup();
    await screen.findByRole("group", { name: "Board" });

    await pick(user, "Insulin");
    expect(tile("Insulin, step 1").getAttribute("aria-pressed")).toBe("true");
    expect(enabledTiles().sort()).toEqual([
      "GLUT4",
      "Glycogen",
      "Insulin, step 1",
      "Liver",
    ]);
    expect(highlighted().sort()).toEqual(["GLUT4", "Glycogen", "Liver"]);
    expect(screen.getByText("Pick a keyword touching your last one (highlighted).")).toBeTruthy();

    await pick(user, "Glycogen");
    // Insulin is in the chain: disabled although it touches Glycogen. The diagonals count.
    expect(tile("Insulin, step 1").disabled).toBe(true);
    expect(enabledTiles().sort()).toEqual([
      "Beta cell",
      "GLUT4",
      "Glucagon",
      "Glucose",
      "Glycogen, step 2",
      "HbA1c",
      "Liver",
      "Pancreas",
    ]);
    expect(highlighted()).not.toContain("Glycogen, step 2");
    // The path is drawn through the picked cards' centres.
    expect(document.querySelector("svg.overlay polyline")?.getAttribute("points")).toBe("0.5,0.5 1.5,1.5");
  });

  it("takes back the last pick when it is pressed again, and Undo and Clear the chain", async () => {
    openBoard();
    const user = userEvent.setup();
    await screen.findByRole("group", { name: "Board" });
    expect(screen.getByRole("button", { name: "Undo" })).toHaveProperty("disabled", true);

    await pick(user, "Insulin", "GLUT4", "Glucose");
    expect(steps()).toEqual(["1. Insulin", "2. GLUT4", "3. Glucose"]);
    expect(screen.queryByText("Pick at least 3 touching keywords.")).toBeNull();

    await pick(user, "Glucose, step 3");
    expect(steps()).toEqual(["1. Insulin", "2. GLUT4"]);
    expect(tile("Glucose").getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByText("Pick at least 3 touching keywords.")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(steps()).toEqual(["1. Insulin"]);

    await pick(user, "Liver", "Pancreas");
    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(steps()).toEqual([]);
    expect(enabledTiles()).toHaveLength(9);
    expect(screen.getByRole("button", { name: "Clear" })).toHaveProperty("disabled", true);
    // Focus leaves the now-disabled Clear for the board.
    expect(document.activeElement).toBe(screen.getByRole("group", { name: "Board" }));
  });

  it("asks for the board's own minimum chain length", async () => {
    openBoard(stateReply("ses_1", "K7Q2MX", [asha], "round-1:chain-mapping", {
      ...ROUND_1,
      activeBoard: boardView(5),
    }));

    expect(await screen.findByText("Pick at least 5 touching keywords.")).toBeTruthy();
  });

  it("starts the next round with an empty chain on its new board", async () => {
    let polls = 0;
    openBoard(async () => {
      polls += 1;
      return polls === 1
        ? stateReply("ses_1", "K7Q2MX", [asha], "round-1:chain-mapping", ROUND_1)
        : stateReply("ses_1", "K7Q2MX", [asha], "round-2:chain-mapping", {
            activeRoundNumber: 2,
            phaseEndsAt: null,
            activeBoard: boardView(3, [
              ["Insulin", "Kidney"],
              ["Liver", "Ketones"],
            ], "seed-r2"),
          });
    });
    const user = userEvent.setup();
    await screen.findByRole("group", { name: "Board" });
    await pick(user, "Insulin", "GLUT4");
    expect(steps()).toEqual(["1. Insulin", "2. GLUT4"]);

    expect(await screen.findByRole("heading", { name: "Round 2: build chains" }, { timeout: 3500 })).toBeTruthy();
    expect(steps()).toEqual([]);
    expect(tile("Insulin").getAttribute("aria-pressed")).toBe("false");
    expect(enabledTiles()).toHaveLength(4);
  });

  it("shows a plain message when the round has no board", async () => {
    openBoard(stateReply("ses_1", "K7Q2MX", [asha], "round-1:chain-mapping", { activeRoundNumber: 1, activeBoard: null }));

    expect(await screen.findByText("This round has no board to build on. Wait for your teacher to move on.")).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Board" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });
});
