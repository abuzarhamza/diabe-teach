import type { UserEvent } from "@testing-library/user-event";
import type { PhaseIdentifier } from "../../../src/domain/session-phase.ts";
import type { FakeAnswer, FakeReply, RecordedRequest } from "../../support/fake-fetch.ts";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { renderApp } from "../../support/render-app.tsx";
import { adjudicateReply, asha, boardView, chainsReply, instructorVerdict, roundStanding, seatIn, SOLO_STATE, SOLO_TOKENS, standingsReply, stateReply, submittedChain } from "../../support/session-fixtures.ts";
import { sessionScreenReplies } from "../../support/session-replies.ts";

const ADVANCE = "POST /api/v1/sessions/ses_1/phase";
const SUBMIT_1 = "POST /api/v1/sessions/ses_1/rounds/1/chains";
const CHAINS_1 = "GET /api/v1/sessions/ses_1/rounds/1/chains";
const RULE_ON_1 = "POST /api/v1/sessions/ses_1/rounds/1/chains/chn_1/adjudicate";

const INSTRUCTOR = `Bearer ${SOLO_TOKENS.instructorToken}`;
const PLAYER = `Bearer ${SOLO_TOKENS.participantToken}`;

// Asha's two chains of Round 1, unruled.
const FIRST = submittedChain("chn_1", asha, [
  { row: 0, col: 0 },
  { row: 0, col: 1 },
  { row: 0, col: 2 },
], { narrativeExplanation: "Insulin opens GLUT4 to let glucose in." });

const SECOND = submittedChain("chn_2", asha, [
  { row: 2, col: 0 },
  { row: 1, col: 0 },
  { row: 1, col: 1 },
], { narrativeExplanation: "The pancreas tells the liver to store glycogen.", submittedAt: "2026-11-27T09:02:00.000Z" });

