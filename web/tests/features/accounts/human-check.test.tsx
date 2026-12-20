import type { TurnstileCallbacks } from "../../../src/api/turnstile.ts";
import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderTurnstile } from "../../../src/api/turnstile.ts";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { instructorAccountView, packListReply } from "../../support/pack-fixtures.ts";
import { renderApp } from "../../support/render-app.tsx";

// Cloudflare's script is never loaded in tests: the widget is a stub that hands out tokens on demand.
vi.mock("../../../src/api/turnstile.ts", () => ({
  renderTurnstile: vi.fn(),
}));

const SITE_KEY = "1x00000000000000000000AA";
const FIELD = "cf-turnstile-response";
const SIGN_IN = "POST /api/v1/accounts/sign-in";
const SIGN_UP = "POST /api/v1/accounts/sign-up";
const VERIFY = "POST /api/v1/accounts/sign-up/verify";
const RESEND = "POST /api/v1/accounts/sign-up/resend";

const accountTokenResponse = {
  accountId: "acc_01",
  email: "rahman.s@aku.edu",
  accountToken: "header.payload.signature",
  expiresAt: "2099-01-01T12:00:00.000Z",
};

interface StubWidget {
  callbacks: TurnstileCallbacks | null;
  resets: number;
  removed: number;
}

let widget: StubWidget;

function stubWidget(options: { fails?: boolean } = {}) {
  widget = { callbacks: null, resets: 0, removed: 0 };
  vi.mocked(renderTurnstile).mockImplementation(async (_element, callbacks) => {
    if (options.fails)
      throw new Error("blocked");
    widget.callbacks = callbacks;
    return {
      reset: () => {
        widget.resets += 1;
      },
      remove: () => {
        widget.removed += 1;
      },
    };
  });
}

// What Cloudflare does when it is happy: hands the page a token.
async function passCheck(token: string) {
  await vi.waitFor(() => expect(widget.callbacks).not.toBeNull());
  act(() => widget.callbacks!.onToken(token));
}

async function fillLogin(email = "rahman.s@aku.edu", password = "correct-horse-battery") {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Email"), email);
  await user.type(screen.getByLabelText("Password"), password);
  return user;
}

beforeEach(() => {
  stubWidget();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.mocked(renderTurnstile).mockReset();
});

describe("bot check off: no VITE_TURNSTILE_SITE_KEY (teacher-bot-check-web)", () => {
  it("shows no widget and sends no token with sign-in", async () => {
    vi.stubEnv("VITE_TURNSTILE_SITE_KEY", "");
    const requests = installFakeFetch({
      [SIGN_IN]: { status: 200, body: accountTokenResponse },
      "GET /api/v1/accounts/me": { status: 200, body: instructorAccountView },
      "GET /api/v1/packs": packListReply([]),
    });
    renderApp("/login");

    const user = await fillLogin();
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("heading", { name: "Game setup" })).toBeTruthy();
    expect(screen.queryByTestId("human-check")).toBeNull();
    expect(renderTurnstile).not.toHaveBeenCalled();
    expect(requests[0]!.body).toEqual({ email: "rahman.s@aku.edu", password: "correct-horse-battery" });
  });
});

