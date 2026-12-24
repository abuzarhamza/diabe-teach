import type { FakeReply } from "../../support/fake-fetch.ts";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { instructorAccountView, packListReply } from "../../support/pack-fixtures.ts";
import { renderApp } from "../../support/render-app.tsx";

const ACCOUNT_KEY = "cc-account-token-v1";
const REQUEST = "POST /api/v1/accounts/password-reset";
const CONFIRM = "POST /api/v1/accounts/password-reset/confirm";
const SENT = "If an account uses this email, we sent it a code. It works for 5 days.";

const requested: FakeReply = {
  status: 202,
  body: { status: "reset-requested", resendAfterSec: 60 },
};
const accountTokenResponse = {
  accountId: "acc_01",
  email: "rahman.s@aku.edu",
  accountToken: "header.payload.signature",
  expiresAt: "2099-01-01T12:00:00.000Z",
};

function refusal(status: number, code: string, details: Record<string, unknown> | null = null): FakeReply {
  return {
    status,
    body: { code, message: `server says ${code}`, details },
  };
}

async function askForCode(email = "rahman.s@aku.edu") {
  const user = userEvent.setup();
  await user.clear(screen.getByLabelText("Email"));
  await user.type(screen.getByLabelText("Email"), email);
  await user.click(screen.getByRole("button", { name: "Email me a code" }));
  return user;
}

async function setPassword(user: ReturnType<typeof userEvent.setup>, code: string, password: string, again = password) {
  await user.type(screen.getByLabelText("Code"), code);
  await user.type(screen.getByLabelText("New password"), password);
  await user.type(screen.getByLabelText("Confirm new password"), again);
  await user.click(screen.getByRole("button", { name: "Set new password" }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("\"Forgot your password?\" on the Login screen", () => {
  it("opens /reset-password with the email typed so far", async () => {
    const { router } = renderApp("/login");
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("Email"), " rahman.s@aku.edu ");
    await user.click(screen.getByRole("link", { name: "Forgot your password?" }));

    expect(await screen.findByRole("heading", { name: "Reset your password" })).toBeTruthy();
    expect(router.state.location.pathname).toBe("/reset-password");
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("rahman.s@aku.edu");
  });
});

describe("reset your password screen (password-reset-web)", () => {
  it("202: sends the trimmed email, says a code is on its way, and asks for the code and a new password", async () => {
    const requests = installFakeFetch({ [REQUEST]: requested });
    renderApp("/reset-password");

    await askForCode(" rahman.s@aku.edu ");

    expect(await screen.findByText(SENT)).toBeTruthy();
    expect(requests[0]).toMatchObject({
      method: "POST",
      path: "/api/v1/accounts/password-reset",
      body: { email: "rahman.s@aku.edu" },
    });
    const code = screen.getByLabelText("Code");
    expect(code.getAttribute("autocomplete")).toBe("one-time-code");
    expect(screen.getByLabelText("New password").getAttribute("autocomplete")).toBe("new-password");
    expect(document.activeElement).toBe(code);
  });

  it("200: sends the code in capitals with the new password, stores the Account Token and opens Game Setup", async () => {
    const requests = installFakeFetch({
      [REQUEST]: requested,
      [CONFIRM]: { status: 200, body: accountTokenResponse },
      "GET /api/v1/accounts/me": { status: 200, body: instructorAccountView },
      "GET /api/v1/packs": packListReply([]),
    });
    const { router } = renderApp("/reset-password");
    const user = await askForCode();
    await screen.findByText(SENT);

    await setPassword(user, "k7pm-4rx9", "a brand new password");

    expect(await screen.findByRole("heading", { name: "Game setup" })).toBeTruthy();
    expect(router.state.location.pathname).toBe("/setup");
    expect(requests[1]).toMatchObject({
      path: "/api/v1/accounts/password-reset/confirm",
      body: { email: "rahman.s@aku.edu", code: "K7PM4RX9", newPassword: "a brand new password" },
    });
    expect(localStorage.getItem(ACCOUNT_KEY)).toContain("header.payload.signature");
  });

  it("\"I have a code\" goes straight to the second step without sending anything", async () => {
    const requests = installFakeFetch({});
    renderApp("/reset-password");

    await userEvent.setup().click(screen.getByRole("button", { name: "I have a code" }));

    expect(screen.getByLabelText("Code")).toBeTruthy();
    expect(screen.queryByText(SENT)).toBeNull();
    expect(requests).toHaveLength(0);
  });

  it("refuses two different new passwords before sending anything", async () => {
    const requests = installFakeFetch({});
    renderApp("/reset-password");
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Email"), "rahman.s@aku.edu");
    await user.click(screen.getByRole("button", { name: "I have a code" }));

    await setPassword(user, "K7PM4RX9", "a brand new password", "a different password");

    expect(await screen.findByText("The two new passwords don't match.")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText("Confirm new password"));
    expect(requests).toHaveLength(0);
  });

  it("400 RESET_CODE_WRONG: says how many tries are left and puts the cursor in Code", async () => {
    installFakeFetch({
      [REQUEST]: requested,
      [CONFIRM]: refusal(400, "RESET_CODE_WRONG", { triesLeft: 4 }),
    });
    renderApp("/reset-password");
    const user = await askForCode();
    await screen.findByText(SENT);

    await setPassword(user, "K7PM4RX9", "a brand new password");

    expect(await screen.findByText("That code is not right. 4 tries left.")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText("Code"));
  });

  it("404 RESET_NOT_FOUND: says the code has ended and to ask for a new one", async () => {
    installFakeFetch({
      [CONFIRM]: refusal(404, "RESET_NOT_FOUND"),
    });
    renderApp("/reset-password");
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Email"), "rahman.s@aku.edu");
    await user.click(screen.getByRole("button", { name: "I have a code" }));

    await setPassword(user, "K7PM4RX9", "a brand new password");

    expect(await screen.findByText(/That code has ended/)).toBeTruthy();
  });

  it("503 PASSWORD_RESET_UNAVAILABLE: says reset isn't available on this site", async () => {
    installFakeFetch({
      [REQUEST]: refusal(503, "PASSWORD_RESET_UNAVAILABLE"),
    });
    renderApp("/reset-password");

    await askForCode();

    expect(await screen.findByText("Password reset isn't available on this site yet. Contact the site owner.")).toBeTruthy();
    expect(screen.queryByLabelText("Code")).toBeNull();
  });

  it("\"Send a new code\" asks again and says so", async () => {
    const requests = installFakeFetch({ [REQUEST]: requested });
    renderApp("/reset-password");
    const user = await askForCode();
    await screen.findByText(SENT);

    await user.click(screen.getByRole("button", { name: "Send a new code" }));

    expect(await screen.findByText(SENT)).toBeTruthy();
    expect(requests.filter(r => r.path === "/api/v1/accounts/password-reset")).toHaveLength(2);
  });
});
