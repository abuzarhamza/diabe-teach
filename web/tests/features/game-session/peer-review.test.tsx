import type { PhaseIdentifier } from "../../../src/domain/session-phase.ts";
import type { FakeAnswer, FakeReply, RecordedRequest } from "../../support/fake-fetch.ts";
import type { Learner } from "../../support/session-fixtures.ts";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { renderApp } from "../../support/render-app.tsx";
import { adjudicateReply, asha, bilal, boardView, chainsReply, instructorVerdict, peerVote, seatIn, standingsReply, stateReply, submittedChain } from "../../support/session-fixtures.ts";
import { sessionScreenReplies } from "../../support/session-replies.ts";

// Teacher-paced, so nothing here depends on the real clock.
const ROUND_1 = {
  activeRoundNumber: 1,
  activeBoard: boardView(3),
  phaseEndsAt: null,
} as const;

const REVIEW_1: PhaseIdentifier = "round-1:peer-adjudication";
const CHAINS_1 = "GET /api/v1/sessions/ses_1/rounds/1/chains";
const VOTE_ON_2 = "POST /api/v1/sessions/ses_1/rounds/1/chains/chn_2/adjudicate";

const ASHA_CHAIN = submittedChain("chn_1", asha, [
  { row: 0, col: 0 },
  { row: 0, col: 1 },
  { row: 0, col: 2 },
], { narrativeExplanation: "Insulin opens GLUT4 to let glucose in." });

const BILAL_CHAIN = submittedChain("chn_2", bilal, [
  { row: 2, col: 0 },
  { row: 1, col: 0 },
  { row: 1, col: 1 },
], {
  narrativeExplanation: "The pancreas tells the liver to store glycogen.",
  stepRationales: ["", "the liver stores glucose as glycogen"],
  submittedAt: "2026-11-27T09:02:00.000Z",
});

const chen: Learner = { participantId: "par_chen", displayName: "Chen" };
const VOTE_ON_3 = "POST /api/v1/sessions/ses_1/rounds/1/chains/chn_3/adjudicate";

const CHEN_CHAIN = submittedChain("chn_3", chen, [
  { row: 2, col: 2 },
  { row: 2, col: 1 },
  { row: 1, col: 1 },
], { submittedAt: "2026-11-27T09:03:00.000Z" });

afterEach(() => {
  vi.unstubAllGlobals();
});

function openReview(replies: Record<string, FakeAnswer> = {}, phase = REVIEW_1) {
  seatIn("ses_1", "participant", asha);
  const requests = installFakeFetch(sessionScreenReplies(phase, "participant", {
    "GET /api/v1/sessions/ses_1": stateReply("ses_1", "K7Q2MX", [asha, bilal], phase, ROUND_1),
    [CHAINS_1]: chainsReply(1, [ASHA_CHAIN, BILAL_CHAIN]),
    [VOTE_ON_2]: adjudicateReply(BILAL_CHAIN),
    ...replies,
  }));
  renderApp("/sessions/ses_1");
  return requests;
}

function sent(requests: RecordedRequest[], key: string): RecordedRequest[] {
  return requests.filter(r => `${r.method} ${r.path}` === key);
}

function reviewPanel(): HTMLElement {
  return screen.getByRole("heading", { name: "Review classmates" }).closest("section") as HTMLElement;
}

function tiles(): HTMLButtonElement[] {
  return within(screen.getByRole("group", { name: "Board" })).getAllByRole("button") as HTMLButtonElement[];
}

function approve(): HTMLElement {
  return screen.getByRole("button", { name: "Approve Bilal's chain" });
}

function challenge(): HTMLElement {
  return screen.getByRole("button", { name: "Challenge Bilal's chain" });
}

function comment(): HTMLElement {
  return screen.getByRole("textbox", { name: "Comment on Bilal's chain (optional)" });
}

// A list whose answer the test changes, as the server's would after a vote.
function chainList(chains: ReturnType<typeof submittedChain>[]) {
  const list = { chains };
  return {
    list,
    answer: async (): Promise<FakeReply> => chainsReply(1, list.chains),
  };
}

