import type { FakeAnswer, RecordedRequest } from "../../support/fake-fetch.ts";
import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { packDetail, packDetailReply } from "../../support/pack-fixtures.ts";
import { renderApp } from "../../support/render-app.tsx";
import { asha, bilal, cohortSummary, instructorAnalyticsReply, roundHeatmap, seatIn, stateReply } from "../../support/session-fixtures.ts";
import { sessionScreenReplies } from "../../support/session-replies.ts";

const STATE = "GET /api/v1/sessions/ses_1";
const ANALYTICS = "GET /api/v1/sessions/ses_1/analytics";
const PINNED_PACK = "GET /api/v1/packs/diabe-teach/versions/1.0.0";

// The pinned Pack Version: four topics, so a mean index of 0.5 reads "2 of 4 topics".
const PINNED = packDetail({
  id: "diabe-teach",
  version: "1.0.0",
  domains: [
    { id: "hormones", label: "Hormones", description: "." },
    { id: "organs", label: "Organs", description: "." },
    { id: "markers", label: "Markers", description: "." },
    { id: "cells", label: "Cells", description: "." },
  ],
});

const ROUND_1 = roundHeatmap(1, [
  ["Insulin", "GLUT4"],
  ["Liver", "HbA1c"],
], [
  [0, 1],
  [3, 4],
]);
const ROUND_2 = roundHeatmap(2, [
  ["Liver", "Insulin"],
  ["HbA1c", "GLUT4"],
], [
  [2, 4],
  [0, 0],
]);

