import type { PhaseIdentifier } from "../../../src/domain/session-phase.ts";
import type { FakeAnswer, FakeReply, RecordedRequest } from "../../support/fake-fetch.ts";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { renderApp } from "../../support/render-app.tsx";
import { asha, cohortSummary, learnerAnalyticsReply, learnerReport, seatIn, SOLO_STATE, SOLO_TOKENS, stageSummary, stateReply } from "../../support/session-fixtures.ts";
import { sessionScreenReplies } from "../../support/session-replies.ts";

const ADVANCE = "POST /api/v1/sessions/ses_1/phase";
const END = "POST /api/v1/sessions/ses_1/end";
const ANALYTICS = "GET /api/v1/sessions/ses_1/analytics";

const INSTRUCTOR = `Bearer ${SOLO_TOKENS.instructorToken}`;
const PLAYER = `Bearer ${SOLO_TOKENS.participantToken}`;

afterEach(() => {
  vi.unstubAllGlobals();
});

function sent(requests: RecordedRequest[], key: string): RecordedRequest[] {
  return requests.filter(request => `${request.method} ${request.path}` === key);
}

// Asha's Solo Practice game after the end call: `completed`.
function ended(): FakeReply {
  return stateReply("ses_1", "K7Q2MX", [asha], "completed", SOLO_STATE);
}

// Opens Asha's Solo Practice game (ses_1) in `phase` with her solo seat. Ending the game shows her Results,
// so the Results routes are served too.
function openSoloGame(phase: PhaseIdentifier, overrides: Record<string, FakeAnswer> = {}) {
  seatIn("ses_1", "solo", asha);
  const requests = installFakeFetch({
    ...sessionScreenReplies("completed", "solo"),
    ...sessionScreenReplies(phase, "solo", overrides),
  });
  renderApp("/sessions/ses_1");
  return requests;
}

describe("a solo game ends in the player's own Results (react-solo 04)", () => {
  it("round 2's summary Next ends the game with the instructor token and shows the player's Results", async () => {
    const requests = openSoloGame("round-2:round-summary", {
      [END]: ended(),
    });
    const bar = await screen.findByRole("region", { name: "Game controls" });

    await userEvent.setup().click(within(bar).getByRole("button", { name: "Show results →" }));

    expect(await screen.findByRole("heading", { name: "Keywords you never used" })).toBeTruthy();
    expect(screen.getByText("Solo Practice · Results", { selector: ".phase-pill" })).toBeTruthy();
    expect(sent(requests, END)).toHaveLength(1);
    expect(sent(requests, END)[0]!.headers.authorization).toBe(INSTRUCTOR);
    expect(sent(requests, ADVANCE)).toHaveLength(0);
    await waitFor(() => expect(sent(requests, ANALYTICS).length).toBeGreaterThan(0));
    expect(sent(requests, ANALYTICS)[0]!.headers.authorization).toBe(PLAYER);
  });
});

describe("the solo player's Results: their own report, no class (react-solo 04)", () => {
  it("shows the tests as not taken and the topics crossed, with no class average anywhere", async () => {
    openSoloGame("completed");

    expect(await screen.findByText("You didn't take the Pretest, so there are no test results to show.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Chain Diversity Index" })).toBeTruthy();
    expect(screen.queryByText(/class/i)).toBeNull();
  });

  it("gives the test figures as the player's own, should they ever have taken the tests, without class averages", async () => {
    // A cohort of one: every mean is the player's own number (solo-practice-api-contract §2.5).
    openSoloGame("completed", {
      [ANALYTICS]: learnerAnalyticsReply(
        learnerReport(asha, {
          pretest: stageSummary("pretest", { correct: 4, wrong: 4, iDontKnow: 2 }),
          posttest: stageSummary("posttest", { correct: 6, wrong: 1, iDontKnow: 3 }),
        }),
        cohortSummary({
          participantCount: 1,
          pretestCohortMeanPercentage: 40,
          posttestCohortMeanPercentage: 60,
          posttestWrongGuessMeanPercentage: 10,
          posttestIDontKnowMeanPercentage: 30,
        }),
      ),
    });

    const posttest = await screen.findByRole("region", { name: "Posttest" });
    expect(within(posttest).getAllByRole("term").map(dt => `${dt.textContent}: ${dt.nextElementSibling?.textContent}`)).toEqual([
      "Correct: 60%",
      "Wrong guesses: 1 of 10 (10%)",
      "\"I don't know\" answers: 3 of 10 (30%)",
      "Uncertainty Calibration: 0.75",
    ]);
    expect(screen.queryByText(/class/i)).toBeNull();
  });
});

describe("the solo player ends their game and practises again (react-solo 04)", () => {
  it("asks \"End your practice game?\" at any phase, then ends it with the instructor token into Results", async () => {
    const requests = openSoloGame("round-1:chain-mapping", {
      [END]: ended(),
    });
    const user = userEvent.setup();
    const bar = await screen.findByRole("region", { name: "Game controls" });

    await user.click(within(bar).getByRole("button", { name: "End game" }));
    const confirm = within(bar).getByRole("group", { name: "End your practice game?" });
    expect(screen.queryByText(/for everyone/)).toBeNull();
    await user.click(within(confirm).getByRole("button", { name: "Yes, end it" }));

    expect(await screen.findByRole("heading", { name: "Keywords you never used" })).toBeTruthy();
    expect(sent(requests, END)).toHaveLength(1);
    expect(sent(requests, END)[0]!.headers.authorization).toBe(INSTRUCTOR);
  });

  it("offers \"Practise again\" at Results, back to Solo Practice on /login, and no \"Start a new game\"", async () => {
    openSoloGame("completed");

    const link = await screen.findByRole("link", { name: "Practise again" });
    expect(link.getAttribute("href")).toBe("/login");
    expect(screen.queryByRole("link", { name: "Start a new game" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Game controls" })).toBeNull();

    await userEvent.setup().click(link);

    expect(await screen.findByRole("form", { name: "Solo Practice" })).toBeTruthy();
  });
});

describe("a solo game is never left in Post-test or the survey (react-solo 04)", () => {
  it("from Post-test, \"Show results →\" ends the game into Results; the screen says the phase is not played", async () => {
    const requests = openSoloGame("posttest", {
      [END]: ended(),
    });
    const bar = await screen.findByRole("region", { name: "Game controls" });
    expect(screen.getByText("Solo Practice has no Post-test or feedback survey. Go on to see your results.")).toBeTruthy();
    expect(screen.queryByText(/coming soon/)).toBeNull();

    await userEvent.setup().click(within(bar).getByRole("button", { name: "Show results →" }));

    expect(await screen.findByRole("heading", { name: "Keywords you never used" })).toBeTruthy();
    expect(sent(requests, END)[0]!.headers.authorization).toBe(INSTRUCTOR);
  });

  it("from the feedback survey, \"Finish the game →\" advances into Results with the instructor token", async () => {
    const requests = openSoloGame("feedback-survey", {
      [ADVANCE]: ended(),
    });
    const bar = await screen.findByRole("region", { name: "Game controls" });
    expect(screen.getByText("Solo Practice has no Post-test or feedback survey. Go on to see your results.")).toBeTruthy();
    expect(screen.queryByRole("form")).toBeNull();

    await userEvent.setup().click(within(bar).getByRole("button", { name: "Finish the game →" }));

    expect(await screen.findByRole("heading", { name: "Keywords you never used" })).toBeTruthy();
    expect(sent(requests, ADVANCE)[0]!.headers.authorization).toBe(INSTRUCTOR);
    expect(sent(requests, END)).toHaveLength(0);
  });
});
