import type { FakeAnswer, RecordedRequest } from "../../support/fake-fetch.ts";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { packDetail, packDetailReply } from "../../support/pack-fixtures.ts";
import { renderApp } from "../../support/render-app.tsx";
import { asha, bilal, seatIn, stateReply, surveyReceiptReply } from "../../support/session-fixtures.ts";
import { sessionScreenReplies } from "../../support/session-replies.ts";

const STATE = "GET /api/v1/sessions/ses_1";
const SURVEY = "POST /api/v1/sessions/ses_1/survey";
const PINNED_PACK = "GET /api/v1/packs/diabe-teach/versions/1.0.0";

const PROMPTS = [
  "The game helped me link concepts.",
  "The rules were easy to follow.",
  "I would play this game again in future classes.",
];

afterEach(() => {
  vi.unstubAllGlobals();
});

function sent(requests: RecordedRequest[], key: string): RecordedRequest[] {
  return requests.filter(r => `${r.method} ${r.path}` === key);
}

function openSurvey(replies: Record<string, FakeAnswer> = {}) {
  seatIn("ses_1", "participant", asha);
  const requests = installFakeFetch(sessionScreenReplies("feedback-survey", "participant", replies));
  renderApp("/sessions/ses_1");
  return requests;
}

function statementGroup(prompt: string): HTMLElement {
  return screen.getByRole("group", { name: prompt });
}

function sendButton(): HTMLButtonElement {
  return screen.getByRole("button", { name: "Send my answers" }) as HTMLButtonElement;
}

function commentsBox(): HTMLTextAreaElement {
  return screen.getByRole("textbox", { name: /comments/i }) as HTMLTextAreaElement;
}

