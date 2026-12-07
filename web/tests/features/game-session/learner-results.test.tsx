import type { FakeAnswer, FakeReply, RecordedRequest } from "../../support/fake-fetch.ts";
import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { packDetail, packDetailReply } from "../../support/pack-fixtures.ts";
import { renderApp } from "../../support/render-app.tsx";
import { asha, bilal, cohortSummary, learnerAnalyticsReply, learnerReport, roundHeatmap, seatIn, stageSummary, stateReply } from "../../support/session-fixtures.ts";
import { sessionScreenReplies } from "../../support/session-replies.ts";

const STATE = "GET /api/v1/sessions/ses_1";
const ANALYTICS = "GET /api/v1/sessions/ses_1/analytics";
const PINNED_PACK = "GET /api/v1/packs/diabe-teach/versions/1.0.0";

// The Pack Version the game was played with: three topics, the test board's cards (boardView's ids).
const PINNED = packDetail({
  id: "diabe-teach",
  version: "1.0.0",
  domains: [
    { id: "hormones", label: "Hormones", description: "Signals." },
    { id: "organs", label: "Organs", description: "Where it happens." },
    { id: "markers", label: "Markers", description: "What we measure." },
  ],
  cards: [
    {
      id: "insulin",
      verbatimLabel: "Insulin",
      displayLabel: "Insulin",
      aliases: [],
      domainId: "hormones",
      summary: ".",
    },
    {
      id: "glucagon",
      verbatimLabel: "Glucagon",
      displayLabel: "Glucagon (pinned)",
      aliases: [],
      domainId: "hormones",
      summary: ".",
    },
    {
      id: "liver",
      verbatimLabel: "Liver",
      displayLabel: "Liver",
      aliases: [],
      domainId: "organs",
      summary: ".",
    },
    {
      id: "hba1c",
      verbatimLabel: "Glycated haemoglobin",
      displayLabel: "HbA1c",
      aliases: [],
      domainId: "markers",
      summary: ".",
    },
  ],
});

const PRETEST = stageSummary("pretest", { correct: 4, wrong: 4, iDontKnow: 2 });
const POSTTEST = stageSummary("posttest", { correct: 6, wrong: 1, iDontKnow: 3 });

