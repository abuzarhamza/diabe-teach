import type { TestWorld } from "../support/world.js";
import { Then, When } from "@cucumber/cucumber";
import { expect } from "chai";
import { DevOutbox } from "../support/dev-outbox.js";
import { confirmPasswordReset, requestPasswordReset } from "../support/http-client.js";

When(
  "the teacher asks to reset their password",
  async function (this: TestWorld) {
    this.emailsToTeacherBefore = DevOutbox.messagesTo(this.teacherEmail!).length;
    this.lastResponse = await requestPasswordReset({ email: this.teacherEmail! });
    this.parseLastResponse();
  },
);

When(
  "someone asks to reset the password of {string}",
  async function (this: TestWorld, email: string) {
    this.lastResponse = await requestPasswordReset({ email });
    this.parseLastResponse();
  },
);

Then(
  "the reset response should say a reset was requested",
  function (this: TestWorld) {
    expect(this.lastResponseBody).to.deep.equal({ status: "reset-requested", resendAfterSec: 60 });
  },
);

Then(
  "a password reset code should have been emailed to the teacher",
  function (this: TestWorld) {
    expect(DevOutbox.messagesTo(this.teacherEmail!)).to.have.length(this.emailsToTeacherBefore + 1);
    expect(DevOutbox.lastPasswordResetCodeFor(this.teacherEmail!)).to.match(/^[A-Z2-9]{8}$/);
  },
);

Then(
  "nothing should have been emailed to {string}",
  (email: string) => {
    expect(DevOutbox.messagesTo(email)).to.have.length(0);
  },
);

When(
  "the teacher enters the emailed reset code with the new password {string}",
  async function (this: TestWorld, newPassword: string) {
    this.emailsToTeacherBefore = DevOutbox.messagesTo(this.teacherEmail!).length;
    this.lastResponse = await confirmPasswordReset({
      email: this.teacherEmail!,
      code: DevOutbox.lastPasswordResetCodeFor(this.teacherEmail!),
      newPassword,
    });
    this.parseLastResponse();
  },
);

When(
  "the teacher enters the reset code {string} with the new password {string}",
  async function (this: TestWorld, code: string, newPassword: string) {
    this.lastResponse = await confirmPasswordReset({ email: this.teacherEmail!, code, newPassword });
    this.parseLastResponse();
  },
);

Then(
  "the teacher should have been emailed that their password was changed",
  function (this: TestWorld) {
    const messages = DevOutbox.messagesTo(this.teacherEmail!);
    expect(messages).to.have.length(this.emailsToTeacherBefore + 1);
    expect(messages.at(-1)?.text).to.contain("Your password was changed");
  },
);
