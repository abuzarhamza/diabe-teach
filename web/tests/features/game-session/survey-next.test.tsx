import type { PhaseIdentifier, SessionRole } from "../../../src/domain/session-phase.ts";
import type { FakeAnswer, FakeReply, RecordedRequest } from "../../support/fake-fetch.ts";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { renderApp } from "../../support/render-app.tsx";
import { asha, seatIn, stateReply } from "../../support/session-fixtures.ts";
import { sessionScreenReplies } from "../../support/session-replies.ts";

const STATE = "GET /api/v1/sessions/ses_1";
const ADVANCE = "POST /api/v1/sessions/ses_1/phase";
const END = "POST /api/v1/sessions/ses_1/end";

const WAITING = "Round play is over. Your teacher will start the feedback survey next.";

afterEach(() => {
  vi.unstubAllGlobals();
});

function sent(requests: RecordedRequest[], key: string): RecordedRequest[] {
  return requests.filter(request => `${request.method} ${request.path}` === key);
}

function moved(phase: PhaseIdentifier, includeSurvey: boolean): FakeReply {
  return stateReply("ses_1", "K7Q2MX", [asha], phase, { phaseEndsAt: null, includeSurvey });
}

// The game screen in `phase` for a `role` seat, in a game with or without the feedback survey. Ending the
// game shows the class Results, so the Results routes are served too.
function openGame(role: SessionRole, phase: PhaseIdentifier, includeSurvey: boolean, actions: Record<string, FakeAnswer> = {}) {
  seatIn("ses_1", role, role === "participant"
    ? asha
    : null);
  const requests = installFakeFetch({
    ...sessionScreenReplies("completed", role),
    ...sessionScreenReplies(phase, role, {
      [STATE]: stateReply("ses_1", "K7Q2MX", [asha], phase, {
        phaseEndsAt: null,
        includeSurvey,
        ...(phase === "round-2:round-summary" && { activeRoundNumber: 2 }),
      }),
      ...actions,
    }),
  });
  renderApp("/sessions/ses_1");
  return requests;
}

describe("round 2's end follows the teacher's survey choice (react-survey 02)", () => {
  it("with the survey, advances twice in sequence, through Post-test into the feedback survey", async () => {
    let answerFirst: (reply: FakeReply) => void = () => {};
    const replies: (() => Promise<FakeReply>)[] = [
      () => new Promise((resolve) => {
        answerFirst = resolve;
      }),
      async () => moved("feedback-survey", true),
    ];
    const requests = openGame("instructor", "round-2:round-summary", true, {
      [ADVANCE]: async () => replies.shift()!(),
    });

    fireEvent.click(await screen.findByRole("button", { name: "Start the feedback survey →" }));

    await waitFor(() => expect(sent(requests, ADVANCE)).toHaveLength(1));
    answerFirst(moved("posttest", true));

    expect(await screen.findByRole("button", { name: "Finish the game →" })).toBeTruthy();
    expect(screen.getByText("Feedback survey", { selector: ".phase-pill" })).toBeTruthy();
    expect(sent(requests, ADVANCE).map(request => request.body)).toEqual([
      { action: "advance" },
      { action: "advance" },
    ]);
    expect(sent(requests, END)).toHaveLength(0);
  });

  it("without the survey, ends the game with one click into Results", async () => {
    const requests = openGame("instructor", "round-2:round-summary", false, {
      [END]: moved("completed", false),
    });

    fireEvent.click(await screen.findByRole("button", { name: "Show results →" }));

    expect(await screen.findByRole("heading", { name: "Board Neglect Heatmap" })).toBeTruthy();
    expect(sent(requests, END)).toHaveLength(1);
    expect(sent(requests, ADVANCE)).toHaveLength(0);
  });
});

describe("post-test is a waiting card on the way to the feedback survey (react-survey 02)", () => {
  it.each<SessionRole>(["participant", "instructor"])("shows the %s the waiting card, not \"coming soon\"", async (role) => {
    openGame(role, "posttest", true);

    expect(await screen.findByText(WAITING)).toBeTruthy();
    expect(screen.queryByText(/coming soon/)).toBeNull();
  });

  it("gives the teacher \"Start the feedback survey →\", which advances once into the survey", async () => {
    const requests = openGame("instructor", "posttest", true, {
      [ADVANCE]: moved("feedback-survey", true),
    });

    fireEvent.click(await screen.findByRole("button", { name: "Start the feedback survey →" }));

    expect(await screen.findByRole("button", { name: "Finish the game →" })).toBeTruthy();
    expect(sent(requests, ADVANCE)).toHaveLength(1);
  });

  it("gives the teacher \"Show results →\" in a game without the survey, which ends the game", async () => {
    const requests = openGame("instructor", "posttest", false, {
      [END]: moved("completed", false),
    });

    fireEvent.click(await screen.findByRole("button", { name: "Show results →" }));

    expect(await screen.findByRole("heading", { name: "Board Neglect Heatmap" })).toBeTruthy();
    expect(sent(requests, END)).toHaveLength(1);
    expect(sent(requests, ADVANCE)).toHaveLength(0);
  });
});
