import type { PhaseIdentifier } from "../../../src/domain/session-phase.ts";
import type { FakeAnswer, RecordedRequest } from "../../support/fake-fetch.ts";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { renderApp } from "../../support/render-app.tsx";
import { asha, pinnedPackReplies, seatIn, SOLO_STATE, SOLO_TOKENS, soloCreateReply, stateReply } from "../../support/session-fixtures.ts";
import { sessionScreenReplies } from "../../support/session-replies.ts";

const ADVANCE = "POST /api/v1/sessions/ses_1/phase";

afterEach(() => {
  vi.unstubAllGlobals();
});

function sent(requests: RecordedRequest[], key: string): RecordedRequest[] {
  return requests.filter(request => `${request.method} ${request.path}` === key);
}

// Opens Asha's Solo Practice game (ses_1) in `phase` with her solo seat.
function openSoloGame(phase: PhaseIdentifier, overrides: Record<string, FakeAnswer> = {}) {
  seatIn("ses_1", "solo", asha);
  const requests = installFakeFetch(sessionScreenReplies(phase, "solo", overrides));
  renderApp("/sessions/ses_1");
  return requests;
}

describe("a solo seat's game screen (react-solo 02)", () => {
  it("in Pre-test, shows a short start screen without Room Code or roster, and \"Start the trial round →\" advances with the instructor token", async () => {
    const requests = openSoloGame("pretest", {
      [ADVANCE]: stateReply("ses_1", "K7Q2MX", [asha], "trial-orientation", SOLO_STATE),
      ...pinnedPackReplies(),
    });

    expect(await screen.findByRole("heading", { name: "Your Solo Practice game is ready" })).toBeTruthy();
    expect(screen.queryByText("Room code")).toBeNull();
    expect(screen.queryByText("K7Q2MX")).toBeNull();
    expect(screen.queryByRole("heading", { name: "In the room" })).toBeNull();

    await userEvent.setup().click(screen.getByRole("button", { name: "Start the trial round →" }));

    expect(await screen.findByRole("region", { name: "Worked examples" })).toBeTruthy();
    const advances = sent(requests, ADVANCE);
    expect(advances).toHaveLength(1);
    expect(advances[0]!.headers.authorization).toBe(`Bearer ${SOLO_TOKENS.instructorToken}`);
  });

  it("in the trial round, Next sends the instructor token; there is no Leave, no timer and no +1 min", async () => {
    const requests = openSoloGame("trial-orientation", {
      [ADVANCE]: () => new Promise(() => {}),
    });

    const bar = await screen.findByRole("region", { name: "Game controls" });
    expect(screen.getByText("Solo Practice · Trial round")).toBeTruthy();
    expect(within(bar).getByRole("button", { name: "End game" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Leave game" })).toBeNull();
    expect(screen.queryByRole("timer", { name: "Phase timer" })).toBeNull();
    expect(screen.queryByRole("button", { name: "+1 min" })).toBeNull();

    await userEvent.setup().click(within(bar).getByRole("button", { name: "Start Round 1 →" }));

    await waitFor(() => expect(sent(requests, ADVANCE)).toHaveLength(1));
    expect(sent(requests, ADVANCE)[0]!.headers.authorization).toBe(`Bearer ${SOLO_TOKENS.instructorToken}`);
    // The state is still read as the learner.
    sent(requests, "GET /api/v1/sessions/ses_1").forEach((read) => {
      expect(read.headers.authorization).toBe(`Bearer ${SOLO_TOKENS.participantToken}`);
    });
  });
});

describe("start Solo Practice when the advance into the trial round fails (react-solo 02)", () => {
  it("still opens the game, on the solo start screen", async () => {
    const player = { participantId: "par_solo", displayName: "Player" };
    installFakeFetch({
      "POST /api/v1/sessions": soloCreateReply("ses_9", "K7Q2MX", player),
      "POST /api/v1/sessions/ses_9/phase": "network-error",
      "GET /api/v1/sessions/ses_9": stateReply("ses_9", "K7Q2MX", [player], "pretest", SOLO_STATE),
    });
    const user = userEvent.setup();
    const { router } = renderApp("/login");

    await user.click(screen.getByRole("button", { name: "Start Solo Practice" }));

    expect(await screen.findByRole("heading", { name: "Your Solo Practice game is ready" })).toBeTruthy();
    expect(router.state.location.pathname).toBe("/sessions/ses_9");
    expect(screen.getByRole("button", { name: "Start the trial round →" })).toBeTruthy();
  });
});
