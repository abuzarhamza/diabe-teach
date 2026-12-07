import type { FakeAnswer, RecordedRequest } from "../../support/fake-fetch.ts";
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeClock } from "../../support/fake-clock.ts";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { packDetail, packDetailReply } from "../../support/pack-fixtures.ts";
import { renderApp } from "../../support/render-app.tsx";
import { asha, bilal, seatIn, stateReply } from "../../support/session-fixtures.ts";
import { sessionScreenReplies } from "../../support/session-replies.ts";

const STATE = "GET /api/v1/sessions/ses_1";
const ADVANCE = "POST /api/v1/sessions/ses_1/phase";
const PINNED_PACK = "GET /api/v1/packs/diabe-teach/versions/1.0.0";

const chenLeft = {
  participantId: "par_chen",
  displayName: "Chen",
  leftAt: "2026-12-05T10:05:00.000Z",
  surveySubmitted: false,
};

const daraAnsweredThenLeft = {
  participantId: "par_dara",
  displayName: "Dara",
  leftAt: "2026-12-05T10:06:00.000Z",
  surveySubmitted: true,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

function sent(requests: RecordedRequest[], key: string): RecordedRequest[] {
  return requests.filter(r => `${r.method} ${r.path}` === key);
}

function openTeacherSurvey(replies: Record<string, FakeAnswer> = {}) {
  seatIn("ses_1", "instructor");
  const requests = installFakeFetch(sessionScreenReplies("feedback-survey", "instructor", replies));
  renderApp("/sessions/ses_1");
  return requests;
}

describe("the teacher sees who has answered (react-survey 04)", () => {
  it("shows \"N of M learners have answered.\" in a polite live region, ticks who answered, marks departed learners without counting them, and never shows answers", async () => {
    const requests = openTeacherSurvey({
      [STATE]: stateReply("ses_1", "K7Q2MX", [
        { ...asha, surveySubmitted: true },
        bilal,
        chenLeft,
        daraAnsweredThenLeft,
      ], "feedback-survey", {
        phaseEndsAt: null,
      }),
    });

    const summary = await screen.findByText("1 of 2 learners have answered.");
    expect(summary.getAttribute("aria-live")).toBe("polite");
    expect(screen.queryByText(/coming soon/i)).toBeNull();

    // The roster lists everyone in state order, ticking who answered and marking who left.
    const roster = screen.getByRole("list", { name: "Learners" });
    const items = within(roster).getAllByRole("listitem");
    expect(items).toHaveLength(4);
    expect(items[0]?.textContent).toContain("Asha");
    expect(items[0]?.textContent).toContain("✓");
    expect(items[1]?.textContent).toContain("Bilal");
    expect(items[1]?.textContent).not.toContain("✓");
    expect(items[2]?.textContent).toContain("Chen (left)");
    expect(items[2]?.textContent).not.toContain("✓");
    expect(items[3]?.textContent).toContain("Dara (left)");
    expect(items[3]?.textContent).toContain("✓");

    // No answers, ratings, comments or survey statements are ever shown to the teacher.
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByText("The game helped me link concepts.")).toBeNull();
    expect(screen.queryByText(/highly agree/i)).toBeNull();

    // Control bar keeps "Finish the game →" and teacher-paced note.
    const bar = screen.getByRole("region", { name: "Game controls" });
    expect(within(bar).getByRole("button", { name: "Finish the game →" })).toBeTruthy();
    expect(within(bar).getByRole("timer", { name: "Phase timer" }).textContent).toBe("Teacher-paced");
    expect(sent(requests, "GET /api/v1/packs/diabe-teach/versions/1.0.0")).toHaveLength(1);
  });

  it("keeps the countdown timer in the control bar when the survey phase has a deadline", async () => {
    const clock = installFakeClock("2026-12-05T10:02:00.000Z");
    try {
      openTeacherSurvey({
        [STATE]: stateReply("ses_1", "K7Q2MX", [asha, bilal], "feedback-survey", {
          phaseStartedAt: "2026-12-05T10:00:00.000Z",
          phaseEndsAt: "2026-12-05T10:05:00.000Z",
        }),
      });

      expect(await screen.findByText("0 of 2 learners have answered.")).toBeTruthy();
      const bar = screen.getByRole("region", { name: "Game controls" });
      expect(within(bar).getByRole("timer", { name: "Phase timer" }).textContent).toBe("03:00");
      expect(within(bar).getByRole("button", { name: "Finish the game →" })).toBeTruthy();
    }
    finally {
      clock.restore();
    }
  });

  it("shows 0 of 0 and the empty-room note when no learners joined", async () => {
    openTeacherSurvey({
      [STATE]: stateReply("ses_1", "K7Q2MX", [], "feedback-survey", {
        phaseEndsAt: null,
      }),
    });

    expect(await screen.findByText("0 of 0 learners have answered.")).toBeTruthy();
    expect(screen.getByText("No one has joined yet. Share room code K7Q2MX.")).toBeTruthy();
  });

  it("lets the teacher click \"Finish the game →\" to move into class Results", async () => {
    seatIn("ses_1", "instructor");
    const requests = installFakeFetch({
      ...sessionScreenReplies("completed", "instructor"),
      ...sessionScreenReplies("feedback-survey", "instructor", {
        [ADVANCE]: stateReply("ses_1", "K7Q2MX", [
          { ...asha, surveySubmitted: true },
        ], "completed", {
          phaseEndsAt: null,
        }),
      }),
    });
    renderApp("/sessions/ses_1");

    expect(await screen.findByText("0 of 1 learners have answered.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Finish the game →" }));

    expect(await screen.findByRole("heading", { name: "Board Neglect Heatmap" })).toBeTruthy();
    expect(sent(requests, ADVANCE).map(r => r.body)).toEqual([
      { action: "advance" },
    ]);
  });
});

describe("packs with no feedback survey for the teacher (react-survey 04)", () => {
  it.each([
    ["null perceptionSurvey", null],
    [
      "empty survey items",
      { items: [] },
    ],
  ])("for a pack with %s, shows the no-survey notice and keeps \"Finish the game →\"", async (_label, perceptionSurvey) => {
    const requests = openTeacherSurvey({
      [STATE]: stateReply("ses_1", "K7Q2MX", [asha, bilal], "feedback-survey", {
        packId: "thyroid-basics",
        packVersion: "2.3.0",
        phaseEndsAt: null,
      }),
      "GET /api/v1/packs/thyroid-basics/versions/2.3.0": packDetailReply(packDetail({
        id: "thyroid-basics",
        version: "2.3.0",
        perceptionSurvey,
      })),
    });

    expect(await screen.findByText("This game has no feedback survey.")).toBeTruthy();
    expect(screen.queryByText(/learners have answered/i)).toBeNull();
    expect(screen.queryByRole("list", { name: "Learners" })).toBeNull();
    expect(screen.getByRole("button", { name: "Finish the game →" })).toBeTruthy();
    expect(sent(requests, "GET /api/v1/packs/thyroid-basics/versions/2.3.0")).toHaveLength(1);
    expect(sent(requests, PINNED_PACK)).toHaveLength(0);
  });
});