describe("bot check on the Login screen (teacher-bot-check-web)", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_TURNSTILE_SITE_KEY", SITE_KEY);
  });

  it("renders the widget with the site key and sends its token with sign-in", async () => {
    const requests = installFakeFetch({
      [SIGN_IN]: { status: 200, body: accountTokenResponse },
      "GET /api/v1/accounts/me": { status: 200, body: instructorAccountView },
      "GET /api/v1/packs": packListReply([]),
    });
    renderApp("/login");
    expect(screen.getByTestId("human-check")).toBeTruthy();
    await passCheck("token-1");

    const user = await fillLogin();
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("heading", { name: "Game setup" })).toBeTruthy();
    expect(widget.callbacks!.siteKey).toBe(SITE_KEY);
    expect(requests[0]!.body).toEqual({ email: "rahman.s@aku.edu", password: "correct-horse-battery", [FIELD]: "token-1" });
  });

  it("sends the token with Create account", async () => {
    const requests = installFakeFetch({
      [SIGN_UP]: {
        status: 202,
        body: { status: "code-sent", resendAfterSec: 60 },
      },
    });
    renderApp("/login");
    await passCheck("token-2");

    const user = await fillLogin();
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByRole("heading", { name: "Enter your code" })).toBeTruthy();
    expect(requests[0]!.body).toMatchObject({ [FIELD]: "token-2" });
  });

  it("before the check has finished: says to wait a moment and sends nothing", async () => {
    const requests = installFakeFetch({
      [SIGN_IN]: { status: 200, body: accountTokenResponse },
    });
    renderApp("/login");

    const user = await fillLogin();
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Finishing the check that you're a person. Try again in a moment.")).toBeTruthy();
    expect(requests).toHaveLength(0);
  });

  it("a script that does not load: says to turn off a blocker and reload", async () => {
    stubWidget({ fails: true });
    installFakeFetch({});
    renderApp("/login");

    const user = await fillLogin();
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("The check that you're a person didn't load. Turn off any blocker for this site and reload the page.")).toBeTruthy();
  });

  it("a wrong password: the used token is dropped and the widget asked for a new one", async () => {
    const requests = installFakeFetch({
      [SIGN_IN]: {
        status: 401,
        body: { code: "INVALID_CREDENTIALS", message: "Email or password is incorrect.", details: null },
      },
    });
    renderApp("/login");
    await passCheck("token-1");

    const user = await fillLogin();
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Wrong email or password.")).toBeTruthy();
    expect(widget.resets).toBe(1);

    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Finishing the check that you're a person. Try again in a moment.")).toBeTruthy();
    expect(requests).toHaveLength(1);

    await passCheck("token-2");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await vi.waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[1]!.body).toMatchObject({ [FIELD]: "token-2" });
  });

  it("an expired token counts as none", async () => {
    const requests = installFakeFetch({});
    renderApp("/login");
    await passCheck("token-1");
    act(() => widget.callbacks!.onNoToken());

    const user = await fillLogin();
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Finishing the check that you're a person. Try again in a moment.")).toBeTruthy();
    expect(requests).toHaveLength(0);
  });

  it("words both server refusals", async () => {
    installFakeFetch({
      [SIGN_IN]: {
        status: 400,
        body: { code: "HUMAN_CHECK_FAILED", message: "server words", details: null },
      },
      [SIGN_UP]: {
        status: 503,
        body: { code: "HUMAN_CHECK_UNAVAILABLE", message: "server words", details: null },
      },
    });
    renderApp("/login");
    await passCheck("token-1");

    const user = await fillLogin();
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("We couldn't confirm you're a person. Try again.")).toBeTruthy();

    await passCheck("token-2");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("The check that you're a person isn't working right now. Try again in a few minutes.")).toBeTruthy();
  });
});

describe("bot check on \"Enter your code\" (teacher-bot-check-web)", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_TURNSTILE_SITE_KEY", SITE_KEY);
  });

  it("send the code again carries the token; a second send waits for a new one", async () => {
    const requests = installFakeFetch({
      [RESEND]: {
        status: 202,
        body: { status: "code-sent", resendAfterSec: 60 },
      },
    });
    renderApp("/verify-email");
    await passCheck("token-1");
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Email"), "new.teacher@aku.edu");

    await user.click(screen.getByRole("button", { name: "Send the code again" }));
    expect(await screen.findByText("We emailed the code again.")).toBeTruthy();
    expect(requests[0]!.body).toEqual({ email: "new.teacher@aku.edu", [FIELD]: "token-1" });
    expect(widget.resets).toBe(1);

    await user.click(screen.getByRole("button", { name: "Send the code again" }));
    expect(await screen.findByText("Finishing the check that you're a person. Try again in a moment.")).toBeTruthy();
    expect(requests).toHaveLength(1);
  });

  it("the code itself needs no token", async () => {
    const requests = installFakeFetch({
      [VERIFY]: { status: 201, body: accountTokenResponse },
      "GET /api/v1/accounts/me": { status: 200, body: instructorAccountView },
      "GET /api/v1/packs": packListReply([]),
    });
    renderApp("/verify-email");
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Email"), "new.teacher@aku.edu");
    await user.type(screen.getByLabelText("Code"), "K7PM4RX9");

    await user.click(screen.getByRole("button", { name: "Create my account" }));

    expect(await screen.findByRole("heading", { name: "Game setup" })).toBeTruthy();
    expect(requests[0]!.body).toEqual({ email: "new.teacher@aku.edu", code: "K7PM4RX9" });
  });
});
