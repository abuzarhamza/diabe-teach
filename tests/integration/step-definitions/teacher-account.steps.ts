import type { TestWorld } from "../support/world.js";
import { randomUUID } from "node:crypto";
import { Given, Then, When } from "@cucumber/cucumber";
import { expect } from "chai";
import { DevOutbox } from "../support/dev-outbox.js";
import { getCurrentAccount, resendSignUpCode, signInInstructor, signUpInstructor, verifySignUp } from "../support/http-client.js";
import { createTeacherAccount } from "../support/teacher-sign-up.js";

interface AccountTokenResponse {
  readonly accountId: string;
  readonly email: string;
  readonly accountToken: string;
  readonly expiresAt: string;
}

interface CurrentAccountResponse {
  readonly accountId: string;
  readonly email: string;
  readonly createdAt: string;
}

Given("a teacher with a new email address", function (this: TestWorld) {
  // The dev server's database outlives a run, so every scenario needs its own email.
  this.teacherEmail = `teacher-${randomUUID()}@example.edu`;
});

/** Keeps the account id and Account Token of a 201 verify response. */
function rememberAccount(world: TestWorld): void {
  if (world.lastResponse?.statusCode === 201) {
    const body = world.lastResponseBody as AccountTokenResponse;
    world.signedUpAccountId = body.accountId;
    world.accountToken = body.accountToken;
  }
}

When(
  "the teacher signs up with the password {string}",
  async function (this: TestWorld, password: string) {
    this.emailsToTeacherBefore = DevOutbox.messagesTo(this.teacherEmail!).length;
    this.lastResponse = await signUpInstructor({ email: this.teacherEmail!, password });
    this.parseLastResponse();
  },
);

When(
  "the teacher creates an account with the password {string}",
  async function (this: TestWorld, password: string) {
    this.lastResponse = await createTeacherAccount(this.teacherEmail!, password);
    this.parseLastResponse();
    rememberAccount(this);
  },
);

When(
  "the teacher enters the emailed code",
  async function (this: TestWorld) {
    this.lastResponse = await verifySignUp({
      email: this.teacherEmail!,
      code: DevOutbox.lastSignUpCodeFor(this.teacherEmail!),
    });
    this.parseLastResponse();
    rememberAccount(this);
  },
);

When(
  "the teacher enters the code {string}",
  async function (this: TestWorld, code: string) {
    this.lastResponse = await verifySignUp({ email: this.teacherEmail!, code });
    this.parseLastResponse();
  },
);

Then(
  "the sign-up response should say the code was sent",
  function (this: TestWorld) {
    expect(this.lastResponseBody).to.deep.equal({ status: "code-sent", resendAfterSec: 60 });
  },
);

Then(
  "an 8-character code should have been emailed to the teacher",
  function (this: TestWorld) {
    expect(DevOutbox.messagesTo(this.teacherEmail!)).to.have.length(this.emailsToTeacherBefore + 1);
    expect(DevOutbox.lastSignUpCodeFor(this.teacherEmail!)).to.match(/^[A-Z2-9]{8}$/);
  },
);

Then(
  "the teacher should have been emailed the same code again",
  function (this: TestWorld) {
    const messages = DevOutbox.messagesTo(this.teacherEmail!);
    expect(messages).to.have.length(this.emailsToTeacherBefore + 1);
    const codes = messages.slice(-2).map(message => DevOutbox.codeIn(message.text));
    expect(codes).to.have.length(2);
    expect(codes[0]).to.match(/^[A-Z2-9]{8}$/);
    expect(codes[1]).to.equal(codes[0]);
  },
);

Then(
  "no new code should have been emailed to the teacher",
  function (this: TestWorld) {
    expect(DevOutbox.messagesTo(this.teacherEmail!)).to.have.length(this.emailsToTeacherBefore);
  },
);

When(
  "the teacher asks for the code again",
  async function (this: TestWorld) {
    this.emailsToTeacherBefore = DevOutbox.messagesTo(this.teacherEmail!).length;
    this.lastResponse = await resendSignUpCode({ email: this.teacherEmail! });
    this.parseLastResponse();
    const details = (this.lastResponseBody as { details?: { retryAfterSec?: number } }).details;
    if (this.lastResponse.statusCode === 429 && typeof details?.retryAfterSec === "number") {
      this.resendRetryAfterSec = details.retryAfterSec;
    }
  },
);