// A chain list the test changes, as the server's would after a ruling.
function chainList(chains: ReturnType<typeof submittedChain>[]) {
  const list = { chains };
  return {
    list,
    answer: async (): Promise<FakeReply> => chainsReply(1, list.chains),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

function sent(requests: RecordedRequest[], key: string): RecordedRequest[] {
  return requests.filter(request => `${request.method} ${request.path}` === key);
}

// Opens Asha's Solo Practice game (ses_1) in `phase` with her solo seat (self-paced, no survey, the 3 × 3
// test board in a round).
function openSoloGame(phase: PhaseIdentifier, overrides: Record<string, FakeAnswer> = {}) {
  seatIn("ses_1", "solo", asha);
  const requests = installFakeFetch(sessionScreenReplies(phase, "solo", overrides));
  renderApp("/sessions/ses_1");
  return requests;
}

async function pick(user: UserEvent, ...names: string[]) {
  const board = screen.getByRole("group", { name: "Board" });
  for (const name of names)
    await user.click(within(board).getByRole("button", { name }));
}

describe("the solo player builds chains (react-solo 03)", () => {
  it("submits a chain with the participant token and lists it in My chains", async () => {
    const requests = openSoloGame("round-1:chain-mapping", {
      [SUBMIT_1]: {
        status: 201,
        body: {
          chain: submittedChain("chn_1", asha, []),
        },
      },
    });
    const user = userEvent.setup();
    await screen.findByRole("group", { name: "Board" });
    expect(screen.getByRole("heading", { name: "My chains" })).toBeTruthy();

    await pick(user, "Insulin", "GLUT4", "Glucose");
    await user.type(screen.getByRole("textbox", { name: "The story of your chain" }), "Insulin opens GLUT4.");
    await user.click(screen.getByRole("button", { name: "Submit chain" }));

    await waitFor(() => expect(sent(requests, SUBMIT_1)).toHaveLength(1));
    expect(sent(requests, SUBMIT_1)[0]!.headers.authorization).toBe(PLAYER);
    expect(await screen.findByText("Chain submitted. Build another!")).toBeTruthy();
  });

  it("moves on to the review with \"Start Round 1 review →\", sent with the instructor token", async () => {
    const requests = openSoloGame("round-1:chain-mapping", {
      [ADVANCE]: () => new Promise(() => {}),
    });
    const bar = await screen.findByRole("region", { name: "Game controls" });

    await userEvent.setup().click(within(bar).getByRole("button", { name: "Start Round 1 review →" }));

    await waitFor(() => expect(sent(requests, ADVANCE)).toHaveLength(1));
    expect(sent(requests, ADVANCE)[0]!.headers.authorization).toBe(INSTRUCTOR);
  });
});

describe("the solo player rules on their own chains in review (react-solo 03)", () => {
  function reviewPanel(): HTMLElement {
    return screen.getByRole("heading", { name: "Review your chains" }).closest("section") as HTMLElement;
  }

  it("lists the player's chains, each with Approve / Not approved and optional feedback, and no vote controls", async () => {
    openSoloGame("round-1:peer-adjudication", {
      [CHAINS_1]: chainsReply(1, [FIRST, SECOND]),
    });

    await screen.findByText("Insulin opens GLUT4 to let glucose in.");
    expect(within(reviewPanel()).getAllByRole("article")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Approve Insulin → GLUT4 → Glucose" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Not approved: Insulin → GLUT4 → Glucose" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Approve Pancreas → Liver → Glycogen" })).toBeTruthy();
    expect(screen.getAllByRole("textbox", { name: "Feedback for yourself (optional)" })).toHaveLength(2);
    expect(screen.queryByRole("button", { name: /Challenge/ })).toBeNull();
    expect(screen.queryByText(/Peer votes|Class votes/)).toBeNull();
    expect(screen.queryByRole("textbox", { name: /^Comment on/ })).toBeNull();
  });

  it("sends a ruling with the instructor token and shows the chain locked with \"You ruled: …\" and the feedback", async () => {
    const chains = chainList([FIRST, SECOND]);
    const requests = openSoloGame("round-1:peer-adjudication", {
      [CHAINS_1]: chains.answer,
      [RULE_ON_1]: async () => {
        chains.list.chains = [
          {
            ...FIRST,
            status: "approved",
            verdict: instructorVerdict(true, "Clear story."),
          },
          SECOND,
        ];
        return adjudicateReply(FIRST);
      },
    });
    const user = userEvent.setup();
    await screen.findByText("Insulin opens GLUT4 to let glucose in.");
    const card = screen.getByText("Insulin opens GLUT4 to let glucose in.").closest("article") as HTMLElement;

    await user.type(within(card).getByRole("textbox", { name: "Feedback for yourself (optional)" }), "  Clear story. ");
    await user.click(within(card).getByRole("button", { name: "Approve Insulin → GLUT4 → Glucose" }));

    await waitFor(() => expect(sent(requests, RULE_ON_1)).toHaveLength(1));
    const [rule] = sent(requests, RULE_ON_1);
    expect(rule!.headers.authorization).toBe(INSTRUCTOR);
    expect(rule!.body).toEqual({ action: "instructor-approve", feedback: "Clear story." });
    expect(await within(card).findByText("You ruled: Approved — Clear story.")).toBeTruthy();
    expect(within(card).queryByRole("textbox")).toBeNull();
    expect(within(card).queryByRole("button", { name: /^(Approve|Not approved)/ })).toBeNull();
  });

  it("rules with no feedback (it is optional): the chain shows \"You ruled: Not approved\" and nothing more", async () => {
    const chains = chainList([FIRST]);
    const requests = openSoloGame("round-1:peer-adjudication", {
      [CHAINS_1]: chains.answer,
      // As the server: a blank feedback is not a ruling (InstructorRulingActionRequest, minLength 1).
      [RULE_ON_1]: async (request) => {
        const { feedback } = request.body as { feedback: string };
        if (feedback.trim() === "") {
          return {
            status: 400,
            body: {
              error: { code: "INVALID_REQUEST_BODY", message: "feedback must not be empty" },
            },
          };
        }
        chains.list.chains = [
          {
            ...FIRST,
            status: "rejected",
            verdict: instructorVerdict(false, feedback),
          },
        ];
        return adjudicateReply(FIRST);
      },
    });
    const user = userEvent.setup();
    await screen.findByText("Insulin opens GLUT4 to let glucose in.");

    await user.click(screen.getByRole("button", { name: "Not approved: Insulin → GLUT4 → Glucose" }));

    expect(await screen.findByText("You ruled: Not approved")).toBeTruthy();
    expect(sent(requests, RULE_ON_1)[0]!.body).toMatchObject({ action: "instructor-reject" });
    expect(screen.getByText("Chain marked not approved and locked.")).toBeTruthy();
  });

  it("says only approved chains score, and Next to the results works with chains left unruled (instructor token)", async () => {
    const requests = openSoloGame("round-1:peer-adjudication", {
      [CHAINS_1]: chainsReply(1, [FIRST, SECOND]),
      [ADVANCE]: () => new Promise(() => {}),
    });
    await screen.findByText("Insulin opens GLUT4 to let glucose in.");
    expect(within(reviewPanel()).getByText(/Only chains you approve score/)).toBeTruthy();
    const bar = screen.getByRole("region", { name: "Game controls" });
    const next = within(bar).getByRole("button", { name: "Show Round 1 results →" }) as HTMLButtonElement;
    expect(next.disabled).toBe(false);

    await userEvent.setup().click(next);

    await waitFor(() => expect(sent(requests, ADVANCE)).toHaveLength(1));
    expect(sent(requests, ADVANCE)[0]!.headers.authorization).toBe(INSTRUCTOR);
    expect(sent(requests, "POST /api/v1/sessions/ses_1/rounds/1/chains/chn_1/adjudicate")).toHaveLength(0);
  });
});

describe("the solo player's round summary (react-solo 03)", () => {
  it("shows the learner summary with their standing and their own rulings, without class votes", async () => {
    openSoloGame("round-1:round-summary", {
      [CHAINS_1]: chainsReply(1, [
        {
          ...FIRST,
          status: "approved",
          verdict: instructorVerdict(true, "Clear story."),
        },
        {
          ...SECOND,
          status: "rejected",
          verdict: instructorVerdict(false, "No feedback written (Solo Practice)."),
        },
      ]),
      "GET /api/v1/sessions/ses_1/rounds/1/standings": standingsReply(1, [
        roundStanding(1, asha, 3, 1, ["chn_1"]),
      ]),
    });

    expect(await screen.findByRole("row", { name: /Asha \(you\)/ })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "My chains" })).toBeTruthy();
    expect(await screen.findByText("You ruled: Approved — Clear story.")).toBeTruthy();
    expect(screen.getByText("You ruled: Not approved")).toBeTruthy();
    expect(screen.queryByText(/Class votes/)).toBeNull();
    expect(screen.queryByText(/^Teacher:/)).toBeNull();
    expect(screen.queryByText(/No feedback written/)).toBeNull();
  });

  it("next from Round 1's summary deals Round 2's board, sent with the instructor token", async () => {
    const requests = openSoloGame("round-1:round-summary", {
      [ADVANCE]: stateReply("ses_1", "K7Q2MX", [asha], "round-2:chain-mapping", {
        ...SOLO_STATE,
        activeRoundNumber: 2,
        activeBoard: boardView(3, undefined, "seed-r2"),
      }),
      "GET /api/v1/sessions/ses_1/rounds/2/chains": chainsReply(2),
    });
    const bar = await screen.findByRole("region", { name: "Game controls" });

    await userEvent.setup().click(within(bar).getByRole("button", { name: "Start Round 2 · new board →" }));

    expect(await screen.findByRole("heading", { name: "Solo Practice · Round 2: build chains" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Submit chain" })).toBeTruthy();
    const advances = sent(requests, ADVANCE);
    expect(advances).toHaveLength(1);
    expect(advances[0]!.headers.authorization).toBe(INSTRUCTOR);
  });
});

describe("the solo player's ruling reads as their own (react-solo 04)", () => {
  const RULED = {
    ...FIRST,
    status: "approved" as const,
    verdict: instructorVerdict(true, "Clear story."),
  };

  it("shows a ruled chain in review as \"Approved · your ruling 🔒\", not the teacher's", async () => {
    openSoloGame("round-1:peer-adjudication", {
      [CHAINS_1]: chainsReply(1, [RULED]),
    });

    const story = await screen.findByText("Insulin opens GLUT4 to let glucose in.");
    const card = story.closest("article") as HTMLElement;
    expect(card.querySelector(".status")!.textContent).toBe("Approved · your ruling 🔒");
  });

  it("shows it in the round summary's My chains as \"Approved · your ruling 🔒\" too", async () => {
    openSoloGame("round-1:round-summary", {
      [CHAINS_1]: chainsReply(1, [RULED]),
      "GET /api/v1/sessions/ses_1/rounds/1/standings": standingsReply(1, [
        roundStanding(1, asha, 3, 1, ["chn_1"]),
      ]),
    });

    await screen.findByText("You ruled: Approved — Clear story.");
    const mine = screen.getByRole("heading", { name: "My chains" }).closest("section") as HTMLElement;
    expect(within(mine).getAllByText(/ruling/).map(node => node.closest(".status")!.textContent)).toEqual(["Approved · your ruling 🔒"]);
  });
});
