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
const RULE_ON_1 = "POST /api/v1/sessions/ses_1/rounds/1/chains/chn_1/adjudicate";

const chen: Learner = { participantId: "par_chen", displayName: "Chen" };

const ASHA_CHAIN = submittedChain("chn_1", asha, [
  { row: 0, col: 0 },
  { row: 0, col: 1 },
  { row: 0, col: 2 },
], {
  narrativeExplanation: "Insulin opens GLUT4 to let glucose in.",
  peerVotes: [
    peerVote(bilal, "challenge", "old view", "2026-11-27T09:10:00.000Z"),
    peerVote(chen, "challenge", undefined, "2026-11-27T09:11:00.000Z"),
    // A stored chain from before the one-vote rule: Bilal's later vote is the one that counts.
    peerVote(bilal, "approve", "story holds up", "2026-11-27T09:12:00.000Z"),
  ],
});

const BILAL_CHAIN = submittedChain("chn_2", bilal, [
  { row: 2, col: 0 },
  { row: 1, col: 0 },
  { row: 1, col: 1 },
], { narrativeExplanation: "The pancreas tells the liver to store glycogen.", submittedAt: "2026-11-27T09:02:00.000Z" });

const CHEN_RULED = submittedChain("chn_3", chen, [
  { row: 1, col: 2 },
  { row: 1, col: 1 },
  { row: 1, col: 0 },
], {
  status: "rejected",
  verdict: instructorVerdict(false, "Link 2 does not follow."),
  submittedAt: "2026-11-27T09:03:00.000Z",
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function openReview(replies: Record<string, FakeAnswer> = {}, phase = REVIEW_1) {
  seatIn("ses_1", "instructor");
  const requests = installFakeFetch(sessionScreenReplies(phase, "instructor", {
    "GET /api/v1/sessions/ses_1": stateReply("ses_1", "K7Q2MX", [asha, bilal, chen], phase, ROUND_1),
    [CHAINS_1]: chainsReply(1, [ASHA_CHAIN, BILAL_CHAIN, CHEN_RULED]),
    [RULE_ON_1]: adjudicateReply(ASHA_CHAIN),
    ...replies,
  }));
  renderApp("/sessions/ses_1");
  return requests;
}

function sent(requests: RecordedRequest[], key: string): RecordedRequest[] {
  return requests.filter(r => `${r.method} ${r.path}` === key);
}

// A list whose answer the test changes, as the server's would after a ruling.
function chainList(chains: ReturnType<typeof submittedChain>[]) {
  const list = { chains };
  return {
    list,
    answer: async (): Promise<FakeReply> => chainsReply(1, list.chains),
  };
}

function reviewPanel(): HTMLElement {
  return screen.getByRole("heading", { name: "Chains to review" }).closest("section") as HTMLElement;
}

function cardBy(name: string): HTMLElement {
  return within(reviewPanel()).getByText(new RegExp(`^${name} · `)).closest("article") as HTMLElement;
}

function filter(name: "To check" | "All"): HTMLElement {
  return within(screen.getByRole("group", { name: "Filter chains" })).getByRole("button", { name });
}

function feedback(card: HTMLElement): HTMLTextAreaElement {
  return within(card).getByRole("textbox", { name: "Feedback for the learner" }) as HTMLTextAreaElement;
}

function approve(card: HTMLElement): HTMLButtonElement {
  return within(card).getByRole("button", { name: /^Approve/ }) as HTMLButtonElement;
}

function reject(card: HTMLElement): HTMLButtonElement {
  return within(card).getByRole("button", { name: /^Reject/ }) as HTMLButtonElement;
}

function ruled(chain: ReturnType<typeof submittedChain>, isApproved: boolean, text: string) {
  return {
    ...chain,
    status: isApproved
      ? "approved"
      : "rejected",
    verdict: instructorVerdict(isApproved, text),
  };
}

describe("the teacher rules on chains in peer review (react-adjudication 03)", () => {
  it("lists the chains To check by default and every chain under All, with the note", async () => {
    openReview();

    await screen.findByText("Asha · 3 keywords");
    expect(screen.queryByText(/coming soon/i)).toBeNull();
    expect(filter("To check").getAttribute("aria-pressed")).toBe("true");
    expect(filter("All").getAttribute("aria-pressed")).toBe("false");
    expect(within(reviewPanel()).getByText("Learners vote during peer review. Your ruling is final and locks the chain.")).toBeTruthy();
    expect(within(reviewPanel()).getAllByRole("article").map(a => within(a).getByText(/ · 3 keywords$/).textContent)).toEqual([
      "Asha · 3 keywords",
      "Bilal · 3 keywords",
    ]);

    await userEvent.setup().click(filter("All"));
    expect(filter("All").getAttribute("aria-pressed")).toBe("true");
    expect(within(reviewPanel()).getAllByRole("article")).toHaveLength(3);
    expect(within(cardBy("Chen")).getByText("Your ruling: Not approved — Link 2 does not follow.")).toBeTruthy();
    expect(within(cardBy("Chen")).queryByRole("textbox")).toBeNull();
    expect(within(cardBy("Chen")).queryByRole("button", { name: /^(Approve|Reject)/ })).toBeNull();
  });

  it("says when nothing is waiting for review, and when no chain was submitted", async () => {
    openReview({
      [CHAINS_1]: chainsReply(1, [CHEN_RULED]),
    });
    expect(await screen.findByText("Nothing waiting for review.")).toBeTruthy();
    await userEvent.setup().click(filter("All"));
    expect(screen.queryByText("Nothing waiting for review.")).toBeNull();
    expect(screen.getByText("Chen · 3 keywords")).toBeTruthy();
  });

  it("says when no chain was submitted this round, under either filter", async () => {
    openReview({
      [CHAINS_1]: chainsReply(1, []),
    });
    expect(await screen.findByText("No chains submitted yet this round.")).toBeTruthy();
    await userEvent.setup().click(filter("All"));
    expect(screen.getByText("No chains submitted yet this round.")).toBeTruthy();
  });

  it("shows the peer tally from each voter's latest vote, and each vote's voter, decision and comment", async () => {
    openReview();

    await screen.findByText("Asha · 3 keywords");
    const card = cardBy("Asha");
    expect(within(card).getByText("Peer votes: 👍 1 · ✋ 1")).toBeTruthy();
    expect(within(within(card).getByRole("list", { name: "Peer votes on Asha's chain" })).getAllByRole("listitem").map(li => li.textContent)).toEqual([
      "Bilal: 👍 Approve — story holds up",
      "Chen: ✋ Challenge",
    ]);
    expect(within(cardBy("Bilal")).getByText("Peer votes: 👍 0 · ✋ 0")).toBeTruthy();
    expect(within(cardBy("Bilal")).queryByRole("list", { name: /Peer votes/ })).toBeNull();
  });

  it("keeps Approve and Reject disabled while the feedback is blank or whitespace, with a linked hint", async () => {
    openReview();
    const user = userEvent.setup();

    await screen.findByText("Asha · 3 keywords");
    const card = cardBy("Asha");
    expect(approve(card).disabled).toBe(true);
    expect(reject(card).disabled).toBe(true);
    const hintId = feedback(card).getAttribute("aria-describedby");
    expect(hintId).toBeTruthy();
    expect(document.getElementById(hintId!)?.textContent).toBe("Write feedback to approve or reject this chain.");

    await user.type(feedback(card), "   ");
    expect(approve(card).disabled).toBe(true);
    expect(reject(card).disabled).toBe(true);

    await user.type(feedback(card), "ok");
    expect(approve(card).disabled).toBe(false);
    expect(reject(card).disabled).toBe(false);
    expect(feedback(card).getAttribute("aria-describedby")).toBeNull();
  });

  it("approve sends instructor-approve with the trimmed feedback and the instructor's token, and no qualityScore", async () => {
    const requests = openReview();
    const user = userEvent.setup();

    await screen.findByText("Asha · 3 keywords");
    await user.type(feedback(cardBy("Asha")), "  Every link holds.  ");
    await user.click(approve(cardBy("Asha")));

    await waitFor(() => expect(sent(requests, RULE_ON_1)).toHaveLength(1));
    const [ruling] = sent(requests, RULE_ON_1);
    expect(ruling!.body).toEqual({ action: "instructor-approve", feedback: "Every link holds." });
    expect(ruling!.headers.authorization).toBe("Bearer cap.instructor");
  });

  it("reject sends instructor-reject with the trimmed feedback", async () => {
    const requests = openReview();
    const user = userEvent.setup();

    await screen.findByText("Asha · 3 keywords");
    await user.type(feedback(cardBy("Asha")), "Link 2 is weak.");
    await user.click(reject(cardBy("Asha")));

    await waitFor(() => expect(sent(requests, RULE_ON_1)).toHaveLength(1));
    expect(sent(requests, RULE_ON_1)[0]!.body).toEqual({ action: "instructor-reject", feedback: "Link 2 is weak." });
  });

  it("disables the form while sending, then shows the ruling with a lock, says so, focuses it, and leaves To check", async () => {
    const chains = chainList([ASHA_CHAIN, BILAL_CHAIN, CHEN_RULED]);
    let release: (reply: FakeReply) => void = () => {};
    const requests = openReview({
      [CHAINS_1]: chains.answer,
      [RULE_ON_1]: () => new Promise<FakeReply>((resolve) => {
        release = resolve;
      }),
    });
    const user = userEvent.setup();

    await screen.findByText("Asha · 3 keywords");
    await user.type(feedback(cardBy("Asha")), "Every link holds.");
    await user.click(approve(cardBy("Asha")));
    await waitFor(() => expect(feedback(cardBy("Asha")).disabled).toBe(true));
    expect(approve(cardBy("Asha")).disabled).toBe(true);
    expect(reject(cardBy("Asha")).disabled).toBe(true);

    const listsBefore = sent(requests, CHAINS_1).length;
    chains.list.chains = [
      ruled(ASHA_CHAIN, true, "Every link holds."),
      BILAL_CHAIN,
      CHEN_RULED,
    ];
    release(adjudicateReply(ruled(ASHA_CHAIN, true, "Every link holds.")));

    expect(await screen.findByText("Chain approved and locked.")).toBeTruthy();
    expect(screen.getByText("Chain approved and locked.").closest("[role=status]")).toBeTruthy();
    expect(sent(requests, CHAINS_1).length).toBeGreaterThan(listsBefore);
    const summary = within(cardBy("Asha")).getByText("Your ruling: Approved — Every link holds.");
    expect(within(summary.closest("p.ruling") as HTMLElement).getByRole("img", { name: "Locked" })).toBeTruthy();
    expect(document.activeElement).toBe(summary.closest("[tabindex]"));
    expect(within(cardBy("Asha")).queryByRole("textbox")).toBeNull();
    expect(within(cardBy("Asha")).queryByRole("button", { name: /^(Approve|Reject)/ })).toBeNull();

    // The ruled chain stays where the teacher's focus is until they look again; then To check drops it.
    await user.click(filter("All"));
    await user.click(filter("To check"));
    expect(within(reviewPanel()).getAllByRole("article")).toHaveLength(1);
    expect(screen.queryByText("Asha · 3 keywords")).toBeNull();
  });

  it("a rejection says the chain was rejected and locked", async () => {
    const chains = chainList([ASHA_CHAIN, BILAL_CHAIN]);
    openReview({ [CHAINS_1]: chains.answer });
    const user = userEvent.setup();

    await screen.findByText("Asha · 3 keywords");
    await user.type(feedback(cardBy("Asha")), "Link 2 is weak.");
    chains.list.chains = [
      ruled(ASHA_CHAIN, false, "Link 2 is weak."),
      BILAL_CHAIN,
    ];
    await user.click(reject(cardBy("Asha")));

    expect(await screen.findByText("Chain rejected and locked.")).toBeTruthy();
    expect(within(cardBy("Asha")).getByText("Your ruling: Not approved — Link 2 is weak.")).toBeTruthy();
  });

  it("keeps the feedback and says why when a ruling is refused", async () => {
    openReview({
      [RULE_ON_1]: {
        status: 409,
        body: { code: "CONCURRENT_UPDATE_CONFLICT", message: "The chain changed while saving. Try again.", details: null },
      },
    });
    const user = userEvent.setup();

    await screen.findByText("Asha · 3 keywords");
    await user.type(feedback(cardBy("Asha")), "Every link holds.");
    await user.click(approve(cardBy("Asha")));

    // The refusal sentence, in the panel's alert, which takes focus (react-adjudication 04).
    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain("Try again.");
    expect(banner.textContent).not.toContain("The chain changed while saving");
    await waitFor(() => expect(document.activeElement).toBe(banner));
    expect(feedback(cardBy("Asha")).value).toBe("Every link holds.");
    await waitFor(() => expect(feedback(cardBy("Asha")).disabled).toBe(false));
    expect(screen.queryByText(/and locked\./)).toBeNull();
  });

  it("counts the chains still to check beside Next phase, which stays enabled", async () => {
    const chains = chainList([ASHA_CHAIN, BILAL_CHAIN, CHEN_RULED]);
    openReview({
      [CHAINS_1]: chains.answer,
      "POST /api/v1/sessions/ses_1/rounds/1/chains/chn_2/adjudicate": adjudicateReply(BILAL_CHAIN),
    });
    const user = userEvent.setup();
    const bar = await screen.findByRole("region", { name: "Game controls" });

    const note = await within(bar).findByText("2 chains still to check");
    expect(note.closest("[aria-live=polite]")).toBeTruthy();
    expect((within(bar).getByRole("button", { name: "Show Round 1 results →" }) as HTMLButtonElement).disabled).toBe(false);

    await user.type(feedback(cardBy("Asha")), "Every link holds.");
    chains.list.chains = [
      ruled(ASHA_CHAIN, true, "Every link holds."),
      BILAL_CHAIN,
      CHEN_RULED,
    ];
    await user.click(approve(cardBy("Asha")));
    expect(await within(bar).findByText("1 chain still to check")).toBeTruthy();

    await user.type(feedback(cardBy("Bilal")), "Good.");
    chains.list.chains = [
      ruled(ASHA_CHAIN, true, "Every link holds."),
      ruled(BILAL_CHAIN, true, "Good."),
      CHEN_RULED,
    ];
    await user.click(approve(cardBy("Bilal")));
    await waitFor(() => expect(within(bar).queryByText(/still to check/)).toBeNull());
    expect((within(bar).getByRole("button", { name: "Show Round 1 results →" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("has no ruling form or still-to-check note in chain mapping", async () => {
    openReview({}, "round-1:chain-mapping");
    await screen.findByText("Asha · 3 keywords");
    expect(screen.queryByRole("textbox", { name: "Feedback for the learner" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^(Approve|Reject)/ })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Chains to review" })).toBeNull();
    expect(screen.queryByText(/still to check/)).toBeNull();
  });

  it("has no ruling form in the round summary", async () => {
    openReview({
      "GET /api/v1/sessions/ses_1/rounds/1/standings": standingsReply(1),
    }, "round-1:round-summary");
    await screen.findByRole("table", { name: "Round 1 results" });
    expect(screen.queryByRole("textbox", { name: "Feedback for the learner" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^(Approve|Reject)/ })).toBeNull();
    expect(screen.queryByText(/still to check/)).toBeNull();
  });
});
