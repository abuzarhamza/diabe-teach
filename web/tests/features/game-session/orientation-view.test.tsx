import type { PhaseIdentifier } from "../../../src/domain/session-phase.ts";
import type { FakeAnswer, RecordedRequest } from "../../support/fake-fetch.ts";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { calibrationPackDetail, packDetail, packDetailReply } from "../../support/pack-fixtures.ts";
import { renderApp } from "../../support/render-app.tsx";
import { asha, seatIn } from "../../support/session-fixtures.ts";
import { sessionScreenReplies } from "../../support/session-replies.ts";

const STATE = "GET /api/v1/sessions/ses_1";
const PINNED_PACK = "GET /api/v1/packs/diabe-teach/versions/1.0.0";

type Role = "instructor" | "participant";

afterEach(() => {
  vi.unstubAllGlobals();
});

function sent(requests: RecordedRequest[], key: string): RecordedRequest[] {
  return requests.filter(request => `${request.method} ${request.path}` === key);
}

function openGame(role: Role, phase: PhaseIdentifier, pack: FakeAnswer = packDetailReply(calibrationPackDetail())) {
  seatIn("ses_1", role, role === "participant"
    ? asha
    : null);
  const requests = installFakeFetch(sessionScreenReplies(phase, role, {
    [PINNED_PACK]: pack,
  }));
  renderApp("/sessions/ses_1");
  return requests;
}

describe("trial round: How to play from the pack (react-orientation 01)", () => {
  it.each<Role>(["participant", "instructor"])("shows a %s seat How to play with the pinned pack's board size and minimum", async (role) => {
    const requests = openGame(role, "trial-orientation");

    const panel = await screen.findByRole("region", { name: "How to play" });
    expect(await within(panel).findByText("Each round you get a 3×3 board of keywords, shuffled fresh.")).toBeTruthy();
    expect(within(panel).getByText("A chain needs at least 3 keywords.")).toBeTruthy();
    expect(within(panel).getByText("Trial round")).toBeTruthy();
    expect(screen.queryByText(/coming soon/)).toBeNull();
    expect(sent(requests, PINNED_PACK)).toHaveLength(1);
  });
});

describe("lobby: How to play while learners wait (react-orientation 01)", () => {
  it.each<Role>(["participant", "instructor"])("shows a %s seat in the pretest the same rules, tagged \"Read while you wait\"", async (role) => {
    const requests = openGame(role, "pretest");

    const panel = await screen.findByRole("region", { name: "How to play" });
    expect(await within(panel).findByText("Each round you get a 3×3 board of keywords, shuffled fresh.")).toBeTruthy();
    expect(within(panel).getByText("A chain needs at least 3 keywords.")).toBeTruthy();
    expect(within(panel).getByText("Read while you wait")).toBeTruthy();
    expect(screen.getByText("K7Q2MX")).toBeTruthy();
    expect(sent(requests, PINNED_PACK)).toHaveLength(1);
  });
});

