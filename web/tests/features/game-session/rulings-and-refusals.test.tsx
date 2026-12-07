import type { PhaseIdentifier } from "../../../src/domain/session-phase.ts";
import type { FakeAnswer, FakeReply, RecordedRequest } from "../../support/fake-fetch.ts";
import type { Learner } from "../../support/session-fixtures.ts";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { renderApp } from "../../support/render-app.tsx";
import { adjudicateReply, asha, bilal, boardView, chainsReply, instructorVerdict, peerVote, seatIn, stateReply, storedSeats, submittedChain } from "../../support/session-fixtures.ts";
import { sessionScreenReplies } from "../../support/session-replies.ts";

// Teacher-paced, so nothing here depends on the real clock.
const ROUND_1 = {
  activeRoundNumber: 1,
  activeBoard: boardView(3),
  phaseEndsAt: null,
} as const;

const REVIEW_1: PhaseIdentifier = "round-1:peer-adjudication";
const CHAINS_1 = "GET /api/v1/sessions/ses_1/rounds/1/chains";
const ADJUDICATE_1 = "POST /api/v1/sessions/ses_1/rounds/1/chains/chn_1/adjudicate";
const ADJUDICATE_2 = "POST /api/v1/sessions/ses_1/rounds/1/chains/chn_2/adjudicate";

const chen: Learner = { participantId: "par_chen", displayName: "Chen" };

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
  submittedAt: "2026-11-27T09:02:00.000Z",
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function sent(requests: RecordedRequest[], key: string): RecordedRequest[] {
  return requests.filter(r => `${r.method} ${r.path}` === key);
}

function refusal(status: number, code: string): FakeReply {
  return {
    status,
    body: { code, message: `server says ${code}`, details: null },
  };
}

function openAs(seat: "participant" | "instructor", chains: FakeAnswer, replies: Record<string, FakeAnswer> = {}) {
  seatIn("ses_1", seat, seat === "participant"
    ? asha
    : null);
  const requests = installFakeFetch(sessionScreenReplies(REVIEW_1, seat, {
    "GET /api/v1/sessions/ses_1": stateReply("ses_1", "K7Q2MX", [asha, bilal, chen], REVIEW_1, ROUND_1),
    [CHAINS_1]: chains,
    ...replies,
  }));
  renderApp("/sessions/ses_1");
  return requests;
}

function panel(heading: string): HTMLElement {
  return screen.getByRole("heading", { name: heading }).closest("section") as HTMLElement;
}

function cardBy(heading: string, name: string): HTMLElement {
  return within(panel(heading)).getByText(new RegExp(`^${name} · `)).closest("article") as HTMLElement;
}