Then(
  "the error should say to wait between 1 and {int} seconds",
  function (this: TestWorld, maxSeconds: number) {
    const retryAfterSec = (this.lastResponseBody as { details?: { retryAfterSec?: unknown } }).details?.retryAfterSec;
    expect(retryAfterSec).to.be.a("number").within(1, maxSeconds);
  },
);

Then(
  "the sign-up response should say the code may be sent again within a minute",
  function (this: TestWorld) {
    const body = this.lastResponseBody as { status?: string; resendAfterSec?: unknown };
    expect(body.status).to.equal("code-sent");
    expect(body.resendAfterSec).to.be.a("number").within(1, 60);
  },
);

// Real time: the dev server runs on the system clock (at most one minute).
When(
  "the teacher waits as long as they were told",
  { timeout: 90_000 },
  async function (this: TestWorld) {
    await new Promise(resolve => setTimeout(resolve, this.resendRetryAfterSec * 1000 + 1000));
  },
);

Then(
  "the error should say {int} tries are left",
  function (this: TestWorld, triesLeft: number) {
    expect((this.lastResponseBody as { details?: unknown }).details).to.deep.equal({ triesLeft });
  },
);

When(
  "the teacher signs up with email {string} and the password {string}",
  async function (this: TestWorld, email: string, password: string) {
    this.lastResponse = await signUpInstructor({ email, password });
    this.parseLastResponse();
  },
);

When(
  "the teacher signs up again with their email in uppercase with surrounding spaces and the password {string}",
  async function (this: TestWorld, password: string) {
    this.emailsToTeacherBefore = DevOutbox.messagesTo(this.teacherEmail!).length;
    this.lastResponse = await signUpInstructor({
      email: `  ${this.teacherEmail!.toUpperCase()}  `,
      password,
    });
    this.parseLastResponse();
  },
);

When(
  "the teacher signs in with the password {string}",
  async function (this: TestWorld, password: string) {
    this.lastResponse = await signInInstructor({ email: this.teacherEmail!, password });
    this.parseLastResponse();
    if (this.lastResponse.statusCode === 200) {
      this.accountToken = (this.lastResponseBody as AccountTokenResponse).accountToken;
    }
  },
);

When(
  "someone who has not signed in checks their current account",
  async function (this: TestWorld) {
    this.lastResponse = await getCurrentAccount();
    this.parseLastResponse();
  },
);

When(
  "the teacher checks their current account",
  async function (this: TestWorld) {
    this.lastResponse = await getCurrentAccount(this.accountToken ?? undefined);
    this.parseLastResponse();
  },
);

When(
  "the teacher checks their current account using the session's instructorToken",
  async function (this: TestWorld) {
    this.lastResponse = await getCurrentAccount(this.instructorToken!);
    this.parseLastResponse();
  },
);

Then(
  "the response should contain an Account Token for the teacher's email",
  function (this: TestWorld) {
    const body = this.lastResponseBody as AccountTokenResponse;
    expect(body.email).to.equal(this.teacherEmail);
    expect(body.accountToken).to.be.a("string").and.not.equal("");
    expect(body.accountId).to.be.a("string").and.not.equal("");
  },
);

Then(
  "the signed-in account should be the one created at sign-up",
  function (this: TestWorld) {
    expect((this.lastResponseBody as AccountTokenResponse).accountId).to.equal(this.signedUpAccountId);
  },
);

Then(
  "the current account response should match the signed-up teacher",
  function (this: TestWorld) {
    const body = this.lastResponseBody as CurrentAccountResponse;
    expect(body.accountId).to.equal(this.signedUpAccountId);
    expect(body.email).to.equal(this.teacherEmail);
    expect(body.createdAt).to.be.a("string").and.not.equal("");
    expect(Number.isNaN(Date.parse(body.createdAt))).to.equal(false);
  },
);

Then(
  "the error details should include a lockedUntil timestamp",
  function (this: TestWorld) {
    const body = this.lastResponseBody as { details?: { lockedUntil?: string } };
    expect(body.details?.lockedUntil).to.be.a("string").and.not.equal("");
    expect(Number.isNaN(Date.parse(body.details?.lockedUntil ?? ""))).to.equal(false);
  },
);