const CLASS = cohortSummary({
  participantCount: 4,
  pretestCohortMeanPercentage: 45,
  posttestCohortMeanPercentage: 62.5,
  posttestWrongGuessMeanPercentage: 15,
  posttestIDontKnowMeanPercentage: 22.5,
  meanChainDiversityIndex: 0.5,
  roundNeglectHeatmaps: [ROUND_1, ROUND_2],
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function openResults(analytics: FakeAnswer) {
  seatIn("ses_1", "instructor");
  const requests = installFakeFetch(sessionScreenReplies("completed", "instructor", {
    [STATE]: stateReply("ses_1", "K7Q2MX", [asha, bilal], "completed", { phaseEndsAt: null }),
    [ANALYTICS]: analytics,
    [PINNED_PACK]: packDetailReply(PINNED),
  }));
  renderApp("/sessions/ses_1");
  return requests;
}

function sent(requests: RecordedRequest[], key: string): RecordedRequest[] {
  return requests.filter(r => `${r.method} ${r.path}` === key);
}

async function panel(heading: string): Promise<HTMLElement> {
  return (await screen.findByRole("heading", { name: heading, level: 2 })).closest("section") as HTMLElement;
}

function figures(region: HTMLElement): string[] {
  return within(region).getAllByRole("term").map(dt => `${dt.textContent}: ${dt.nextElementSibling?.textContent}`);
}

// A table's body as "row header | cell | cell" lines.
function tableRows(table: HTMLElement): string[] {
  return within(table).getAllByRole("row").slice(1).map(row =>
    [
      within(row).getByRole("rowheader"),
      ...within(row).getAllByRole("cell"),
    ].map(c => c.textContent).join(" | "));
}

describe("the teacher's class Results: the class before and after (react-results 04)", () => {
  it("shows the class's Pretest and Posttest means, the topics crossed and who is counted", async () => {
    const requests = openResults(instructorAnalyticsReply(CLASS));

    const tests = await panel("The class before and after");
    expect(screen.queryByText(/coming soon/i)).toBeNull();
    expect(within(tests).getByText("Covers 4 learners. Learners who left the game aren't counted.")).toBeTruthy();
    expect(figures(within(tests).getByRole("region", { name: "Pretest" }))).toEqual(["Mean correct: 45%"]);
    expect(figures(within(tests).getByRole("region", { name: "Posttest" }))).toEqual([
      "Mean correct: 63%",
      "Mean wrong guesses: 15%",
      "Mean \"I don't know\" answers: 23%",
    ]);
    expect(within(await panel("Chain Diversity Index")).getByText("Class average 2 of 4 topics")).toBeTruthy();
    const [analytics] = sent(requests, ANALYTICS);
    expect(analytics?.headers.authorization).toBe("Bearer cap.instructor");
  });

  it("explains blank means: no learner took the Pretest or the Posttest", async () => {
    openResults(instructorAnalyticsReply(cohortSummary({ participantCount: 1 })));

    const tests = await panel("The class before and after");
    expect(within(tests).getByText("Covers 1 learner. Learners who left the game aren't counted.")).toBeTruthy();
    const pretest = within(tests).getByRole("region", { name: "Pretest" });
    expect(within(pretest).getByText("No learner took the Pretest.")).toBeTruthy();
    expect(within(pretest).queryByRole("term")).toBeNull();
    const posttest = within(tests).getByRole("region", { name: "Posttest" });
    expect(within(posttest).getByText("No learner took the Posttest.")).toBeTruthy();
    expect(within(posttest).queryByRole("term")).toBeNull();
  });
});

describe("the teacher's class Results: the Board Neglect Heatmap per round (react-results 04)", () => {
  it("shows one table per round, each cell with the card's label and \"n of N\"", async () => {
    openResults(instructorAnalyticsReply(CLASS));

    const heatmaps = await panel("Board Neglect Heatmap");
    const tables = within(heatmaps).getAllByRole("table");
    expect(tables.map(t => t.getAttribute("aria-label") ?? t.querySelector("caption")?.textContent)).toEqual(["Round 1", "Round 2"]);
    expect(within(tables[0]!).getAllByRole("columnheader").map(h => h.textContent)).toEqual(["", "Column 1", "Column 2"]);
    expect(tableRows(tables[0]!)).toEqual([
      "Row 1 | Insulin0 of 4 | GLUT41 of 4",
      "Row 2 | Liver3 of 4 | HbA1c4 of 4",
    ]);
    expect(tableRows(tables[1]!)).toEqual([
      "Row 1 | Liver2 of 4 | Insulin4 of 4",
      "Row 2 | HbA1c0 of 4 | GLUT40 of 4",
    ]);
    expect(within(tables[0]!).queryByRole("button")).toBeNull();
  });

  it("shades each cell by the share of the class that never used its card, with a key", async () => {
    openResults(instructorAnalyticsReply(CLASS));

    const heatmaps = await panel("Board Neglect Heatmap");
    const [round1] = within(heatmaps).getAllByRole("table");
    const shades = within(round1!).getAllByRole("cell").map(c => c.getAttribute("data-shade"));
    // 0 of 4, 1 of 4, 3 of 4, 4 of 4.
    expect(shades).toEqual(["0", "1", "3", "4"]);
    const key = within(heatmaps).getByRole("list", { name: "Key" });
    expect(within(key).getAllByRole("listitem").map(li => li.textContent)).toEqual([
      "Every learner used it",
      "Up to a quarter never used it",
      "Up to half never used it",
      "Up to three quarters never used it",
      "More than three quarters never used it",
    ]);
  });

  it("says so when no board was dealt, keeps \"Start a new game\" and renders no learner report", async () => {
    openResults(instructorAnalyticsReply(cohortSummary()));

    const heatmaps = await panel("Board Neglect Heatmap");
    expect(within(heatmaps).getByText("No board was dealt in this game.")).toBeTruthy();
    expect(within(heatmaps).queryByRole("table")).toBeNull();
    expect(within(heatmaps).queryByRole("list", { name: "Key" })).toBeNull();
    expect(screen.getByRole("link", { name: "Start a new game" }).getAttribute("href")).toBe("/setup");
    expect(screen.queryByRole("heading", { name: "Keywords you never used" })).toBeNull();
    expect(screen.queryByRole("region", { name: "The change" })).toBeNull();
  });
});

describe("the teacher's class Results: a round no learner made a chain in (react-bug-batch 05)", () => {
  // Round 1: nobody used any card (4 of 4 everywhere). Round 2: one learner used Insulin.
  const EMPTY_ROUND_1 = roundHeatmap(1, [
    ["Insulin", "GLUT4"],
    ["Liver", "HbA1c"],
  ], [
    [4, 4],
    [4, 4],
  ]);
  const PLAYED_ROUND_2 = roundHeatmap(2, [
    ["Liver", "Insulin"],
    ["HbA1c", "GLUT4"],
  ], [
    [4, 3],
    [4, 4],
  ]);

  it("says so in place of the empty round's table, and keeps the played round's table and the key", async () => {
    openResults(instructorAnalyticsReply(cohortSummary({
      participantCount: 4,
      roundNeglectHeatmaps: [EMPTY_ROUND_1, PLAYED_ROUND_2],
    })));

    const heatmaps = await panel("Board Neglect Heatmap");
    expect(within(heatmaps).getByText("No learner made a chain in Round 1.")).toBeTruthy();
    expect(within(heatmaps).queryByText("No learner made a chain in Round 2.")).toBeNull();
    const tables = within(heatmaps).getAllByRole("table");
    expect(tables.map(t => t.querySelector("caption")?.textContent)).toEqual(["Round 2"]);
    expect(within(heatmaps).getByRole("list", { name: "Key" })).toBeTruthy();
    expect(within(heatmaps).getByText(/Each cell shows the keyword dealt there/)).toBeTruthy();
  });

  it("shows only the sentences, with no intro note or key, when no learner made a chain in any round", async () => {
    openResults(instructorAnalyticsReply(cohortSummary({
      participantCount: 4,
      roundNeglectHeatmaps: [
        EMPTY_ROUND_1,
        roundHeatmap(2, [
          ["Liver", "Insulin"],
          ["HbA1c", "GLUT4"],
        ], [
          [4, 4],
          [4, 4],
        ]),
      ],
    })));

    const heatmaps = await panel("Board Neglect Heatmap");
    expect(within(heatmaps).getByText("No learner made a chain in Round 1.")).toBeTruthy();
    expect(within(heatmaps).getByText("No learner made a chain in Round 2.")).toBeTruthy();
    expect(within(heatmaps).queryByRole("table")).toBeNull();
    expect(within(heatmaps).queryByRole("list", { name: "Key" })).toBeNull();
    expect(within(heatmaps).queryByText(/Each cell shows the keyword dealt there/)).toBeNull();
  });
});