const CLASS = cohortSummary({
  pretestCohortMeanPercentage: 45,
  posttestCohortMeanPercentage: 62.5,
  posttestWrongGuessMeanPercentage: 15,
  posttestIDontKnowMeanPercentage: 22.5,
  meanChainDiversityIndex: 0.5,
  roundNeglectHeatmaps: [
    roundHeatmap(1, undefined, [
      [1, 2, 0],
    ]),
  ],
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function openResults(analytics: FakeAnswer, replies: Record<string, FakeAnswer> = {}) {
  seatIn("ses_1", "participant", asha);
  const requests = installFakeFetch(sessionScreenReplies("completed", "participant", {
    [STATE]: stateReply("ses_1", "K7Q2MX", [asha, bilal], "completed", { phaseEndsAt: null }),
    [ANALYTICS]: analytics,
    [PINNED_PACK]: packDetailReply(PINNED),
    ...replies,
  }));
  renderApp("/sessions/ses_1");
  return requests;
}

function sent(requests: RecordedRequest[], key: string): RecordedRequest[] {
  return requests.filter(r => `${r.method} ${r.path}` === key);
}

function panel(heading: string): HTMLElement {
  return screen.getByRole("heading", { name: heading, level: 2 }).closest("section") as HTMLElement;
}

// A description list's figures as "term: value" lines.
function figures(region: HTMLElement): string[] {
  return within(region).getAllByRole("term").map(dt => `${dt.textContent}: ${dt.nextElementSibling?.textContent}`);
}

describe("the learner's Results: the two tests (react-results 03)", () => {
  it("shows Pretest and Posttest side by side with class averages, then the change in signed points", async () => {
    openResults(learnerAnalyticsReply(learnerReport(asha, { pretest: PRETEST, posttest: POSTTEST }), CLASS));

    const tests = await screen.findByRole("heading", { name: "Pretest and Posttest" }).then(h => h.closest("section") as HTMLElement);
    expect(screen.queryByText(/coming soon/i)).toBeNull();
    expect(within(tests).getByText("Here is how your Posttest compares with your Pretest.")).toBeTruthy();
    expect(figures(within(tests).getByRole("region", { name: "Pretest" }))).toEqual([
      "Correct: 40%Class average 45%",
      "Wrong guesses: 4 of 10 (40%)",
      "\"I don't know\" answers: 2 of 10 (20%)",
      "Uncertainty Calibration: 0.33",
    ]);
    const posttest = within(tests).getByRole("region", { name: "Posttest" });
    expect(figures(posttest)).toEqual([
      "Correct: 60%Class average 63%",
      "Wrong guesses: 1 of 10 (10%)Class average 15%",
      "\"I don't know\" answers: 3 of 10 (30%)Class average 23%",
      "Uncertainty Calibration: 0.75",
    ]);
    expect(within(posttest).getByText(/^Of the 4 answers you didn't get right, you said "I don't know" for 3 instead of guessing/)).toBeTruthy();
    expect(figures(within(tests).getByRole("region", { name: "The change" }))).toEqual([
      "Knowledge gain: +20 pointsPosttest correct minus Pretest correct",
      "Guessing reduction: +30 pointsPretest wrong guesses minus Posttest wrong guesses",
    ]);
  });

  it("says when the Pretest wasn't taken, with no empty boxes", async () => {
    openResults(learnerAnalyticsReply(learnerReport(asha), CLASS));

    const tests = await screen.findByRole("heading", { name: "Pretest and Posttest" }).then(h => h.closest("section") as HTMLElement);
    expect(within(tests).getByText("You didn't take the Pretest, so there are no test results to show.")).toBeTruthy();
    expect(within(tests).queryByRole("region")).toBeNull();
  });

  it("shows the Pretest alone, with no change to show yet", async () => {
    openResults(learnerAnalyticsReply(learnerReport(asha, { pretest: PRETEST }), CLASS));

    const tests = await screen.findByRole("heading", { name: "Pretest and Posttest" }).then(h => h.closest("section") as HTMLElement);
    expect(within(tests).getByText("Only the Pretest was taken, so there's no change to show yet.")).toBeTruthy();
    expect(figures(within(tests).getByRole("region", { name: "Pretest" }))[0]).toBe("Correct: 40%Class average 45%");
    expect(within(within(tests).getByRole("region", { name: "Posttest" })).getByText("Not taken.")).toBeTruthy();
    expect(within(tests).queryByRole("region", { name: "The change" })).toBeNull();
  });

  it("hides the tests for a pack with no assessment", async () => {
    openResults(learnerAnalyticsReply(learnerReport(asha, {
      pretest: stageSummary("pretest", { correct: 0, wrong: 0, iDontKnow: 0 }),
    }), CLASS));

    const tests = await screen.findByRole("heading", { name: "Pretest and Posttest" }).then(h => h.closest("section") as HTMLElement);
    expect(within(tests).getByText("This pack has no Pretest or Posttest, so there are no test results to show.")).toBeTruthy();
    expect(within(tests).queryByRole("region")).toBeNull();
    expect(screen.queryByText(/0%/)).toBeNull();
  });
});

describe("the learner's Results: topics and keywords (react-results 03)", () => {
  it("gives the topics crossed out of the pinned pack's topics, beside the class average", async () => {
    openResults(learnerAnalyticsReply(learnerReport(asha, { chainDiversityIndex: 2 / 3 }), CLASS));

    await screen.findByRole("heading", { name: "Chain Diversity Index" });
    expect(within(panel("Chain Diversity Index")).getByText("Your approved chains crossed 2 of 3 topics.")).toBeTruthy();
    expect(within(panel("Chain Diversity Index")).getByText("Class average 2 of 3 topics")).toBeTruthy();
  });

  it("says only approved chains count when none crossed a topic", async () => {
    openResults(learnerAnalyticsReply(learnerReport(asha), CLASS));

    await screen.findByRole("heading", { name: "Chain Diversity Index" });
    expect(within(panel("Chain Diversity Index")).getByText("Your approved chains crossed 0 of 3 topics. Only approved chains count: a chain still to check or not approved crosses none.")).toBeTruthy();
  });

  it("groups the keywords never used by topic, named from the pinned Pack Version", async () => {
    const requests = openResults(learnerAnalyticsReply(learnerReport(asha, {
      neglectedKeywordIds: [
        "hba1c",
        "glucagon",
        "liver",
        "mystery-card",
        "insulin",
      ],
    }), CLASS));

    await screen.findByRole("heading", { name: "Keywords you never used" });
    const keywords = panel("Keywords you never used");
    const groups = within(keywords).getAllByRole("region").map(g => [
      within(g).getByRole("heading").textContent,
      within(g).getAllByRole("listitem").map(li => li.textContent),
    ]);
    expect(groups).toEqual([
      [
        "Hormones",
        ["Glucagon (pinned)", "Insulin"],
      ],
      [
        "Organs",
        ["Liver"],
      ],
      [
        "Markers",
        ["HbA1c"],
      ],
      [
        "Other keywords",
        ["mystery-card"],
      ],
    ]);
    expect(sent(requests, PINNED_PACK)).toHaveLength(1);
    expect(sent(requests, "GET /api/v1/packs/diabe-teach")).toHaveLength(0);
  });

  it("says well done when every keyword was used", async () => {
    openResults(learnerAnalyticsReply(learnerReport(asha), CLASS));

    await screen.findByRole("heading", { name: "Keywords you never used" });
    expect(within(panel("Keywords you never used")).getByText("You used every keyword on the board in a chain. Well done!")).toBeTruthy();
  });
});

describe("the learner's Results: privacy, polling and refusals (react-results 03)", () => {
  it("shows no heatmap and no classmate's data", async () => {
    openResults(learnerAnalyticsReply(learnerReport(asha, { pretest: PRETEST, posttest: POSTTEST }), CLASS));

    await screen.findByRole("heading", { name: "Keywords you never used" });
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByText(/heatmap/i)).toBeNull();
    expect(screen.queryByText(/Bilal/)).toBeNull();
    expect(screen.queryByText(/of 2\b/)).toBeNull();
  });

  it("still shows the report to a learner who left, out of the class averages", async () => {
    openResults(learnerAnalyticsReply(learnerReport(asha), CLASS), {
      [STATE]: stateReply("ses_1", "K7Q2MX", [
        { ...asha, leftAt: "2026-11-27T09:30:00.000Z" },
        bilal,
      ], "completed", { phaseEndsAt: null }),
    });

    expect(await screen.findByRole("heading", { name: "Keywords you never used" })).toBeTruthy();
    expect(screen.getByText("You left the game, so your numbers are not in the class averages.")).toBeTruthy();
  });

  it("works out the results first, shows a failed read and polls with the learner's token until it succeeds", { timeout: 12000 }, async () => {
    let calls = 0;
    const requests = openResults(async (): Promise<FakeReply> => {
      calls += 1;
      return calls === 1
        ? {
            status: 500,
            body: { code: "INTERNAL_ERROR", message: "Something went wrong.", details: null },
          }
        : learnerAnalyticsReply(learnerReport(asha, { chainDiversityIndex: 1 / 3 }), CLASS);
    });

    expect(await screen.findByText("Working out your results…")).toBeTruthy();
    expect(await screen.findByText("Your results couldn't be read just now. Trying again in a few seconds.")).toBeTruthy();
    expect(await screen.findByText("Your approved chains crossed 1 of 3 topics.", {}, { timeout: 7000 })).toBeTruthy();
    expect(screen.queryByText("Your results couldn't be read just now. Trying again in a few seconds.")).toBeNull();
    const polls = sent(requests, ANALYTICS);
    expect(polls.length).toBeGreaterThanOrEqual(2);
    polls.forEach(poll => expect(poll.headers.authorization).toBe("Bearer cap.par_asha"));
  });

  it("shows the no-seat screen on a 403 FORBIDDEN_ROLE", async () => {
    openResults({
      status: 403,
      body: { code: "FORBIDDEN_ROLE", message: "The token belongs to another session.", details: null },
    });

    expect(await screen.findByRole("heading", { name: "You haven't joined this game" })).toBeTruthy();
    await waitFor(() => expect(sessionStorage.getItem("cc-session-seats-v1")).toBe("{}"));
  });
});
