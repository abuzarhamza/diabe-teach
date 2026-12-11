import type { Learner } from "../../support/session-fixtures.ts";
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { renderApp } from "../../support/render-app.tsx";
import { asha, bilal, seatIn, stateReply } from "../../support/session-fixtures.ts";
import { sessionScreenReplies } from "../../support/session-replies.ts";

const WAITING = "Waiting for classmates to join…";
const KEEP_TAB_OPEN = "Keep this tab open. The game screen opens by itself when your teacher starts.";

afterEach(() => {
  vi.unstubAllGlobals();
});

// Opens the Lobby of ses_1 with `learners` in the room, for the teacher or for Asha.
async function openLobby(role: "instructor" | "participant", learners: Learner[]) {
  seatIn("ses_1", role, role === "participant"
    ? asha
    : null);
  installFakeFetch(sessionScreenReplies("pretest", role, {
    "GET /api/v1/sessions/ses_1": stateReply("ses_1", "K7Q2MX", learners, "pretest", { phaseEndsAt: null }),
  }));
  renderApp("/sessions/ses_1");
  await screen.findByRole("list", { name: "In the room" });
}

describe("the Lobby speaks to the right person (react-bug-batch 03)", () => {
  it("tells the teacher it is waiting for classmates while nobody has joined", async () => {
    await openLobby("instructor", []);

    expect(screen.getByText(WAITING)).toBeTruthy();
  });

  it("stops waiting for classmates on the teacher's screen once one learner has joined", async () => {
    await openLobby("instructor", [asha]);

    expect(screen.getByText("Asha")).toBeTruthy();
    expect(screen.queryByText(WAITING)).toBeNull();
  });

  it.each([
    ["nobody", []],
    [
      "one learner",
      [asha],
    ],
  ] as const)("never tells the teacher to keep the tab open (with %s in the room)", async (_name, learners) => {
    await openLobby("instructor", [...learners]);

    expect(screen.queryByText(KEEP_TAB_OPEN)).toBeNull();
  });

  it("tells a learner alone in the room that classmates are still coming, and to keep the tab open", async () => {
    await openLobby("participant", [asha]);

    expect(screen.getByText(WAITING)).toBeTruthy();
    expect(screen.getByText(KEEP_TAB_OPEN)).toBeTruthy();
  });

  it("stops waiting for classmates once a classmate has joined, and still tells the learner to keep the tab open", async () => {
    await openLobby("participant", [asha, bilal]);

    expect(screen.getByText("Bilal")).toBeTruthy();
    expect(screen.queryByText(WAITING)).toBeNull();
    expect(screen.getByText(KEEP_TAB_OPEN)).toBeTruthy();
  });
});