describe("a pack that can't be read (react-orientation 01)", () => {
  it.each<PhaseIdentifier>(["trial-orientation", "pretest"])("in %s, says so in the error banner and still shows the rules that need no pack", async (phase) => {
    openGame("participant", phase, {
      status: 500,
      body: { code: "INTERNAL_ERROR", message: "Something went wrong.", details: null },
    });

    expect(await screen.findByText("The pack couldn't be read, so its board size and minimum chain length are missing.")).toBeTruthy();
    const panel = screen.getByRole("region", { name: "How to play" });
    expect(within(panel).getByText("Pick keywords that touch: sideways, up or down, or diagonally.")).toBeTruthy();
    expect(within(panel).getByText("You can't use a keyword twice.")).toBeTruthy();
    expect(within(panel).queryByText(/board of keywords/)).toBeNull();
    expect(within(panel).queryByText(/at least/)).toBeNull();
  });

  it("reads the pack again after a failure, and fills in the board size once the read succeeds", async () => {
    let reads = 0;
    const requests = openGame("participant", "trial-orientation", async () => {
      reads += 1;
      return reads === 1
        ? {
            status: 500,
            body: { code: "INTERNAL_ERROR", message: "Something went wrong.", details: null },
          }
        : packDetailReply(calibrationPackDetail());
    });

    expect(await screen.findByText("The pack couldn't be read, so its board size and minimum chain length are missing.")).toBeTruthy();
    expect(await screen.findByText("Each round you get a 3×3 board of keywords, shuffled fresh.", {}, { timeout: 3500 })).toBeTruthy();
    expect(screen.queryByText(/The pack couldn't be read/)).toBeNull();
    expect(sent(requests, PINNED_PACK)).toHaveLength(2);
  });
});

function workedExamples(): HTMLElement {
  return screen.getByRole("region", { name: "Worked examples" });
}

function example(title: string): HTMLElement {
  return within(workedExamples()).getByRole("heading", { name: title }).closest("article") as HTMLElement;
}

describe("trial round: worked examples on the calibration board (react-orientation 02)", () => {
  it.each<Role>(["participant", "instructor"])("lists the pack's examples for a %s seat with Valid or Not valid, the keywords and the story", async (role) => {
    openGame(role, "trial-orientation");

    await screen.findByRole("region", { name: "Worked examples" });
    const valid = example("Valid chain: glucose uptake");
    expect(within(valid).getByText("Valid")).toBeTruthy();
    expect(within(valid).getByText("Insulin → GLUT4 → Glucose → Glycogen")).toBeTruthy();
    expect(within(valid).getByText("Insulin brings GLUT4 to the cell surface, glucose enters the cell and is stored as glycogen.")).toBeTruthy();
    const invalid = example("Invalid chain: insulin secretion");
    expect(within(invalid).getByText("Not valid")).toBeTruthy();
    expect(within(invalid).getByText("Pancreas → Beta cell → Insulin")).toBeTruthy();
    expect(within(invalid).getByText("The pancreas holds the beta cells, which release insulin.")).toBeTruthy();
  });

  it("traces an example on the read-only calibration board with Show on board, and Hide on board clears it", async () => {
    openGame("participant", "trial-orientation");
    const user = userEvent.setup();

    await screen.findByRole("region", { name: "Worked examples" });
    const board = within(workedExamples()).getByRole("group", { name: "Calibration board" });
    const tiles = () => within(board).getAllByRole("button");
    expect(tiles().map(t => t.textContent)).toEqual([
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
    expect(tiles().every(t => (t as HTMLButtonElement).disabled)).toBe(true);
    expect(tiles().some(t => t.getAttribute("aria-pressed") === "true")).toBe(false);

    await user.click(within(example("Valid chain: glucose uptake")).getByRole("button", { name: "Show on board" }));
    expect(tiles().filter(t => t.getAttribute("aria-pressed") === "true").map(t => t.getAttribute("aria-label"))).toEqual([
      "Insulin, step 1",
      "GLUT4, step 2",
      "Glucose, step 3",
      "Glycogen, step 4",
    ]);

    await user.click(within(example("Valid chain: glucose uptake")).getByRole("button", { name: "Hide on board" }));
    expect(tiles().some(t => t.getAttribute("aria-pressed") === "true")).toBe(false);
  });

  it("shows why the invalid example is invalid, names its broken step, and names it again by the board once traced", async () => {
    openGame("instructor", "trial-orientation");
    const user = userEvent.setup();

    await screen.findByRole("region", { name: "Worked examples" });
    const invalid = example("Invalid chain: insulin secretion");
    expect(within(invalid).getByText("'Beta cell' (row 2, col 1) and 'Insulin' (row 0, col 0) do not touch, so the chain is invalid.")).toBeTruthy();
    expect(within(invalid).getByText("Step 2 → 3 doesn't touch")).toBeTruthy();
    expect(within(example("Valid chain: glucose uptake")).queryByText(/doesn't touch/)).toBeNull();
    const traceNote = within(workedExamples()).getByRole("status");
    expect(traceNote.textContent).toBe("Pick an example to see it on the board");

    await user.click(within(invalid).getByRole("button", { name: "Show on board" }));
    expect(traceNote.textContent).toBe("Showing \"Invalid chain: insulin secretion\": step 2 → 3 doesn't touch");
    const board = within(workedExamples()).getByRole("group", { name: "Calibration board" });
    expect(within(board).getAllByRole("button").filter(t => t.getAttribute("aria-pressed") === "true").map(t => t.getAttribute("aria-label"))).toEqual([
      "Insulin, step 3",
      "Pancreas, step 1",
      "Beta cell, step 2",
    ]);

    await user.click(within(example("Valid chain: glucose uptake")).getByRole("button", { name: "Show on board" }));
    expect(traceNote.textContent).toBe("Showing \"Valid chain: glucose uptake\"");
  });
});

describe("trial round: a pack with nothing to trace (react-orientation 02)", () => {
  const NOTE = "This pack has no worked examples. Try the practice board below.";

  it("says so for a pack with no Calibration Examples", async () => {
    const pack = calibrationPackDetail();
    openGame("participant", "trial-orientation", packDetailReply(calibrationPackDetail({
      adjudicationRubric: { ...pack.adjudicationRubric, calibrationExamples: [] },
    })));

    const region = await screen.findByRole("region", { name: "Worked examples" });
    expect(within(region).getByText(NOTE)).toBeTruthy();
    expect(within(region).queryByRole("group", { name: "Calibration board" })).toBeNull();
    expect(within(region).queryByRole("article")).toBeNull();
  });

  it("says so for a pack whose examples have no calibration board to be traced on", async () => {
    const rubric = {
      ...calibrationPackDetail().adjudicationRubric,
    };
    delete rubric.calibrationBoardCardIds;
    openGame("instructor", "trial-orientation", packDetailReply(calibrationPackDetail({ adjudicationRubric: rubric })));

    const region = await screen.findByRole("region", { name: "Worked examples" });
    expect(within(region).getByText(NOTE)).toBeTruthy();
    expect(within(region).queryByText("Valid chain: glucose uptake")).toBeNull();
    expect(within(region).queryByRole("button", { name: "Show on board" })).toBeNull();
  });
});

function practice(): HTMLElement {
  return screen.getByRole("region", { name: "Practice board" });
}

function practiceTiles(): HTMLButtonElement[] {
  return within(within(practice()).getByRole("group", { name: "Practice board" })).getAllByRole("button") as HTMLButtonElement[];
}

function tile(label: string): HTMLButtonElement {
  return practiceTiles().find(t => t.textContent?.endsWith(label))!;
}

function picked(): (string | null)[] {
  return practiceTiles().filter(t => t.getAttribute("aria-pressed") === "true").map(t => t.getAttribute("aria-label"));
}

// The 3 × 3 calibration board, minimum 3:
//   Insulin   GLUT4     Glucose
//   Liver     Glycogen  Glucagon
//   Pancreas  Beta cell HbA1c
describe("trial round: the practice board, on the calibration board (react-orientation 03)", () => {
  it.each<Role>(["participant", "instructor"])("for a %s seat, highlights the cards touching the last pick, disables the rest, and takes the last pick back", async (role) => {
    openGame(role, "trial-orientation");
    const user = userEvent.setup();

    await screen.findByRole("region", { name: "Practice board" });
    expect(practiceTiles().map(t => t.textContent)).toEqual([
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
    expect(practiceTiles().every(t => !t.disabled)).toBe(true);

    await user.click(tile("Insulin"));
    expect(picked()).toEqual(["Insulin, step 1"]);
    expect(practiceTiles().filter(t => t.classList.contains("near")).map(t => t.textContent)).toEqual(["GLUT4", "Liver", "Glycogen"]);
    expect(practiceTiles().filter(t => !t.disabled).map(t => t.getAttribute("aria-label"))).toEqual([
      "Insulin, step 1",
      "GLUT4",
      "Liver",
      "Glycogen",
    ]);

    await user.click(tile("Insulin"));
    expect(picked()).toEqual([]);
    expect(practiceTiles().every(t => !t.disabled)).toBe(true);
  });

  it.each<Role>(["participant", "instructor"])("for a %s seat, Undo takes back the last pick and Clear empties the chain", async (role) => {
    openGame(role, "trial-orientation");
    const user = userEvent.setup();

    const region = await screen.findByRole("region", { name: "Practice board" });
    const undo = within(region).getByRole("button", { name: "Undo" }) as HTMLButtonElement;
    const clear = within(region).getByRole("button", { name: "Clear" }) as HTMLButtonElement;
    expect(undo.disabled).toBe(true);
    expect(clear.disabled).toBe(true);

    await user.click(tile("Insulin"));
    await user.click(tile("GLUT4"));
    await user.click(tile("Glucose"));
    await user.click(undo);
    expect(picked()).toEqual(["Insulin, step 1", "GLUT4, step 2"]);

    await user.click(clear);
    expect(picked()).toEqual([]);
    expect(undo.disabled).toBe(true);
    expect(clear.disabled).toBe(true);
  });

  it.each<Role>(["participant", "instructor"])("for a %s seat, Check my chain says a 2-keyword chain is too short, then that a 3-keyword chain would pass", async (role) => {
    openGame(role, "trial-orientation");
    const user = userEvent.setup();

    const region = await screen.findByRole("region", { name: "Practice board" });
    const verdict = within(region).getByRole("status");
    expect(verdict.getAttribute("aria-live")).toBe("polite");
    expect(verdict.textContent).toBe("");

    await user.click(tile("Insulin"));
    await user.click(tile("GLUT4"));
    await user.click(within(region).getByRole("button", { name: "Check my chain" }));
    expect(verdict.textContent).toBe("Too short: a chain needs at least 3 keywords.");

    await user.click(tile("Glucose"));
    expect(verdict.textContent).toBe("");
    await user.click(within(region).getByRole("button", { name: "Check my chain" }));
    expect(verdict.textContent).toBe("This chain would pass: 3 keywords, every step touches, no repeats.");
  });

  it.each<Role>(["participant", "instructor"])("for a %s seat, a whole practice session sends nothing: only the state and the pack read are recorded", async (role) => {
    const requests = openGame(role, "trial-orientation");
    const user = userEvent.setup();

    const region = await screen.findByRole("region", { name: "Practice board" });
    await user.click(tile("Pancreas"));
    await user.click(tile("Beta cell"));
    await user.click(within(region).getByRole("button", { name: "Check my chain" }));
    await user.click(tile("Glycogen"));
    await user.click(tile("Glucose"));
    await user.click(within(region).getByRole("button", { name: "Undo" }));
    await user.click(within(region).getByRole("button", { name: "Check my chain" }));
    await user.click(within(region).getByRole("button", { name: "Clear" }));

    expect(requests.map(request => `${request.method} ${request.path}`).filter(key => key !== STATE && key !== PINNED_PACK)).toEqual([]);
    expect(sent(requests, PINNED_PACK)).toHaveLength(1);
  });
});

describe("trial round: a practice board dealt in the browser (react-orientation 03)", () => {
  it.each<Role>(["participant", "instructor"])("for a %s seat, deals a pack without a calibration board at the pack's 2 × 3 size, from its cards", async (role) => {
    const rubric = {
      ...calibrationPackDetail().adjudicationRubric,
    };
    delete rubric.calibrationBoardCardIds;
    openGame(role, "trial-orientation", packDetailReply(calibrationPackDetail({
      boardConfig: {
        rows: 2,
        cols: 3,
        minChainLength: 3,
        adjacencyRule: "chebyshev-8",
      },
      adjudicationRubric: rubric,
    })));

    await screen.findByRole("region", { name: "Practice board" });
    const board = within(practice()).getByRole("group", { name: "Practice board" });
    expect(board.style.gridTemplateRows).toBe("repeat(2, 1fr)");
    expect(board.style.gridTemplateColumns).toBe("repeat(3, 1fr)");
    const labels = practiceTiles().map(t => t.textContent);
    expect(labels).toHaveLength(6);
    expect(new Set(labels).size).toBe(6);
    for (const label of labels) {
      expect([
        "Insulin",
        "GLUT4",
        "Glucose",
        "Liver",
        "Glycogen",
        "Glucagon",
        "Pancreas",
        "Beta cell",
        "HbA1c",
      ]).toContain(label);
    }
  });

  it("says so when the pack has too few cards for its 5 × 6 board (3 cards), with no board and no Check my chain", async () => {
    openGame("participant", "trial-orientation", packDetailReply(packDetail({ id: "diabe-teach", version: "1.0.0" })));

    const region = await screen.findByRole("region", { name: "Practice board" });
    expect(within(region).getByText("This pack has too few keywords to deal a practice board.")).toBeTruthy();
    expect(within(region).queryByRole("group", { name: "Practice board" })).toBeNull();
    expect(within(region).queryByRole("button", { name: "Check my chain" })).toBeNull();
  });
});
