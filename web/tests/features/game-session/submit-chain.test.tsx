import type { UserEvent } from "@testing-library/user-event";
import type { FakeAnswer, RecordedRequest } from "../../support/fake-fetch.ts";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { renderApp } from "../../support/render-app.tsx";
import { asha, boardView, chainsReply, seatIn, stateReply, submittedChain } from "../../support/session-fixtures.ts";
import { sessionScreenReplies } from "../../support/session-replies.ts";

// Teacher-paced, so the round stays open whatever the real clock says (closing is round-closing.test.tsx).
const ROUND_1 = {
  activeRoundNumber: 1,
  activeBoard: boardView(3),
  phaseEndsAt: null,
} as const;

const CHAINS_1 = "GET /api/v1/sessions/ses_1/rounds/1/chains";
const SUBMIT_1 = "POST /api/v1/sessions/ses_1/rounds/1/chains";

afterEach(() => {
  vi.unstubAllGlobals();
});

function openRound(replies: Record<string, FakeAnswer> = {}) {
  seatIn("ses_1", "participant", asha);
  const requests = installFakeFetch(sessionScreenReplies("round-1:chain-mapping", "participant", {
    "GET /api/v1/sessions/ses_1": stateReply("ses_1", "K7Q2MX", [asha], "round-1:chain-mapping", ROUND_1),
    ...replies,
  }));
  renderApp("/sessions/ses_1");
  return requests;
}

function sent(requests: RecordedRequest[], key: string): RecordedRequest[] {
  return requests.filter(r => `${r.method} ${r.path}` === key);
}

function tile(name: string): HTMLElement {
  return within(screen.getByRole("group", { name: "Board" })).getByRole("button", { name });
}

async function pick(user: UserEvent, ...names: string[]) {
  for (const name of names)
    await user.click(tile(name));
}

function submitButton(): HTMLButtonElement {
  return screen.getByRole("button", { name: "Submit chain" }) as HTMLButtonElement;
}

function story(): HTMLElement {
  return screen.getByRole("textbox", { name: "The story of your chain" });
}

function steps(): string[] {
  const list = screen.queryByRole("list", { name: "Your chain" });
  return list
    ? within(list).getAllByRole("listitem").map(li => li.textContent ?? "")
    : [];
}