describe("learners see rulings (react-adjudication 04)", () => {
  it("a ruled classmate chain shows the teacher's ruling and feedback, with no vote controls", async () => {
    openAs("participant", chainsReply(1, [
      ASHA_CHAIN,
      {
        ...BILAL_CHAIN,
        status: "rejected",
        verdict: instructorVerdict(false, "Link 1 needs a reason."),
      },
    ]));

    await screen.findByText("Pancreas → Liver → Glycogen");
    const card = cardBy("Review classmates", "Bilal");
    expect(within(card).getByText("Teacher ruled: Not approved — Link 1 needs a reason.")).toBeTruthy();
    expect(within(card).queryByRole("button", { name: /Approve|Challenge/ })).toBeNull();
    expect(within(card).queryByRole("textbox")).toBeNull();
    expect(card.querySelector(".status")!.textContent).toBe("Not approved · teacher ruling 🔒");
    expect(within(card.querySelector(".status") as HTMLElement).getByRole("img", { name: "Locked" })).toBeTruthy();
  });

  it("an approved ruling says Approved", async () => {
    openAs("participant", chainsReply(1, [
      ASHA_CHAIN,
      {
        ...BILAL_CHAIN,
        status: "approved",
        verdict: instructorVerdict(true, "Clear story."),
      },
    ]));

    expect(await screen.findByText("Teacher ruled: Approved — Clear story.")).toBeTruthy();
  });

  it("my chains shows the class tally, each vote's comment with the voter, and the teacher's feedback once ruled", async () => {
    openAs("participant", chainsReply(1, [
      {
        ...ASHA_CHAIN,
        status: "approved",
        verdict: instructorVerdict(true, "Every link holds."),
        peerVotes: [
          peerVote(bilal, "challenge", "old view", "2026-11-27T09:10:00.000Z"),
          peerVote(chen, "approve", undefined, "2026-11-27T09:11:00.000Z"),
          // Bilal changed his vote: only the latest counts, with its comment.
          peerVote(bilal, "approve", "story holds up", "2026-11-27T09:12:00.000Z"),
        ],
      },
      BILAL_CHAIN,
    ]));

    await screen.findByText("Insulin → GLUT4 → Glucose");
    const mine = panel("My chains");
    const card = within(mine).getByText("Insulin → GLUT4 → Glucose").closest("article") as HTMLElement;
    expect(within(card).getByText("Class votes: 👍 2 · ✋ 0")).toBeTruthy();
    expect(within(within(card).getByRole("list", { name: "Comments on your chain" })).getAllByRole("listitem").map(li => li.textContent)).toEqual([
      "Bilal: story holds up",
    ]);
    expect(within(card).getByText("Teacher: Every link holds.")).toBeTruthy();
    expect(card.querySelector(".status")!.textContent).toBe("Approved · teacher ruling 🔒");
  });

  it("my chains in peer review has no teacher line before the ruling, and a zero tally with no votes", async () => {
    openAs("participant", chainsReply(1, [ASHA_CHAIN, BILAL_CHAIN]));

    await screen.findByText("Insulin → GLUT4 → Glucose");
    const mine = panel("My chains");
    expect(within(mine).getByText("Class votes: 👍 0 · ✋ 0")).toBeTruthy();
    expect(within(mine).queryByText(/^Teacher:/)).toBeNull();
    expect(within(mine).queryByRole("list")).toBeNull();
    expect(within(mine).getByText("To check").textContent).toBe("To check");
  });

  it("the teacher's ruled chain also reads · teacher ruling with a lock", async () => {
    openAs("instructor", chainsReply(1, [
      {
        ...ASHA_CHAIN,
        status: "approved",
        verdict: instructorVerdict(true, "Good."),
      },
    ]));

    await screen.findByText("Nothing waiting for review.");
    await userEvent.setup().click(screen.getByRole("button", { name: "All" }));
    expect(cardBy("Chains to review", "Asha").querySelector(".status")!.textContent).toBe("Approved · teacher ruling 🔒");
  });
});