describe("learners answer the feedback survey (react-survey 03)", () => {
  it("lists the pinned pack's statements in order, keeps Send disabled until all are rated, and posts the exact body", async () => {
    const requests = openSurvey({
      [STATE]: stateReply("ses_1", "K7Q2MX", [asha], "feedback-survey", {
        packId: "thyroid-basics",
        packVersion: "2.3.0",
        phaseEndsAt: null,
      }),
      "GET /api/v1/packs/thyroid-basics/versions/2.3.0": packDetailReply(packDetail({
        id: "thyroid-basics",
        version: "2.3.0",
      })),
      [SURVEY]: surveyReceiptReply(asha, 3),
    });
    const user = userEvent.setup();

    await screen.findByRole("group", { name: PROMPTS[0] });
    expect(sent(requests, "GET /api/v1/packs/thyroid-basics/versions/2.3.0")).toHaveLength(1);
    expect(sent(requests, PINNED_PACK)).toHaveLength(0);
    expect(screen.queryByText(/coming soon/i)).toBeNull();
    expect(screen.queryByText(/anonymous/i)).toBeNull();

    // Every statement is a fieldset with its legend in pack order, and five labelled radios.
    const groups = screen.getAllByRole("group");
    expect(groups.map(g => g.querySelector("legend")?.textContent)).toEqual(PROMPTS);
    const firstChoices = within(groups[0]!).getAllByRole("radio").map(r => r.closest("label")?.textContent?.trim());
    expect(firstChoices).toEqual([
      "Highly disagree",
      "Disagree",
      "Neutral",
      "Agree",
      "Highly agree",
    ]);

    expect(sendButton().disabled).toBe(true);
    expect(screen.getByText("3 statements left")).toBeTruthy();

    await user.click(within(statementGroup(PROMPTS[0]!)).getByRole("radio", { name: "Highly disagree" }));
    expect(sendButton().disabled).toBe(true);
    expect(screen.getByText("2 statements left")).toBeTruthy();

    await user.click(within(statementGroup(PROMPTS[1]!)).getByRole("radio", { name: "Neutral" }));
    expect(sendButton().disabled).toBe(true);
    expect(screen.getByText("1 statement left")).toBeTruthy();

    await user.click(within(statementGroup(PROMPTS[2]!)).getByRole("radio", { name: "Highly agree" }));
    expect(sendButton().disabled).toBe(false);
    expect(screen.queryByText(/statement.* left/)).toBeNull();

    expect(screen.getByText("0 / 1,000 words")).toBeTruthy();
    await user.type(commentsBox(), "  Helpful round play.  ");
    expect(screen.getByText("3 / 1,000 words")).toBeTruthy();

    await user.click(sendButton());

    expect(await screen.findByText("Thanks, your answers are in.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Send my answers" })).toBeNull();

    const [post] = sent(requests, SURVEY);
    expect(post?.headers.authorization).toBe("Bearer cap.par_asha");
    expect(post?.body).toEqual({
      responses: { s1: 1, s2: 3, s3: 5 },
      comments: "Helpful round play.",
    });
    // Invalidation refetches session state after the 201.
    await waitFor(() => expect(sent(requests, STATE).length).toBeGreaterThanOrEqual(2));
  });

  it("leaves comments out of the body when blank", async () => {
    const requests = openSurvey({
      [SURVEY]: surveyReceiptReply(asha, 3),
    });
    const user = userEvent.setup();

    await screen.findByRole("group", { name: PROMPTS[0] });
    await user.click(within(statementGroup(PROMPTS[0]!)).getByRole("radio", { name: "Disagree" }));
    await user.click(within(statementGroup(PROMPTS[1]!)).getByRole("radio", { name: "Agree" }));
    await user.click(within(statementGroup(PROMPTS[2]!)).getByRole("radio", { name: "Agree" }));
    await user.type(commentsBox(), "   ");
    await user.click(sendButton());

    expect(await screen.findByText("Thanks, your answers are in.")).toBeTruthy();
    expect(sent(requests, SURVEY)[0]?.body).toEqual({
      responses: { s1: 2, s2: 4, s3: 4 },
    });
  });

  it("shows the thanks message on reload when this learner's surveySubmitted is true (not another learner's)", async () => {
    openSurvey({
      [STATE]: stateReply("ses_1", "K7Q2MX", [
        { ...asha, surveySubmitted: true },
        bilal,
      ], "feedback-survey", {
        phaseEndsAt: null,
      }),
    });

    expect(await screen.findByText("Thanks, your answers are in.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Send my answers" })).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("still shows the form when only a classmate has submitted", async () => {
    openSurvey({
      [STATE]: stateReply("ses_1", "K7Q2MX", [
        asha,
        { ...bilal, surveySubmitted: true },
      ], "feedback-survey", {
        phaseEndsAt: null,
      }),
    });

    expect(await screen.findByRole("group", { name: PROMPTS[0] })).toBeTruthy();
    expect(screen.queryByText("Thanks, your answers are in.")).toBeNull();
  });

  it("treats a 409 SURVEY_ALREADY_SUBMITTED as thanks, never an error", async () => {
    const requests = openSurvey({
      [SURVEY]: {
        status: 409,
        body: { code: "SURVEY_ALREADY_SUBMITTED", message: "Already submitted.", details: null },
      },
    });
    const user = userEvent.setup();

    await screen.findByRole("group", { name: PROMPTS[0] });
    await user.click(within(statementGroup(PROMPTS[0]!)).getByRole("radio", { name: "Agree" }));
    await user.click(within(statementGroup(PROMPTS[1]!)).getByRole("radio", { name: "Agree" }));
    await user.click(within(statementGroup(PROMPTS[2]!)).getByRole("radio", { name: "Agree" }));
    await user.click(sendButton());

    expect(await screen.findByText("Thanks, your answers are in.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: "Send my answers" })).toBeNull();
    await waitFor(() => expect(sent(requests, STATE).length).toBeGreaterThanOrEqual(2));
  });
});

describe("feedback survey refusals (react-survey 03)", () => {
  async function rateAllAndSend(user: ReturnType<typeof userEvent.setup>) {
    await screen.findByRole("group", { name: PROMPTS[0] });
    await user.click(within(statementGroup(PROMPTS[0]!)).getByRole("radio", { name: "Highly disagree" }));
    await user.click(within(statementGroup(PROMPTS[1]!)).getByRole("radio", { name: "Neutral" }));
    await user.click(within(statementGroup(PROMPTS[2]!)).getByRole("radio", { name: "Highly agree" }));
    await user.type(commentsBox(), "My draft comment.");
    await user.click(sendButton());
  }

  it.each<[string, FakeAnswer, string]>([
    [
      "409 PHASE_CLOSED_FOR_SUBMISSIONS",
      {
        status: 409,
        body: { code: "PHASE_CLOSED_FOR_SUBMISSIONS", message: "Closed.", details: null },
      },
      "The survey has closed.",
    ],
    [
      "403 PARTICIPANT_HAS_LEFT",
      {
        status: 403,
        body: { code: "PARTICIPANT_HAS_LEFT", message: "Left.", details: null },
      },
      "You've left this game.",
    ],
    [
      "409 CONCURRENT_UPDATE_CONFLICT",
      {
        status: 409,
        body: { code: "CONCURRENT_UPDATE_CONFLICT", message: "Conflict.", details: null },
      },
      "Try again.",
    ],
    [
      "400 INVALID_REQUEST_BODY",
      {
        status: 400,
        body: { code: "INVALID_REQUEST_BODY", message: "Bad body.", details: null },
      },
      "We couldn't send that. Try again.",
    ],
    [
      "network failure",
      () => Promise.reject(new TypeError("Failed to fetch")),
      "Can't reach the game. Check your connection, then try again.",
    ],
  ])("on %s, shows its sentence and keeps the learner's ratings and comments", async (_name, reply, sentence) => {
    openSurvey({ [SURVEY]: reply });
    const user = userEvent.setup();

    await rateAllAndSend(user);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(sentence);
    expect((within(statementGroup(PROMPTS[0]!)).getByRole("radio", { name: "Highly disagree" }) as HTMLInputElement).checked).toBe(true);
    expect((within(statementGroup(PROMPTS[1]!)).getByRole("radio", { name: "Neutral" }) as HTMLInputElement).checked).toBe(true);
    expect((within(statementGroup(PROMPTS[2]!)).getByRole("radio", { name: "Highly agree" }) as HTMLInputElement).checked).toBe(true);
    expect(commentsBox().value).toBe("My draft comment.");
    expect(sendButton().disabled).toBe(false);
  });

  it("on 422 SURVEY_COMMENTS_TOO_LONG, shows its sentence, keeps ratings, and moves focus to comments", async () => {
    openSurvey({
      [SURVEY]: {
        status: 422,
        body: {
          code: "SURVEY_COMMENTS_TOO_LONG",
          message: "Too long.",
          details: { wordCount: 1001, maxWords: 1000 },
        },
      },
    });
    const user = userEvent.setup();

    await rateAllAndSend(user);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Keep comments to 1,000 words or fewer.");
    expect(document.activeElement).toBe(commentsBox());
    expect((within(statementGroup(PROMPTS[0]!)).getByRole("radio", { name: "Highly disagree" }) as HTMLInputElement).checked).toBe(true);
    expect((within(statementGroup(PROMPTS[2]!)).getByRole("radio", { name: "Highly agree" }) as HTMLInputElement).checked).toBe(true);
  });

  it("on 403 FORBIDDEN_ROLE, drops the seat and shows the no-seat screen", async () => {
    openSurvey({
      [SURVEY]: {
        status: 403,
        body: { code: "FORBIDDEN_ROLE", message: "Only participants.", details: null },
      },
    });
    const user = userEvent.setup();

    await rateAllAndSend(user);

    expect(await screen.findByRole("heading", { name: "You haven't joined this game" })).toBeTruthy();
  });
});

describe("packs with no feedback survey (react-survey 03)", () => {
  it.each([
    ["null perceptionSurvey", null],
    [
      "empty survey items",
      { items: [] },
    ],
  ])("for a pack with %s, shows the notice with no form and records no survey request", async (_label, perceptionSurvey) => {
    const requests = openSurvey({
      [PINNED_PACK]: packDetailReply(packDetail({ id: "diabe-teach", version: "1.0.0", perceptionSurvey })),
    });

    expect(await screen.findByText("This game has no feedback survey.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Send my answers" })).toBeNull();
    expect(screen.queryByRole("radio")).toBeNull();
    expect(sent(requests, SURVEY)).toHaveLength(0);
  });
});
