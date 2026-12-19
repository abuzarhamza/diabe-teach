import type { FakeReply } from "../../support/fake-fetch.ts";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { instructorAccountView, packListReply } from "../../support/pack-fixtures.ts";
import { renderApp } from "../../support/render-app.tsx";

const ACCOUNT_KEY = "cc-account-token-v1";
const SIGN_UP = "POST /api/v1/accounts/sign-up";
const VERIFY = "POST /api/v1/accounts/sign-up/verify";
const RESEND = "POST /api/v1/accounts/sign-up/resend";

const accountTokenResponse = {
  accountId: "acc_02",
  email: "new.teacher@aku.edu",
  accountToken: "header.payload.signature",
  expiresAt: "2099-01-01T12:00:00.000Z",
};

const codeSent: FakeReply = {
  status: 202,
  body: { status: "code-sent", resendAfterSec: 60 },
};

function refusal(status: number, code: string, details: Record<string, unknown> | null = null): FakeReply {
  return {
    status,
    body: { code, message: `server says ${code}`, details },
  };
}

async function enterCode(code: string, email?: string) {
  const user = userEvent.setup();
  if (email !== undefined) {
    await user.clear(screen.getByLabelText("Email"));
    await user.type(screen.getByLabelText("Email"), email);
  }
  if (code)
    await user.type(screen.getByLabelText("Code"), code);
  await user.click(screen.getByRole("button", { name: "Create my account" }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("create account opens \"Enter your code\" (sign-up-code-screen)", () => {
  it("202 code-sent: opens /verify-email with the email filled in and says where the code went", async () => {
    const requests = installFakeFetch({ [SIGN_UP]: codeSent });
    const { router } = renderApp("/login");
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("Email"), "  New.Teacher@AKU.edu ");
    await user.type(screen.getByLabelText("Password"), "correct-horse-battery");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByRole("heading", { name: "Enter your code" })).toBeTruthy();
    expect(router.state.location.pathname).toBe("/verify-email");
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("New.Teacher@AKU.edu");
    expect(screen.getByText(/We emailed an 8-character code to/).textContent).toContain("New.Teacher@AKU.edu");
    expect(document.activeElement).toBe(screen.getByLabelText("Code"));
    expect(requests).toHaveLength(1);
    expect(localStorage.getItem(ACCOUNT_KEY)).toBeNull();
  });

  it("503 EMAIL_NOT_SENT: stays on the Login screen and says to try again later", async () => {
    installFakeFetch({
      [SIGN_UP]: refusal(503, "EMAIL_NOT_SENT"),
    });
    const { router } = renderApp("/login");
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("Email"), "new.teacher@aku.edu");
    await user.type(screen.getByLabelText("Password"), "correct-horse-battery");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByText("We couldn't send the email. Try again in a few minutes.")).toBeTruthy();
    expect(router.state.location.pathname).toBe("/login");
  });

  it("the Login screen links to /verify-email for a teacher who already has a code", async () => {
    const { router } = renderApp("/login");

    await userEvent.setup().click(screen.getByRole("link", { name: "Already have a code? Enter it" }));

    expect(await screen.findByRole("heading", { name: "Enter your code" })).toBeTruthy();
    expect(router.state.location.pathname).toBe("/verify-email");
  });
});

