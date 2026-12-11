import type { FakeAnswer } from "../../support/fake-fetch.ts";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { ACCOUNT_KEY, signInTeacher, storedAccount } from "../../support/pack-fixtures.ts";
import { renderApp } from "../../support/render-app.tsx";
import { pinnedPackReplies, SOLO_STATE, SOLO_TOKENS, soloCreateReply, stateReply, storedSeats } from "../../support/session-fixtures.ts";

// The server's default name when creatorDisplayName is left out.
const player = { participantId: "par_solo", displayName: "Player" };

function soloPanel(): HTMLElement {
  return screen.getByRole("form", { name: "Solo Practice" });
}

function startButton(): HTMLButtonElement {
  return within(soloPanel()).getByRole("button", { name: "Start Solo Practice" });
}

// The replies a Solo Practice start needs: the create, the advance into the trial round, and the trial
// round's state and pinned pack.
function soloStartReplies(extra: Record<string, FakeAnswer> = {}): Record<string, FakeAnswer> {
  return {
    "POST /api/v1/sessions": soloCreateReply("ses_9", "K7Q2MX", player),
    "POST /api/v1/sessions/ses_9/phase": stateReply("ses_9", "K7Q2MX", [player], "trial-orientation", SOLO_STATE),
    "GET /api/v1/sessions/ses_9": stateReply("ses_9", "K7Q2MX", [player], "trial-orientation", SOLO_STATE),
    ...pinnedPackReplies(),
    ...extra,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a learner starts Solo Practice from /login (react-solo 02)", () => {
  it("signed out, creates the game with no Authorization, saves a solo seat, advances once with the instructor token and lands in the trial round", async () => {
    const requests = installFakeFetch(soloStartReplies());
    const user = userEvent.setup();
    const { router } = renderApp("/login");

    await user.click(startButton());

    expect(await screen.findByRole("region", { name: "Worked examples" })).toBeTruthy();
    expect(router.state.location.pathname).toBe("/sessions/ses_9");
    expect(screen.getByText("Solo Practice · Trial round")).toBeTruthy();

    const creates = requests.filter(r => r.method === "POST" && r.path === "/api/v1/sessions");
    expect(creates).toHaveLength(1);
    expect(creates[0]!.headers.authorization).toBeUndefined();
    expect(creates[0]!.body).toMatchObject({ mode: "solo", packId: "diabe-teach", includeSurvey: false });

    const advances = requests.filter(r => r.method === "POST" && r.path === "/api/v1/sessions/ses_9/phase");
    expect(advances).toHaveLength(1);
    expect(advances[0]!.body).toStrictEqual({ action: "advance" });
    expect(advances[0]!.headers.authorization).toBe(`Bearer ${SOLO_TOKENS.instructorToken}`);

    expect(storedSeats()).toEqual({
      ses_9: {
        sessionId: "ses_9",
        role: "solo",
        token: SOLO_TOKENS.participantToken,
        participantId: "par_solo",
        displayName: "Player",
        roomCode: "K7Q2MX",
        instructorToken: SOLO_TOKENS.instructorToken,
        participantToken: SOLO_TOKENS.participantToken,
      },
    });
    // The state is read as the learner.
    await waitFor(() => expect(requests.some(r => r.method === "GET" && r.path === "/api/v1/sessions/ses_9")).toBe(true));
    requests.filter(r => r.method === "GET" && r.path === "/api/v1/sessions/ses_9").forEach((read) => {
      expect(read.headers.authorization).toBe(`Bearer ${SOLO_TOKENS.participantToken}`);
    });
  });

  it("sends the trimmed name as the player's name", async () => {
    const asha = { participantId: "par_solo", displayName: "Asha" };
    const requests = installFakeFetch(soloStartReplies({
      "POST /api/v1/sessions": soloCreateReply("ses_9", "K7Q2MX", asha),
    }));
    const user = userEvent.setup();
    renderApp("/login");

    await user.type(within(soloPanel()).getByLabelText("Your name"), "  Asha ");
    await user.click(startButton());

    await screen.findByRole("region", { name: "Worked examples" });
    const create = requests.find(r => r.method === "POST" && r.path === "/api/v1/sessions")!;
    expect(create.body).toMatchObject({ creatorDisplayName: "Asha" });
    expect(storedSeats()).toMatchObject({
      ses_9: { displayName: "Asha" },
    });
  });

  it("signed in as a teacher, still sends no Account Token, and the teacher stays signed in", async () => {
    const requests = installFakeFetch(soloStartReplies());
    signInTeacher();
    const user = userEvent.setup();
    renderApp("/login");

    await user.click(startButton());

    await screen.findByRole("region", { name: "Worked examples" });
    const create = requests.find(r => r.method === "POST" && r.path === "/api/v1/sessions")!;
    expect(create.headers.authorization).toBeUndefined();
    expect(JSON.parse(localStorage.getItem(ACCOUNT_KEY) ?? "null")).toEqual(storedAccount);
  });

  it("says the game couldn't start when the server refuses, keeps the name, and lets the learner try again", async () => {
    installFakeFetch({
      "POST /api/v1/sessions": {
        status: 500,
        body: { code: "INTERNAL_ERROR", message: "Something broke.", details: null },
      },
    });
    const user = userEvent.setup();
    const { router } = renderApp("/login");

    await user.type(within(soloPanel()).getByLabelText("Your name"), "Asha");
    await user.click(startButton());

    expect(await within(soloPanel()).findByText("Couldn't start Solo Practice. Try again.")).toBeTruthy();
    expect((within(soloPanel()).getByLabelText("Your name") as HTMLInputElement).value).toBe("Asha");
    expect(startButton().disabled).toBe(false);
    expect(router.state.location.pathname).toBe("/login");
    expect(storedSeats()).toEqual({});
  });

  it("disables the button and says it is starting while the game is being created", async () => {
    const requests = installFakeFetch({
      "POST /api/v1/sessions": () => new Promise(() => {}),
    });
    const user = userEvent.setup();
    renderApp("/login");

    await user.click(startButton());

    const starting = await within(soloPanel()).findByRole("button", { name: "Starting Solo Practice…" });
    expect((starting as HTMLButtonElement).disabled).toBe(true);
    await user.click(starting);
    expect(requests.filter(r => r.method === "POST" && r.path === "/api/v1/sessions")).toHaveLength(1);
  });
});
