import type { FakeReply } from "../../support/fake-fetch.ts";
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
import { createReply, storedSeats } from "../../support/session-fixtures.ts";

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

async function openSetup(path: string, packs: unknown[], extra: Record<string, FakeReply | (() => Promise<FakeReply>)> = {}) {
  const requests = installFakeFetch({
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
    expect(screen.getByText("Thyroid basics v1.1.0 · Building chains: 5 min · Reviewing chains: 4 min")).toBeTruthy();

    await user.selectOptions(building, "No timer – I'll move them on");
    await user.selectOptions(reviewing, "10 min");
    await user.click(within(topics()).getByRole("radio", { name: "Diabe-teach" }));

    expect(screen.getByText("Diabe-teach v1.0.0 · Building chains: no timer · Reviewing chains: 10 min")).toBeTruthy();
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
