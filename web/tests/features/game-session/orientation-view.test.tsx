import type { FakeAnswer, RecordedRequest } from "../../support/fake-fetch.ts";
import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { calibrationPackDetail, packDetailReply } from "../../support/pack-fixtures.ts";
import { renderApp } from "../../support/render-app.tsx";
import { asha, seatIn, stateReply } from "../../support/session-fixtures.ts";

const STATE = "GET /api/v1/sessions/ses_1";
const PINNED_PACK = "GET /api/v1/packs/diabe-teach/versions/1.0.0";

type Role = "instructor" | "participant";

afterEach(() => {
  vi.unstubAllGlobals();
});

function sent(requests: RecordedRequest[], key: string): RecordedRequest[] {
  return requests.filter(request => `${request.method} ${request.path}` === key);
}

function openGame(role: Role, phase: string, pack: FakeAnswer = packDetailReply(calibrationPackDetail())) {
  seatIn("ses_1", role, role === "participant"
    ? asha
    : null);
  const requests = installFakeFetch({
    [STATE]: stateReply("ses_1", "K7Q2MX", [asha], phase, { phaseEndsAt: null }),
    [PINNED_PACK]: pack,
  });
  renderApp("/sessions/ses_1");
  return requests;
}

describe("trial round: How to play from the pack (react-orientation 01)", () => {
  it.each<Role>(["participant", "instructor"])("shows a %s seat How to play with the pinned pack's board size and minimum", async (role) => {
    const requests = openGame(role, "trial-orientation");

    const panel = await screen.findByRole("region", { name: "How to play" });
    expect(await within(panel).findByText("Each round you get a 3×3 board of keywords, shuffled fresh.")).toBeTruthy();
    expect(within(panel).getByText("A chain needs at least 3 keywords.")).toBeTruthy();
    expect(within(panel).getByText("Trial round")).toBeTruthy();
    expect(screen.queryByText(/coming soon/)).toBeNull();
    expect(sent(requests, PINNED_PACK)).toHaveLength(1);
  });
});

describe("lobby: How to play while learners wait (react-orientation 01)", () => {
  it.each<Role>(["participant", "instructor"])("shows a %s seat in the pretest the same rules, tagged \"Read while you wait\"", async (role) => {
    const requests = openGame(role, "pretest");

    const panel = await screen.findByRole("region", { name: "How to play" });
    expect(await within(panel).findByText("Each round you get a 3×3 board of keywords, shuffled fresh.")).toBeTruthy();
    expect(within(panel).getByText("A chain needs at least 3 keywords.")).toBeTruthy();
    expect(within(panel).getByText("Read while you wait")).toBeTruthy();
    expect(screen.getByText("K7Q2MX")).toBeTruthy();
    expect(sent(requests, PINNED_PACK)).toHaveLength(1);
  });
});

describe("a pack that can't be read (react-orientation 01)", () => {
  it.each(["trial-orientation", "pretest"])("in %s, says so in the error banner and still shows the rules that need no pack", async (phase) => {
    openGame("participant", phase, {
      status: 500,
      body: { code: "INTERNAL_ERROR", message: "Something went wrong.", details: null },
    });

    expect(await screen.findByText("The pack couldn't be read, so its board size and minimum chain length are missing.")).toBeTruthy();
    const panel = screen.getByRole("region", { name: "How to play" });
    expect(within(panel).getByText("Pick keywords that touch: sideways, up or down, or diagonally.")).toBeTruthy();
    expect(within(panel).getByText("You can't use a keyword twice.")).toBeTruthy();
    expect(within(panel).queryByText(/board of keywords/)).toBeNull();
    expect(within(panel).queryByText(/at least/)).toBeNull();
  });

  it("reads the pack again after a failure, and fills in the board size once the read succeeds", async () => {
    let reads = 0;
    const requests = openGame("participant", "trial-orientation", async () => {
      reads += 1;
      return reads === 1
        ? {
            status: 500,
            body: { code: "INTERNAL_ERROR", message: "Something went wrong.", details: null },
          }
        : packDetailReply(calibrationPackDetail());
    });

    expect(await screen.findByText("The pack couldn't be read, so its board size and minimum chain length are missing.")).toBeTruthy();
    expect(await screen.findByText("Each round you get a 3×3 board of keywords, shuffled fresh.", {}, { timeout: 3500 })).toBeTruthy();
    expect(screen.queryByText(/The pack couldn't be read/)).toBeNull();
    expect(sent(requests, PINNED_PACK)).toHaveLength(2);
  });
});