describe("learners review classmates' chains and vote (react-adjudication 02)", () => {
  it("shows the board read-only and every classmate's chain, never the learner's own", async () => {
    openReview();

    const card = (await screen.findByText("Pancreas → Liver → Glycogen")).closest("article") as HTMLElement;
    expect(screen.queryByText(/coming soon/i)).toBeNull();
    expect(tiles()).toHaveLength(9);
    expect(tiles().every(t => t.disabled)).toBe(true);
    expect(within(reviewPanel()).getByText("Approve chains whose story holds up at every link. Challenge any weak step and say why.")).toBeTruthy();
    expect(within(reviewPanel()).getAllByRole("article")).toHaveLength(1);
    expect(within(reviewPanel()).queryByText("Insulin → GLUT4 → Glucose")).toBeNull();
    expect(screen.queryByRole("button", { name: /Asha's chain/ })).toBeNull();
    expect(within(card).getByText("Bilal · 3 keywords")).toBeTruthy();
    expect(within(card).getByText("To check")).toBeTruthy();
    expect(within(card).getByText("The pancreas tells the liver to store glycogen.")).toBeTruthy();
    expect(within(card).getAllByRole("listitem").map(li => li.textContent)).toEqual([
      "Pancreas → Liver: —",
      "Liver → Glycogen: the liver stores glucose as glycogen",
    ]);
    expect(within(card).getByRole("textbox", { name: "Comment on Bilal's chain (optional)" }).getAttribute("placeholder")).toBe("Say which link is weak");
  });

  it("traces a classmate's chain on the board with Show on board", async () => {
    openReview();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Show on board" }));
    expect(tiles().filter(t => t.getAttribute("aria-pressed") === "true").map(t => t.getAttribute("aria-label"))).toEqual([
      "Liver, step 2",
      "Glycogen, step 3",
      "Pancreas, step 1",
    ]);
    expect(tiles().every(t => t.disabled)).toBe(true);

    await user.click(screen.getByRole("button", { name: "Hide on board" }));
    expect(tiles().some(t => t.getAttribute("aria-pressed") === "true")).toBe(false);
  });

  it("says when there is no classmate chain this round", async () => {
    openReview({
      [CHAINS_1]: chainsReply(1, [ASHA_CHAIN]),
    });

    expect(await screen.findByText("No classmate chains this round.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Approve/ })).toBeNull();
  });

  it("approve sends peer-approve with the trimmed comment, to the chain's path, with the participant's token", async () => {
    const requests = openReview();
    const user = userEvent.setup();

    await user.type(await screen.findByRole("textbox", { name: "Comment on Bilal's chain (optional)" }), "  the second link is weak  ");
    await user.click(approve());

    await waitFor(() => expect(sent(requests, VOTE_ON_2)).toHaveLength(1));
    const [vote] = sent(requests, VOTE_ON_2);
    expect(vote!.body).toEqual({ action: "peer-approve", comment: "the second link is weak" });
    expect(vote!.headers.authorization).toBe("Bearer cap.par_asha");
  });

  it("challenge with a blank comment sends peer-challenge without a comment key", async () => {
    const requests = openReview();
    const user = userEvent.setup();

    await user.type(await screen.findByRole("textbox", { name: "Comment on Bilal's chain (optional)" }), "   ");
    await user.click(challenge());

    await waitFor(() => expect(sent(requests, VOTE_ON_2)).toHaveLength(1));
    expect(sent(requests, VOTE_ON_2)[0]!.body).toEqual({ action: "peer-challenge" });
  });

  it("presses the learner's latest vote from the list, and a stored older vote does not count", async () => {
    openReview({
      [CHAINS_1]: chainsReply(1, [
        ASHA_CHAIN,
        {
          ...BILAL_CHAIN,
          peerVotes: [
            peerVote(asha, "approve", undefined, "2026-11-27T09:20:00.000Z"),
            peerVote(asha, "challenge", "weak", "2026-11-27T09:21:00.000Z"),
          ],
        },
      ]),
    });

    await waitFor(() => expect(challenge().getAttribute("aria-pressed")).toBe("true"));
    expect(approve().getAttribute("aria-pressed")).toBe("false");
  });

  it("disables both buttons while the vote is sending, then refetches the list, presses the vote and says it was recorded", async () => {
    const chains = chainList([ASHA_CHAIN, BILAL_CHAIN]);
    let release: (reply: FakeReply) => void = () => {};
    const requests = openReview({
      [CHAINS_1]: chains.answer,
      [VOTE_ON_2]: () => new Promise<FakeReply>((resolve) => {
        release = resolve;
      }),
    });
    const user = userEvent.setup();

    await screen.findByText("Pancreas → Liver → Glycogen");
    expect(approve().getAttribute("aria-pressed")).toBe("false");
    expect(challenge().getAttribute("aria-pressed")).toBe("false");
    await user.click(approve());
    await waitFor(() => expect(approve().getAttribute("aria-disabled")).toBe("true"));
    expect(challenge().getAttribute("aria-disabled")).toBe("true");
    // A second click while sending sends nothing more.
    await user.click(challenge());
    await user.click(approve());
    expect(sent(requests, VOTE_ON_2)).toHaveLength(1);

    const listsBefore = sent(requests, CHAINS_1).length;
    chains.list.chains = [
      ASHA_CHAIN,
      {
        ...BILAL_CHAIN,
        peerVotes: [
          peerVote(asha, "approve"),
        ],
      },
    ];
    release(adjudicateReply(BILAL_CHAIN));

    expect(await screen.findByText("Vote recorded: approve.")).toBeTruthy();
    expect(screen.getByText("Vote recorded: approve.").closest("[role=status]")).toBeTruthy();
    expect(sent(requests, CHAINS_1).length).toBeGreaterThan(listsBefore);
    expect(approve().getAttribute("aria-pressed")).toBe("true");
    expect(challenge().getAttribute("aria-pressed")).toBe("false");
    expect(approve().getAttribute("aria-disabled")).toBe("false");
    expect(document.activeElement).toBe(approve());
  });

  it("changing the vote sends the other action", async () => {
    const chains = chainList([
      ASHA_CHAIN,
      {
        ...BILAL_CHAIN,
        peerVotes: [
          peerVote(asha, "approve"),
        ],
      },
    ]);
    const requests = openReview({ [CHAINS_1]: chains.answer });
    const user = userEvent.setup();

    await waitFor(() => expect(approve().getAttribute("aria-pressed")).toBe("true"));
    chains.list.chains = [
      ASHA_CHAIN,
      {
        ...BILAL_CHAIN,
        peerVotes: [
          peerVote(asha, "challenge", undefined, "2026-11-27T09:22:00.000Z"),
        ],
      },
    ];
    await user.click(challenge());

    expect(await screen.findByText("Vote recorded: challenge.")).toBeTruthy();
    expect(sent(requests, VOTE_ON_2).map(r => r.body)).toEqual([
      { action: "peer-challenge" },
    ]);
    expect(challenge().getAttribute("aria-pressed")).toBe("true");
    expect(approve().getAttribute("aria-pressed")).toBe("false");
  });

  it("keeps the comment after a vote", async () => {
    openReview();
    const user = userEvent.setup();

    await user.type(await screen.findByRole("textbox", { name: "Comment on Bilal's chain (optional)" }), "link 2");
    await user.click(challenge());

    expect(await screen.findByText("Vote recorded: challenge.")).toBeTruthy();
    expect((comment() as HTMLInputElement).value).toBe("link 2");
  });

  it("has no vote controls in chain mapping", async () => {
    openReview({}, "round-1:chain-mapping");
    await screen.findByRole("heading", { name: "Build a chain" });
    expect(screen.queryByRole("button", { name: /Approve|Challenge/ })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Review classmates" })).toBeNull();
  });

  it("has no vote controls in the round summary", async () => {
    openReview({
      "GET /api/v1/sessions/ses_1/rounds/1/standings": standingsReply(1),
    }, "round-1:round-summary");
    await screen.findByRole("table", { name: "Round 1 results" });
    expect(screen.queryByRole("button", { name: /Approve|Challenge/ })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Review classmates" })).toBeNull();
  });
});

describe("peer review's chain count and vote confirmation (react-bug-batch 04)", () => {
  it("heads one classmate chain \"1 chain\"", async () => {
    openReview();

    await screen.findByText("Pancreas → Liver → Glycogen");
    expect(within(reviewPanel()).getByText("1 chain")).toBeTruthy();
  });

  it("heads two classmate chains \"2 chains\"", async () => {
    openReview({
      [CHAINS_1]: chainsReply(1, [ASHA_CHAIN, BILAL_CHAIN, CHEN_CHAIN]),
    });

    await screen.findByText("Pancreas → Liver → Glycogen");
    expect(within(reviewPanel()).getByText("2 chains")).toBeTruthy();
  });

  it("drops \"Vote recorded\" once the polled list shows that chain ruled, and shows the ruling", async () => {
    const chains = chainList([ASHA_CHAIN, BILAL_CHAIN]);
    openReview({ [CHAINS_1]: chains.answer });
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Approve Bilal's chain" }));
    expect(await screen.findByText("Vote recorded: approve.")).toBeTruthy();

    chains.list.chains = [
      ASHA_CHAIN,
      {
        ...BILAL_CHAIN,
        status: "approved",
        verdict: instructorVerdict(true, "Clear story."),
      },
    ];

    expect(await screen.findByText("Teacher ruled: Approved — Clear story.", {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.queryByText(/Vote recorded/)).toBeNull();
  });

  it("a vote on a second chain replaces the confirmation, which stays when the first chain is ruled", async () => {
    const chains = chainList([ASHA_CHAIN, BILAL_CHAIN, CHEN_CHAIN]);
    openReview({
      [CHAINS_1]: chains.answer,
      [VOTE_ON_3]: adjudicateReply(CHEN_CHAIN),
    });
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Approve Bilal's chain" }));
    expect(await screen.findByText("Vote recorded: approve.")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Challenge Chen's chain" }));
    expect(await screen.findByText("Vote recorded: challenge.")).toBeTruthy();
    expect(screen.queryByText("Vote recorded: approve.")).toBeNull();

    chains.list.chains = [
      ASHA_CHAIN,
      {
        ...BILAL_CHAIN,
        status: "approved",
        verdict: instructorVerdict(true, "Clear story."),
      },
      CHEN_CHAIN,
    ];

    expect(await screen.findByText("Teacher ruled: Approved — Clear story.", {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByText("Vote recorded: challenge.")).toBeTruthy();
  });
});
