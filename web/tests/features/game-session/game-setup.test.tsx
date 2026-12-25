import type { FakeAnswer, FakeReply } from "../../support/fake-fetch.ts";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import {
  archivedPack,
  instructorAccountView,
  packListItem,
  packListReply,
  signInTeacher,
  storedAccount,
  systemPack,
  thyroidPack,
} from "../../support/pack-fixtures.ts";
import { renderApp } from "../../support/render-app.tsx";
import { createReply, pinnedPackReplies, storedSeats } from "../../support/session-fixtures.ts";

const me = { status: 200, body: instructorAccountView };

const renalPack = packListItem({
  id: "renal-basics",
  title: "Renal basics",
  version: "2.0.0",
  cardCount: 36,
});

// Never answers: the request stays pending for the rest of the test.
function pending(): Promise<FakeReply> {
  return new Promise<FakeReply>(() => {});
}

function topics(): HTMLElement {
  return screen.getByRole("radiogroup", { name: "Pick a topic" });
}

function startButton(): HTMLButtonElement {
  return screen.getByRole("button", { name: "Start game" });
}

async function openSetup(path: string, packs: unknown[], extra: Record<string, FakeAnswer> = {}) {
  const requests = installFakeFetch({
    ...pinnedPackReplies(),
    "GET /api/v1/accounts/me": me,
    "GET /api/v1/packs": packListReply(packs),
    ...extra,
  });
  signInTeacher();
  const user = userEvent.setup();
  const view = renderApp(path);
  await screen.findByRole("radiogroup", { name: "Pick a topic" });
  await within(topics()).findAllByRole("radio");
  return { requests, user, ...view };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("teacher starts a Classroom Game from Game Setup (react-game-setup 01)", () => {
  it("lists the non-archived packs with their board facts and marks System Packs", async () => {
    await openSetup("/setup", [systemPack, thyroidPack, archivedPack]);

    expect(screen.queryByText(/coming soon/)).toBeNull();
    const radios = within(topics()).getAllByRole("radio");
    expect(within(topics()).getByRole("radio", { name: "Diabe-teach" })).toBeTruthy();
    expect(within(topics()).getByRole("radio", { name: "Thyroid basics" })).toBeTruthy();
    expect(within(topics()).queryByRole("radio", { name: "Old renal pack" })).toBeNull();
    expect(radios).toHaveLength(2);

    const thyroid = within(topics()).getByRole("radio", { name: "Thyroid basics" }).closest("label")!;
    expect(within(thyroid).getByText("v1.1.0 · 50 cards · 7 × 7 board · chains of 4+")).toBeTruthy();
    expect(within(thyroid).queryByText("System Pack")).toBeNull();
    const system = within(topics()).getByRole("radio", { name: "Diabe-teach" }).closest("label")!;
    expect(within(system).getByText("System Pack")).toBeTruthy();
    expect(within(system).getByText("v1.0.0 · 72 cards · 7 × 7 board · chains of 4+")).toBeTruthy();
  });

  it("preselects the pack ?packId names", async () => {
    await openSetup("/setup?packId=thyroid-basics", [systemPack, thyroidPack]);
    expect((within(topics()).getByRole("radio", { name: "Thyroid basics" }) as HTMLInputElement).checked).toBe(true);
    expect((within(topics()).getByRole("radio", { name: "Diabe-teach" }) as HTMLInputElement).checked).toBe(false);
  });

  it("with no ?packId preselects nothing among several packs, and the only pack when there is one", async () => {
    const first = await openSetup("/setup", [systemPack, thyroidPack]);
    expect(within(topics()).getAllByRole("radio").every(r => !(r as HTMLInputElement).checked)).toBe(true);
    expect(startButton().disabled).toBe(true);
    expect(screen.getByText("Pick a topic in step 1.")).toBeTruthy();
    first.unmount();

    await openSetup("/setup", [thyroidPack]);
    expect((within(topics()).getByRole("radio", { name: "Thyroid basics" }) as HTMLInputElement).checked).toBe(true);
    expect(startButton().disabled).toBe(false);
  });

  it("offers the round timers with defaults of 5 and 4 minutes, says both rounds use them, and sums up the choices", async () => {
    const { user } = await openSetup("/setup?packId=thyroid-basics", [systemPack, thyroidPack]);

    const building = screen.getByRole("combobox", { name: "Building chains" }) as HTMLSelectElement;
    const reviewing = screen.getByRole("combobox", { name: "Reviewing chains" }) as HTMLSelectElement;
    const choices = [...building.options].map(o => o.textContent);
    expect(choices).toEqual([
      "3 min",
      "4 min",
      "5 min",
      "8 min",
      "10 min",
      "15 min",
      "No timer – I'll move them on",
    ]);
    expect([...reviewing.options].map(o => o.textContent)).toEqual(choices);
    expect(building.selectedOptions[0]!.textContent).toBe("5 min");
    expect(reviewing.selectedOptions[0]!.textContent).toBe("4 min");
    expect(screen.getByText("Same times for both rounds.")).toBeTruthy();
    expect(screen.getByText("Thyroid basics v1.1.0 · Building chains: 5 min · Reviewing chains: 4 min · Feedback survey: on")).toBeTruthy();

    await user.selectOptions(building, "No timer – I'll move them on");
    await user.selectOptions(reviewing, "10 min");
    await user.click(within(topics()).getByRole("radio", { name: "Diabe-teach" }));

    expect(screen.getByText("Diabe-teach v1.0.0 · Building chains: no timer · Reviewing chains: 10 min · Feedback survey: on")).toBeTruthy();
  });

  it("starts the game with exactly the decided body and the Account Token", async () => {
    const { requests, user } = await openSetup("/setup?packId=thyroid-basics", [systemPack, thyroidPack, renalPack], {
      "POST /api/v1/sessions": createReply("ses_9", "K7Q2MX", "cap.instructor"),
      "GET /api/v1/sessions/ses_9": pending,
    });
    await user.click(within(topics()).getByRole("radio", { name: "Renal basics" }));
    await user.selectOptions(screen.getByRole("combobox", { name: "Building chains" }), "8 min");
    await user.selectOptions(screen.getByRole("combobox", { name: "Reviewing chains" }), "No timer – I'll move them on");

    await user.click(startButton());

    await waitFor(() => expect(requests.some(r => r.method === "POST" && r.path === "/api/v1/sessions")).toBe(true));
    const create = requests.find(r => r.method === "POST" && r.path === "/api/v1/sessions")!;
    expect(create.headers.authorization).toBe(`Bearer ${storedAccount.accountToken}`);
    expect(create.body).toStrictEqual({
      mode: "classroom",
      adjudicationMode: "peer-instructor",
      packId: "renal-basics",
      timerConfig: {
        pretestSec: null,
        trialOrientationSec: null,
        roundMappingSec: 480,
        roundAdjudicationSec: null,
        posttestSec: null,
        feedbackSurveySec: null,
      },
      includeSurvey: true,
    });
  });

  it("disables \"Start game\" while the game is being created", async () => {
    const { requests, user } = await openSetup("/setup?packId=thyroid-basics", [thyroidPack], {
      "POST /api/v1/sessions": pending,
    });

    await user.click(startButton());

    await waitFor(() => expect(startButton().disabled).toBe(true));
    await user.click(startButton());
    expect(requests.filter(r => r.method === "POST" && r.path === "/api/v1/sessions")).toHaveLength(1);
  });

  it("saves the instructor seat and lands on the Lobby with the Room Code, before any state request answers", async () => {
    const { requests, user, router } = await openSetup("/setup?packId=thyroid-basics", [thyroidPack], {
      "POST /api/v1/sessions": createReply("ses_9", "K7Q2MX", "cap.instructor"),
      "GET /api/v1/sessions/ses_9": pending,
    });

    await user.click(startButton());

    expect(await screen.findByRole("heading", { name: "Your game is open" })).toBeTruthy();
    expect(router.state.location.pathname).toBe("/sessions/ses_9");
    expect(screen.getByText("K7Q2MX")).toBeTruthy();
    expect(storedSeats()).toEqual({
      ses_9: {
        sessionId: "ses_9",
        role: "instructor",
        token: "cap.instructor",
        participantId: null,
        displayName: null,
        roomCode: "K7Q2MX",
      },
    });
    // Any state poll goes with the instructor's Capability Token, never the Account Token.
    requests.filter(r => r.path === "/api/v1/sessions/ses_9").forEach((poll) => {
      expect(poll.headers.authorization).toBe("Bearer cap.instructor");
    });
  });
});

function refusal(status: number, code: string, message: string, details: Record<string, unknown> | null = null): FakeReply {
  return {
    status,
    body: { code, message, details },
  };
}

function packListRequests(requests: { method: string; path: string }[]) {
  return requests.filter(r => r.method === "GET" && r.path === "/api/v1/packs");
}

describe("game Setup refusals and edge cases are explained (react-game-setup 02)", () => {
  it.each([
    ["an archived pack", "old-renal"],
    ["a pack not in the list", "no-such-pack"],
  ])("says ?packId naming %s can't be used, shows the normal choice and preselects nothing", async (_, packId) => {
    await openSetup(`/setup?packId=${packId}`, [systemPack, thyroidPack, archivedPack]);

    expect(screen.getByText("The pack in your link can't be used: it is archived or no longer available. Pick a topic below.")).toBeTruthy();
    const radios = within(topics()).getAllByRole("radio");
    expect(radios).toHaveLength(2);
    expect(radios.every(r => !(r as HTMLInputElement).checked)).toBe(true);
    expect(startButton().disabled).toBe(true);
  });

  it("says nothing about the link when ?packId names a playable pack", async () => {
    await openSetup("/setup?packId=thyroid-basics", [systemPack, thyroidPack]);
    expect(screen.queryByText(/pack in your link/)).toBeNull();
  });

  it("with no packs to pick, links to creating one", async () => {
    installFakeFetch({
      ...pinnedPackReplies(),
      "GET /api/v1/accounts/me": me,
      "GET /api/v1/packs": packListReply([archivedPack]),
    });
    signInTeacher();
    renderApp("/setup");

    expect(await screen.findByText("There are no packs to pick from yet.")).toBeTruthy();
    const link = screen.getByRole("link", { name: /Create a new pack/ });
    expect(link.getAttribute("href")).toBe("/packs/new");
    expect(startButton().disabled).toBe(true);
  });

  it("shows \"Create a new pack\" next to the topics even when the System Pack is there", async () => {
    await openSetup("/setup", [systemPack]);
    const link = screen.getByRole("link", { name: /Create a new pack/ });
    expect(link.getAttribute("href")).toBe("/packs/new");
    expect(link.textContent).toContain("Your own topic and cards");
  });

  it("\"Create a new pack\" opens the Pack Editor", async () => {
    const { user, router } = await openSetup("/setup", [systemPack]);
    await user.click(screen.getByRole("link", { name: /Create a new pack/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/packs/new"));
  });

  it("a 422 names how many cards the pack has and how many its board needs", async () => {
    const { user } = await openSetup("/setup?packId=thyroid-basics", [thyroidPack], {
      "POST /api/v1/sessions": refusal(422, "PACK_VALIDATION_FAILED", "Pack too small.", {
        packId: "thyroid-basics",
        cardCount: 30,
        rows: 7,
        cols: 7,
        requiredCardCount: 49,
      }),
    });

    await user.click(startButton());

    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain("Thyroid basics has 30 cards, but its 7 × 7 board needs 49. Pick another topic, or add cards to the pack.");
  });

  it("a 404 says the pack is no longer available and refetches the pack list", async () => {
    const { requests, user } = await openSetup("/setup?packId=thyroid-basics", [systemPack, thyroidPack], {
      "POST /api/v1/sessions": refusal(404, "PACK_NOT_FOUND", "Pack not found."),
    });
    expect(packListRequests(requests)).toHaveLength(1);

    await user.click(startButton());

    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain("That pack is no longer available. Pick another topic.");
    await waitFor(() => expect(packListRequests(requests)).toHaveLength(2));
  });

  it("a 400 says the game couldn't start", async () => {
    const { user } = await openSetup("/setup?packId=thyroid-basics", [thyroidPack], {
      "POST /api/v1/sessions": refusal(400, "INVALID_REQUEST_BODY", "Invalid body.", { field: "timerConfig", reason: "bad" }),
    });

    await user.click(startButton());

    expect((await screen.findByRole("alert")).textContent).toContain("Couldn't start the game. Try again.");
  });

  it("a network error keeps the chosen pack and timers, and moves focus to the error", async () => {
    const { user } = await openSetup("/setup", [systemPack, thyroidPack], {
      "POST /api/v1/sessions": "network-error",
    });
    await user.click(within(topics()).getByRole("radio", { name: "Thyroid basics" }));
    await user.selectOptions(screen.getByRole("combobox", { name: "Building chains" }), "8 min");
    await user.selectOptions(screen.getByRole("combobox", { name: "Reviewing chains" }), "No timer – I'll move them on");

    await user.click(startButton());

    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain("Can't reach the API.");
    await waitFor(() => expect(document.activeElement).toBe(banner));
    expect((within(topics()).getByRole("radio", { name: "Thyroid basics" }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole("combobox", { name: "Building chains" }) as HTMLSelectElement).selectedOptions[0]!.textContent).toBe("8 min");
    expect((screen.getByRole("combobox", { name: "Reviewing chains" }) as HTMLSelectElement).selectedOptions[0]!.textContent).toBe("No timer – I'll move them on");
    expect(startButton().disabled).toBe(false);
  });

  it("a 401 on create sends the teacher to /login with the sign-in reason", async () => {
    const { router, user } = await openSetup("/setup?packId=thyroid-basics", [thyroidPack], {
      "POST /api/v1/sessions": refusal(401, "UNAUTHORIZED_TOKEN", "Token expired."),
    });

    await user.click(startButton());

    await waitFor(() => expect(router.state.location.pathname).toBe("/login"));
    expect((await screen.findByRole("alert")).textContent)
      .toBe("Your sign-in was not accepted (expired or signed out elsewhere). Sign in again.");
  });
});

function surveyBox(): HTMLInputElement {
  return screen.getByRole("checkbox", { name: "Include a feedback survey" });
}

function createBody(requests: { method: string; path: string; body: unknown }[]) {
  return requests.find(r => r.method === "POST" && r.path === "/api/v1/sessions")?.body;
}

describe("teacher chooses whether the game ends with a feedback survey (react-survey 02)", () => {
  const noSurveyPack = packListItem({ id: "renal-basics", title: "Renal basics", hasPerceptionSurvey: false });

  it("ticks \"Include a feedback survey\" by default, says so in the summary, and sends includeSurvey true", async () => {
    const { requests, user } = await openSetup("/setup?packId=thyroid-basics", [thyroidPack], {
      "POST /api/v1/sessions": createReply("ses_9", "K7Q2MX", "cap.instructor"),
      "GET /api/v1/sessions/ses_9": pending,
    });

    expect(surveyBox().checked).toBe(true);
    expect(surveyBox().disabled).toBe(false);
    expect(screen.getByText("Thyroid basics v1.1.0 · Building chains: 5 min · Reviewing chains: 4 min · Feedback survey: on")).toBeTruthy();

    await user.click(startButton());

    await waitFor(() => expect(createBody(requests)).toMatchObject({ includeSurvey: true }));
  });

  it("sends includeSurvey false when the teacher unticks it, and the summary says it is off", async () => {
    const { requests, user } = await openSetup("/setup?packId=thyroid-basics", [thyroidPack], {
      "POST /api/v1/sessions": createReply("ses_9", "K7Q2MX", "cap.instructor"),
      "GET /api/v1/sessions/ses_9": pending,
    });

    await user.click(surveyBox());
    expect(screen.getByText("Thyroid basics v1.1.0 · Building chains: 5 min · Reviewing chains: 4 min · Feedback survey: off")).toBeTruthy();
    await user.click(startButton());

    await waitFor(() => expect(createBody(requests)).toMatchObject({ includeSurvey: false }));
  });

  it("turns the choice off and disables it for a pack without a survey, says why, and sends includeSurvey false", async () => {
    const { requests, user } = await openSetup("/setup?packId=renal-basics", [thyroidPack, noSurveyPack], {
      "POST /api/v1/sessions": createReply("ses_9", "K7Q2MX", "cap.instructor"),
      "GET /api/v1/sessions/ses_9": pending,
    });

    expect(surveyBox().checked).toBe(false);
    expect(surveyBox().disabled).toBe(true);
    expect(screen.getByText("This pack has no survey.")).toBeTruthy();
    expect(screen.getByText(/· Feedback survey: off$/)).toBeTruthy();
    await user.click(startButton());

    await waitFor(() => expect(createBody(requests)).toMatchObject({ includeSurvey: false }));
  });

  it("keeps the teacher's choice when they switch to a pack with a survey", async () => {
    const { user } = await openSetup("/setup?packId=renal-basics", [thyroidPack, noSurveyPack]);

    await user.click(within(topics()).getByRole("radio", { name: "Thyroid basics" }));

    expect(surveyBox().checked).toBe(true);
    expect(surveyBox().disabled).toBe(false);
    expect(screen.queryByText("This pack has no survey.")).toBeNull();
  });
});