describe("\"Enter your code\" screen (sign-up-code-screen)", () => {
  it("opened directly: empty Email and Code fields, the cursor in Email", () => {
    renderApp("/verify-email");

    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("");
    expect(document.activeElement).toBe(screen.getByLabelText("Email"));
    const code = screen.getByLabelText("Code");
    expect(code.getAttribute("autocomplete")).toBe("one-time-code");
    expect(code.getAttribute("autocapitalize")).toBe("characters");
  });

  it("201: sends the trimmed email and the code as typed, stores the Account Token and lands on Game Setup", async () => {
    const requests = installFakeFetch({
      [VERIFY]: { status: 201, body: accountTokenResponse },
      "GET /api/v1/accounts/me": { status: 200, body: instructorAccountView },
      "GET /api/v1/packs": packListReply([]),
    });
    const { router } = renderApp("/verify-email");

    await enterCode("k7pm-4rx9", " new.teacher@aku.edu ");

    expect(await screen.findByRole("heading", { name: "Game setup" })).toBeTruthy();
    expect(router.state.location.pathname).toBe("/setup");
    expect(requests[0]).toMatchObject({
      method: "POST",
      path: "/api/v1/accounts/sign-up/verify",
      body: { email: "new.teacher@aku.edu", code: "K7PM4RX9" },
    });
    expect(requests[0]!.headers.authorization).toBeUndefined();
    expect(JSON.parse(localStorage.getItem(ACCOUNT_KEY) ?? "null")).toEqual(accountTokenResponse);
  });

  it("a code with an O: says what a code looks like, focuses Code and sends nothing", async () => {
    const requests = installFakeFetch({
      [VERIFY]: { status: 201, body: accountTokenResponse },
    });
    renderApp("/verify-email");

    await enterCode("K7PO4RX9", "new.teacher@aku.edu");

    expect(await screen.findByText("Enter the 8 letters and numbers from the email. Codes never use 0, O, 1 or I.")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText("Code"));
    expect(requests).toHaveLength(0);
  });

  it("400 SIGN_UP_CODE_WRONG: says how many tries are left and focuses Code", async () => {
    installFakeFetch({
      [VERIFY]: refusal(400, "SIGN_UP_CODE_WRONG", { triesLeft: 4 }),
    });
    const { router } = renderApp("/verify-email");

    await enterCode("AAAABBBB", "new.teacher@aku.edu");

    expect(await screen.findByText("That code is not right. 4 tries left.")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText("Code"));
    expect(router.state.location.pathname).toBe("/verify-email");
    expect(localStorage.getItem(ACCOUNT_KEY)).toBeNull();
  });

  it("404 SIGN_UP_NOT_FOUND: says to create the account again, with a link back to the Login screen", async () => {
    installFakeFetch({
      [VERIFY]: refusal(404, "SIGN_UP_NOT_FOUND"),
    });
    renderApp("/verify-email");

    await enterCode("AAAABBBB", "new.teacher@aku.edu");

    expect(await screen.findByText(/No sign-up is waiting for this email/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to Create account" }).getAttribute("href")).toBe("/login");
  });

  it("disables both buttons while the code is being checked", async () => {
    let answer: (reply: FakeReply) => void = () => {};
    installFakeFetch({
      [VERIFY]: () => new Promise<FakeReply>((resolve) => {
        answer = resolve;
      }),
    });
    renderApp("/verify-email");

    await enterCode("K7PM4RX9", "new.teacher@aku.edu");

    await waitFor(() => expect(screen.getByRole("button", { name: "Create my account" }).hasAttribute("disabled")).toBe(true));
    expect(screen.getByRole("button", { name: "Send the code again" }).hasAttribute("disabled")).toBe(true);
    answer(refusal(400, "SIGN_UP_CODE_WRONG", { triesLeft: 2 }));
    expect(await screen.findByText("That code is not right. 2 tries left.")).toBeTruthy();
  });
});

describe("send the code again (sign-up-code-screen)", () => {
  async function resendFor(email: string) {
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Email"), email);
    await user.click(screen.getByRole("button", { name: "Send the code again" }));
  }

  it("202: sends only the trimmed email and says the code was emailed again", async () => {
    const requests = installFakeFetch({ [RESEND]: codeSent });
    renderApp("/verify-email");

    await resendFor(" new.teacher@aku.edu ");

    expect(await screen.findByText("We emailed the code again.")).toBeTruthy();
    expect(requests[0]).toMatchObject({
      method: "POST",
      path: "/api/v1/accounts/sign-up/resend",
      body: { email: "new.teacher@aku.edu" },
    });
  });

  it("429 RESEND_TOO_SOON: says how long to wait", async () => {
    installFakeFetch({
      [RESEND]: refusal(429, "RESEND_TOO_SOON", { retryAfterSec: 42 }),
    });
    renderApp("/verify-email");

    await resendFor("new.teacher@aku.edu");

    expect(await screen.findByText("Wait 42 seconds before asking again.")).toBeTruthy();
  });

  it("503 EMAIL_NOT_SENT: says to try again later", async () => {
    installFakeFetch({
      [RESEND]: refusal(503, "EMAIL_NOT_SENT"),
    });
    renderApp("/verify-email");

    await resendFor("new.teacher@aku.edu");

    expect(await screen.findByText("We couldn't send the email. Try again in a few minutes.")).toBeTruthy();
  });

  it("an email not shaped like one: says so, focuses Email and sends nothing", async () => {
    const requests = installFakeFetch({ [RESEND]: codeSent });
    renderApp("/verify-email");

    await resendFor("new.teacher@aku");

    expect(await screen.findByText("Enter a valid email address, like name@school.org.")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText("Email"));
    expect(requests).toHaveLength(0);
  });

  it("a later wrong code replaces the \"emailed again\" sentence", async () => {
    installFakeFetch({
      [RESEND]: codeSent,
      [VERIFY]: refusal(400, "SIGN_UP_CODE_WRONG", { triesLeft: 4 }),
    });
    renderApp("/verify-email");

    await resendFor("new.teacher@aku.edu");
    expect(await screen.findByText("We emailed the code again.")).toBeTruthy();
    await enterCode("AAAABBBB");

    expect(await screen.findByText("That code is not right. 4 tries left.")).toBeTruthy();
    expect(screen.queryByText("We emailed the code again.")).toBeNull();
  });
});