describe("a learner submits a Concept Chain and sees My chains (react-chain-mapping 03)", () => {
  it("keeps Submit disabled below the minimum, with a blank story, and for a chain already submitted either way", async () => {
    openRound({
      [CHAINS_1]: chainsReply(1, [
        submittedChain("chn_1", asha, [
          { row: 0, col: 2 },
          { row: 0, col: 1 },
          { row: 0, col: 0 },
        ]),
      ]),
    });
    const user = userEvent.setup();
    await screen.findByText("Glucose → GLUT4 → Insulin");

    await pick(user, "Insulin", "GLUT4");
    await user.type(story(), "Insulin opens GLUT4.");
    expect(submitButton().disabled).toBe(true);
    expect(screen.getByText("Pick at least 3 touching keywords.")).toBeTruthy();

    await pick(user, "Glucose");
    // The same cells as chn_1, reversed.
    expect(submitButton().disabled).toBe(true);
    expect(screen.getByText("You've already submitted this chain.")).toBeTruthy();

    await pick(user, "Glucose, step 3", "Glycogen");
    expect(submitButton().disabled).toBe(false);

    await user.clear(story());
    await user.type(story(), "   ");
    expect(submitButton().disabled).toBe(true);
    expect(screen.getByText("Add the story to submit.")).toBeTruthy();
  });

  it("sends the path and trimmed story with the learner's token to the active round, and no rationales when all are blank", async () => {
    const requests = openRound({
      [SUBMIT_1]: {
        status: 201,
        body: {
          chain: submittedChain("chn_1", asha, []),
        },
      },
    });
    const user = userEvent.setup();
    await screen.findByRole("group", { name: "Board" });

    await pick(user, "Insulin", "GLUT4", "Glucose");
    expect(screen.getByRole("textbox", { name: "How does Insulin lead to GLUT4?" })).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "How does GLUT4 lead to Glucose?" })).toBeTruthy();
    await user.type(story(), "  Insulin opens GLUT4 to let glucose in.  ");
    await user.click(submitButton());

    await waitFor(() => expect(sent(requests, SUBMIT_1)).toHaveLength(1));
    const [submit] = sent(requests, SUBMIT_1);
    expect(submit!.headers.authorization).toBe("Bearer cap.par_asha");
    expect(submit!.body).toEqual({
      path: [
        { row: 0, col: 0 },
        { row: 0, col: 1 },
        { row: 0, col: 2 },
      ],
      narrativeExplanation: "Insulin opens GLUT4 to let glucose in.",
    });
  });

  it("sends every link's rationale, blanks as \"\", once one is filled, to round 2's path", async () => {
    const requests = openRound({
      "GET /api/v1/sessions/ses_1": stateReply("ses_1", "K7Q2MX", [asha], "round-2:chain-mapping", {
        activeRoundNumber: 2,
        phaseEndsAt: null,
        activeBoard: boardView(3, undefined, "seed-r2"),
      }),
      "GET /api/v1/sessions/ses_1/rounds/2/chains": chainsReply(2),
      "POST /api/v1/sessions/ses_1/rounds/2/chains": {
        status: 201,
        body: {
          chain: submittedChain("chn_2", asha, [], { roundNumber: 2 }),
        },
      },
    });
    const user = userEvent.setup();
    await screen.findByRole("group", { name: "Board" });

    await pick(user, "Liver", "Glycogen", "Glucagon");
    await user.type(screen.getByRole("textbox", { name: "How does Glycogen lead to Glucagon?" }), " glucagon breaks it down ");
    await user.type(story(), "The liver stores glycogen.");
    await user.click(submitButton());

    await waitFor(() => expect(sent(requests, "POST /api/v1/sessions/ses_1/rounds/2/chains")).toHaveLength(1));
    expect(sent(requests, SUBMIT_1)).toHaveLength(0);
    expect(sent(requests, "POST /api/v1/sessions/ses_1/rounds/2/chains")[0]!.body).toEqual({
      path: [
        { row: 1, col: 0 },
        { row: 1, col: 1 },
        { row: 1, col: 2 },
      ],
      narrativeExplanation: "The liver stores glycogen.",
      stepRationales: ["", "glucagon breaks it down"],
    });
  });

  it("after the 201 clears the builder, says so, puts focus on the board and asks for the chain list again", async () => {
    const requests = openRound({
      [SUBMIT_1]: {
        status: 201,
        body: {
          chain: submittedChain("chn_1", asha, []),
        },
      },
    });
    const user = userEvent.setup();
    await screen.findByRole("group", { name: "Board" });
    await waitFor(() => expect(sent(requests, CHAINS_1)).toHaveLength(1));

    await pick(user, "Insulin", "GLUT4", "Glucose");
    await user.type(screen.getByRole("textbox", { name: "How does Insulin lead to GLUT4?" }), "opens");
    await user.type(story(), "Insulin opens GLUT4.");
    await user.click(submitButton());

    expect(await screen.findByText("Chain submitted. Build another!")).toBeTruthy();
    expect(steps()).toEqual([]);
    expect((story() as HTMLTextAreaElement).value).toBe("");
    expect(document.activeElement).toBe(screen.getByRole("group", { name: "Board" }));
    await waitFor(() => expect(sent(requests, CHAINS_1).length).toBeGreaterThanOrEqual(2));

    // A new chain starts with empty link boxes.
    await pick(user, "Insulin", "GLUT4");
    expect((screen.getByRole("textbox", { name: "How does Insulin lead to GLUT4?" }) as HTMLInputElement).value).toBe("");
  });

  it("lists My chains by their labels, length and status, and says when there are none", async () => {
    let polls = 0;
    openRound({
      [CHAINS_1]: async () => {
        polls += 1;
        return polls === 1
          ? chainsReply(1)
          : chainsReply(1, [
              submittedChain("chn_1", asha, [
                { row: 0, col: 0 },
                { row: 0, col: 1 },
                { row: 0, col: 2 },
              ]),
              submittedChain("chn_2", asha, [
                { row: 2, col: 0 },
                { row: 1, col: 0 },
                { row: 1, col: 1 },
                { row: 0, col: 2 },
              ], { status: "approved" }),
            ]);
      },
    });

    const panel = (await screen.findByRole("heading", { name: "My chains" })).closest("section")!;
    expect(await within(panel as HTMLElement).findByText("Chains you submit appear here.")).toBeTruthy();

    // Polled every 2 seconds while the round shows.
    expect(await within(panel as HTMLElement).findByText("Insulin → GLUT4 → Glucose", undefined, { timeout: 3500 })).toBeTruthy();
    const chains = within(panel as HTMLElement).getAllByRole("article").map(a => a.textContent);
    expect(chains).toEqual([
      "3 keywordsTo checkInsulin → GLUT4 → Glucose",
      "4 keywordsApprovedPancreas → Liver → Glycogen → Glucose",
    ]);
    expect(within(panel as HTMLElement).queryByText("Chains you submit appear here.")).toBeNull();
  });
});