describe("refusals are explained (react-adjudication 04)", () => {
  it.each([
    [409, "ADJUDICATION_LOCKED_BY_INSTRUCTOR", "Your teacher has already ruled on this chain."],
    [403, "CANNOT_VOTE_ON_OWN_CHAIN", "You can't vote on your own chain."],
    [403, "PARTICIPANT_HAS_LEFT", "You've left this game."],
    [404, "CHAIN_NOT_FOUND", "That chain is no longer available."],
    [409, "CONCURRENT_UPDATE_CONFLICT", "Try again."],
    [400, "INVALID_REQUEST_BODY", "We couldn't record that. Try again."],
  ])("a vote refused with %i %s says \"%s\" in a focused alert, keeps the comment and refetches the list", async (status, code, sentence) => {
    const requests = openAs("participant", chainsReply(1, [ASHA_CHAIN, BILAL_CHAIN]), {
      [ADJUDICATE_2]: refusal(status, code),
    });
    const user = userEvent.setup();

    const input = await screen.findByRole("textbox", { name: "Comment on Bilal's chain (optional)" });
    await user.type(input, "link 2");
    const listsBefore = sent(requests, CHAINS_1).length;
    await user.click(screen.getByRole("button", { name: "Challenge Bilal's chain" }));

    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain(sentence);
    expect(banner.textContent).not.toContain("server says");
    expect(document.activeElement).toBe(banner);
    expect((screen.getByRole("textbox", { name: "Comment on Bilal's chain (optional)" }) as HTMLInputElement).value).toBe("link 2");
    await waitFor(() => expect(sent(requests, CHAINS_1).length).toBeGreaterThan(listsBefore));
    expect(screen.queryByText(/Vote recorded/)).toBeNull();
  });

  it("a vote that cannot reach the server says so plainly", async () => {
    openAs("participant", chainsReply(1, [ASHA_CHAIN, BILAL_CHAIN]), {
      [ADJUDICATE_2]: "network-error",
    });
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Approve Bilal's chain" }));

    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain("Can't reach the game. Check your connection, then try again.");
    expect(document.activeElement).toBe(banner);
  });

  it("a vote refused because the teacher ruled shows the sentence and, once refetched, the ruling", async () => {
    const list = {
      chains: [ASHA_CHAIN, BILAL_CHAIN],
    };
    openAs("participant", async () => chainsReply(1, list.chains), {
      [ADJUDICATE_2]: async () => {
        list.chains = [
          ASHA_CHAIN,
          {
            ...BILAL_CHAIN,
            status: "approved",
            verdict: instructorVerdict(true, "Good story."),
          },
        ];
        return refusal(409, "ADJUDICATION_LOCKED_BY_INSTRUCTOR");
      },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Approve Bilal's chain" }));

    expect(await screen.findByText("Teacher ruled: Approved — Good story.")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("Your teacher has already ruled on this chain.");
    expect(screen.queryByRole("button", { name: "Approve Bilal's chain" })).toBeNull();
  });

  it("a later vote clears the refusal", async () => {
    let refuse = true;
    openAs("participant", chainsReply(1, [ASHA_CHAIN, BILAL_CHAIN]), {
      [ADJUDICATE_2]: async () => refuse
        ? refusal(409, "CONCURRENT_UPDATE_CONFLICT")
        : adjudicateReply(BILAL_CHAIN),
    });
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Approve Bilal's chain" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Try again.");
    refuse = false;
    await user.click(screen.getByRole("button", { name: "Approve Bilal's chain" }));

    expect(await screen.findByText("Vote recorded: approve.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("a vote refused with 403 FORBIDDEN_ROLE shows the no-seat screen", async () => {
    openAs("participant", chainsReply(1, [ASHA_CHAIN, BILAL_CHAIN]), {
      [ADJUDICATE_2]: refusal(403, "FORBIDDEN_ROLE"),
    });
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Approve Bilal's chain" }));

    expect(await screen.findByText("This browser tab holds no seat for this Game Session.")).toBeTruthy();
    expect(storedSeats().ses_1).toBeUndefined();
  });

  it("the teacher's ruling refused with 409 locked shows the locked sentence in a focused alert and keeps the feedback", async () => {
    const requests = openAs("instructor", chainsReply(1, [ASHA_CHAIN]), {
      [ADJUDICATE_1]: refusal(409, "ADJUDICATION_LOCKED_BY_INSTRUCTOR"),
    });
    const user = userEvent.setup();

    const feedback = await screen.findByRole("textbox", { name: "Feedback for the learner" }) as HTMLTextAreaElement;
    await user.type(feedback, "Every link holds.");
    const listsBefore = sent(requests, CHAINS_1).length;
    await user.click(screen.getByRole("button", { name: "Approve Asha's chain" }));

    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain("Your teacher has already ruled on this chain.");
    await waitFor(() => expect(document.activeElement).toBe(banner));
    expect((screen.getByRole("textbox", { name: "Feedback for the learner" }) as HTMLTextAreaElement).value).toBe("Every link holds.");
    await waitFor(() => expect(sent(requests, CHAINS_1).length).toBeGreaterThan(listsBefore));
    expect(screen.queryByText(/and locked\./)).toBeNull();
  });

  it("a ruling refused because another tab ruled first shows that ruling once the list is refetched", async () => {
    const list = {
      chains: [ASHA_CHAIN],
    };
    openAs("instructor", async () => chainsReply(1, list.chains), {
      [ADJUDICATE_1]: async () => {
        list.chains = [
          {
            ...ASHA_CHAIN,
            status: "rejected",
            verdict: instructorVerdict(false, "Ruled in the other tab."),
          },
        ];
        return refusal(409, "ADJUDICATION_LOCKED_BY_INSTRUCTOR");
      },
    });
    const user = userEvent.setup();

    await user.type(await screen.findByRole("textbox", { name: "Feedback for the learner" }), "Every link holds.");
    await user.click(screen.getByRole("button", { name: "Approve Asha's chain" }));

    expect(await screen.findByText("Your ruling: Not approved — Ruled in the other tab.")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("Your teacher has already ruled on this chain.");
  });
});
