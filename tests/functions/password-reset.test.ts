import type { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import type { PasswordResetServices } from "../../src/application/ports/outbound/password-reset.port.js";
import { describe, expect, it } from "vitest";
import { createConfirmPasswordResetHandler } from "../../netlify/functions/accounts/confirm-password-reset.js";
import { createRequestPasswordResetHandler } from "../../netlify/functions/accounts/request-password-reset.js";
import { createSignInHandler } from "../../netlify/functions/accounts/sign-in.js";
import { config as confirmConfig } from "../../netlify/functions/confirm-password-reset.js";
import { config as requestConfig } from "../../netlify/functions/request-password-reset.js";
import { Argon2PasswordHasher } from "../../src/adapters/outbound/argon2-password-hasher.js";
import { ConceptChainPasswordResetEmailTemplate } from "../../src/adapters/outbound/email/concept-chain-password-reset-email-template.js";
import { FakeEmailSender } from "../../src/adapters/outbound/email/fake-email-sender.js";
import { FakeClock } from "../../src/adapters/outbound/fake-clock.js";
import { FixedSignUpCodeSource } from "../../src/adapters/outbound/fixed-sign-up-code-source.js";
import { HmacAccountTokenAdapter } from "../../src/adapters/outbound/hmac-account-token-adapter.js";
import { HmacPasswordResetCodeHasher } from "../../src/adapters/outbound/hmac-password-reset-code-hasher.js";
import { FakeHumanCheck } from "../../src/adapters/outbound/human-check/fake-human-check.js";
import { InMemoryInstructorAccountRepository } from "../../src/adapters/outbound/in-memory-instructor-account-repository.js";
import { InMemoryPasswordResetRepository } from "../../src/adapters/outbound/in-memory-password-reset-repository.js";
import { PinoLogger } from "../../src/adapters/outbound/pino-logger.js";
import { InstructorAccount } from "../../src/domain/instructor-account/instructor-account.js";
import { PasswordReset } from "../../src/domain/password-reset/password-reset.js";
import { InMemoryLogSink } from "../support/in-memory-log-sink.js";

const API_KEY = "test-api-key";
const EMAIL = "rahman.s@aku.edu";
const OLD_PASSWORD = "the old forgotten password";
const NEW_PASSWORD = "a brand new password";
const FIRST_CODE = "K7PM4RX9";
const SECOND_CODE = "Q2WE3RTY";
const DAY_MS = 24 * 60 * 60 * 1000;

type Handler = (event: APIGatewayProxyEvent, context: never) => Promise<unknown>;

interface WorldOptions {
  readonly passwordReset?: false;
  readonly codes?: readonly string[];
  readonly humanCheck?: FakeHumanCheck;
}

async function makeWorld(options: WorldOptions = {}) {
  const clock = new FakeClock(new Date("2026-12-23T09:00:00.000Z"));
  const accountRepo = new InMemoryInstructorAccountRepository();
  const passwordResetRepo = new InMemoryPasswordResetRepository();
  const emailSender = new FakeEmailSender();
  const passwordHasher = new Argon2PasswordHasher();
  const accountTokens = new HmacAccountTokenAdapter("test-account-token-secret", clock);
  const passwordReset: PasswordResetServices = {
    repo: passwordResetRepo,
    codeHasher: new HmacPasswordResetCodeHasher("test-sign-up-code-secret"),
    emailTemplate: new ConceptChainPasswordResetEmailTemplate({ siteUrl: "https://conceptchain.test" }),
  };
  await accountRepo.create(InstructorAccount.register({
    accountId: "account-1",
    email: EMAIL,
    passwordHash: await passwordHasher.hash(OLD_PASSWORD),
    createdAt: clock.now(),
  }));
  const deps = {
    accountRepo,
    passwordReset: options.passwordReset === false
      ? undefined
      : passwordReset,
    passwordResetRepo,
    signUpCodeSource: new FixedSignUpCodeSource(...(options.codes ?? [FIRST_CODE, SECOND_CODE])),
    emailSender,
    passwordHasher,
    accountTokenSigner: accountTokens,
    accountTokenVerifier: accountTokens,
    clock,
    humanCheck: options.humanCheck,
    packRepo: undefined as never,
    apiKey: API_KEY,
    requireApiKey: true,
  };
  return {
    clock,
    accountRepo,
    passwordResetRepo,
    emailSender,
    request: createRequestPasswordResetHandler(deps) as unknown as Handler,
    confirm: createConfirmPasswordResetHandler(deps) as unknown as Handler,
    signIn: createSignInHandler(deps) as unknown as Handler,
  };
}

type World = Awaited<ReturnType<typeof makeWorld>>;

function event(path: string, body: unknown, logger?: PinoLogger): APIGatewayProxyEvent {
  return {
    ...(logger
      ? { logger }
      : {}),
    httpMethod: "POST",
    path,
    headers: { "content-type": "application/json", "x-api-key": API_KEY },
    body: JSON.stringify(body),
    isBase64Encoded: false,
    pathParameters: null,
    queryStringParameters: null,
    multiValueHeaders: {},
    multiValueQueryStringParameters: null,
    stageVariables: null,
    requestContext: {} as never,
    resource: "",
  } as APIGatewayProxyEvent;
}

async function call(handler: Handler, ev: APIGatewayProxyEvent) {
  const result = (await handler(ev, {} as never)) as APIGatewayProxyResult;
  return {
    status: result.statusCode,
    body: JSON.parse(result.body) as Record<string, unknown>,
    raw: result.body,
  };
}

function requestReset(world: World, email = EMAIL, logger?: PinoLogger) {
  return call(world.request, event("/api/v1/accounts/password-reset", { email }, logger));
}

function confirmReset(world: World, body: Record<string, unknown>, logger?: PinoLogger) {
  return call(world.confirm, event("/api/v1/accounts/password-reset/confirm", { email: EMAIL, newPassword: NEW_PASSWORD, ...body }, logger));
}

function signIn(world: World, password: string) {
  return call(world.signIn, event("/api/v1/accounts/sign-in", { email: EMAIL, password }));
}

function capturingLogger() {
  const sink = new InMemoryLogSink();
  return {
    sink,
    logger: PinoLogger.create({ level: "debug", pretty: false, destination: sink }),
  };
}

describe("the password reset routes", () => {
  it("are POST /api/v1/accounts/password-reset and /password-reset/confirm", () => {
    expect(requestConfig).toEqual({ path: "/api/v1/accounts/password-reset", method: "POST" });
    expect(confirmConfig).toEqual({ path: "/api/v1/accounts/password-reset/confirm", method: "POST" });
  });
});

describe("post /api/v1/accounts/password-reset", () => {
  it("emails an 8-character code that works for 5 days and answers 202 reset-requested", async () => {
    const world = await makeWorld();

    const res = await requestReset(world, "  Rahman.S@AKU.edu ");

    expect(res.status).toBe(202);
    expect(res.body).toEqual({ status: "reset-requested", resendAfterSec: 60 });
    expect(world.emailSender.sent).toHaveLength(1);
    const [email] = world.emailSender.sent;
    expect(email?.to).toBe(EMAIL);
    expect(email?.text).toContain(`password reset code is ${FIRST_CODE}`);
    expect(email?.html).toContain(FIRST_CODE);
    expect(email?.text).toContain("5 days");
    expect(email?.text).toContain("https://conceptchain.test/reset-password");
    const stored = await world.passwordResetRepo.findByEmail(EMAIL);
    expect(stored?.accountId).toBe("account-1");
    expect(stored?.lastMessageId).toBe("fake-1");
    expect(JSON.stringify(stored?.toProps())).not.toContain(FIRST_CODE);
  });

  it("answers an unknown email with the identical 202 body, sends nothing and stores nothing", async () => {
    const world = await makeWorld();

    const known = await requestReset(world);
    const unknown = await requestReset(world, "nobody@aku.edu");

    expect(unknown.status).toBe(202);
    expect(unknown.raw).toBe(known.raw);
    expect(world.emailSender.sent).toHaveLength(1);
    expect(await world.passwordResetRepo.findByEmail("nobody@aku.edu")).toBeNull();
  });

  it("asking again within a minute answers the same 202 and sends nothing, so it reveals nothing", async () => {
    const world = await makeWorld();
    const first = await requestReset(world);

    world.clock.advanceSeconds(30);
    const again = await requestReset(world);

    expect(again.status).toBe(202);
    expect(again.raw).toBe(first.raw);
    expect(world.emailSender.sent).toHaveLength(1);
  });

  it("a minute later sends a new code, and only the new code works", async () => {
    const world = await makeWorld();
    await requestReset(world);
    world.clock.advanceSeconds(60);

    await requestReset(world);

    expect(world.emailSender.sent[1]?.text).toContain(SECOND_CODE);
    const old = await confirmReset(world, { code: FIRST_CODE });
    expect(old.status).toBe(400);
    expect(old.body.code).toBe("RESET_CODE_WRONG");
    expect((await confirmReset(world, { code: SECOND_CODE })).status).toBe(200);
  });

  it("sends at most five emails an hour", async () => {
    const world = await makeWorld();
    for (let i = 0; i < 6; i++) {
      await requestReset(world);
      world.clock.advanceSeconds(60);
    }
    expect(world.emailSender.sent).toHaveLength(5);
    world.clock.advanceSeconds(55 * 60);
    await requestReset(world);
    expect(world.emailSender.sent).toHaveLength(6);
  });

  it("answers 400 for an email that is not shaped like one", async () => {
    const world = await makeWorld();
    const res = await requestReset(world, "not-an-email");
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("INVALID_REQUEST_BODY");
  });

  it("answers 503 EMAIL_NOT_SENT when the email service is down, and works once it recovers", async () => {
    const world = await makeWorld();
    world.emailSender.failing = true;

    const failed = await requestReset(world);

    expect(failed.status).toBe(503);
    expect(failed.body.code).toBe("EMAIL_NOT_SENT");
    world.emailSender.failing = false;
    expect((await requestReset(world)).status).toBe(202);
    expect(world.emailSender.sent).toHaveLength(1);
  });

  it("an unknown email never gets 503 EMAIL_NOT_SENT, even with the service down", async () => {
    const world = await makeWorld();
    world.emailSender.failing = true;
    expect((await requestReset(world, "nobody@aku.edu")).status).toBe(202);
  });

  it("logs the message id and accountId, never the email or the code", async () => {
    const world = await makeWorld();
    const { sink, logger } = capturingLogger();

    await requestReset(world, EMAIL, logger);
    await requestReset(world, "nobody@aku.edu", logger);

    const lines = sink.lines();
    expect(lines.some(line => line.msg === "password reset code sent" && line.messageId === "fake-1" && line.accountId === "account-1")).toBe(true);
    expect(lines.some(line => line.msg === "password reset requested for unknown email")).toBe(true);
    const raw = JSON.stringify(lines);
    expect(raw).not.toContain(EMAIL);
    expect(raw).not.toContain("nobody@aku.edu");
    expect(raw).not.toContain(FIRST_CODE);
  });

  it("is refused without the bot check token when the site's bot check is on", async () => {
    const world = await makeWorld({
      humanCheck: new FakeHumanCheck(),
    });
    const res = await requestReset(world);
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("HUMAN_CHECK_FAILED");
    expect(world.emailSender.sent).toHaveLength(0);
  });
});

describe("post /api/v1/accounts/password-reset/confirm", () => {
  it("sets the new password with the right code, answers 200 with a working Account Token, and ends the reset", async () => {
    const world = await makeWorld();
    await requestReset(world);

    const res = await confirmReset(world, { code: "k7pm-4rx9 " });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ accountId: "account-1", email: EMAIL });
    expect(typeof res.body.accountToken).toBe("string");
    expect(await world.passwordResetRepo.findByEmail(EMAIL)).toBeNull();
    expect((await signIn(world, NEW_PASSWORD)).status).toBe(200);
    expect((await signIn(world, OLD_PASSWORD)).status).toBe(401);
    expect((await world.accountRepo.findById("account-1"))?.passwordChangedAt).toEqual(world.clock.now());
  });

  it("emails a \"password changed\" notice after the reset", async () => {
    const world = await makeWorld();
    await requestReset(world);

    await confirmReset(world, { code: FIRST_CODE });

    expect(world.emailSender.sent).toHaveLength(2);
    expect(world.emailSender.sent[1]?.subject).toContain("password was changed");
    expect(world.emailSender.sent[1]?.to).toBe(EMAIL);
  });

  it("still answers 200 when the notice cannot be sent, and logs it", async () => {
    const world = await makeWorld();
    await requestReset(world);
    world.emailSender.failing = true;
    const { sink, logger } = capturingLogger();

    const res = await confirmReset(world, { code: FIRST_CODE }, logger);

    expect(res.status).toBe(200);
    expect(sink.lines().some(line => line.msg === "password changed notice not sent")).toBe(true);
    expect((await signIn(world, NEW_PASSWORD)).status).toBe(200);
  });

  it("lifts a sign-in lock from five wrong passwords", async () => {
    const world = await makeWorld();
    for (let i = 0; i < 5; i++) {
      await signIn(world, "a wrong password guess");
    }
    expect((await signIn(world, OLD_PASSWORD)).status).toBe(423);
    await requestReset(world);

    await confirmReset(world, { code: FIRST_CODE });

    expect((await signIn(world, NEW_PASSWORD)).status).toBe(200);
  });

  it("answers 400 RESET_CODE_WRONG with the tries left, and the fifth wrong code ends it with 404", async () => {
    const world = await makeWorld();
    await requestReset(world);

    for (const triesLeft of [4, 3, 2, 1]) {
      const wrong = await confirmReset(world, { code: SECOND_CODE });
      expect(wrong.status).toBe(400);
      expect(wrong.body).toMatchObject({
        code: "RESET_CODE_WRONG",
        details: { triesLeft },
      });
    }
    const fifth = await confirmReset(world, { code: SECOND_CODE });
    expect(fifth.status).toBe(404);
    expect(fifth.body.code).toBe("RESET_NOT_FOUND");
    expect((await confirmReset(world, { code: FIRST_CODE })).status).toBe(404);
    expect((await signIn(world, OLD_PASSWORD)).status).toBe(200);
  });

  it("a new password the rules refuse answers 400 naming newPassword and uses no try", async () => {
    const world = await makeWorld();
    await requestReset(world);

    const short = await confirmReset(world, { code: SECOND_CODE, newPassword: "too-short" });

    expect(short.status).toBe(400);
    expect(short.body.code).toBe("INVALID_REQUEST_BODY");
    expect((await world.passwordResetRepo.findByEmail(EMAIL))?.wrongTries).toBe(0);
  });

  it("the code works one second before 5 days and answers 404 at 5 days", async () => {
    const world = await makeWorld();
    await requestReset(world);
    world.clock.setNow(new Date(world.clock.now().getTime() + 5 * DAY_MS - 1000));
    expect((await confirmReset(world, { code: FIRST_CODE })).status).toBe(200);

    const late = await makeWorld();
    await requestReset(late);
    late.clock.setNow(new Date(late.clock.now().getTime() + 5 * DAY_MS));
    const res = await confirmReset(late, { code: FIRST_CODE });
    expect(res.status).toBe(404);
    expect(res.body.code).toBe("RESET_NOT_FOUND");
    expect(await late.passwordResetRepo.findByEmail(EMAIL)).toBeNull();
  });

  it("answers 404 RESET_NOT_FOUND when no reset was asked for, or for an unknown email", async () => {
    const world = await makeWorld();
    expect((await confirmReset(world, { code: FIRST_CODE })).status).toBe(404);
    expect((await confirmReset(world, { email: "nobody@aku.edu", code: FIRST_CODE })).status).toBe(404);
  });

  it("logs \"password changed\" with the accountId, never the email, code or passwords", async () => {
    const world = await makeWorld();
    await requestReset(world);
    const { sink, logger } = capturingLogger();

    await confirmReset(world, { code: FIRST_CODE }, logger);

    const lines = sink.lines();
    expect(lines.some(line => line.msg === "password changed" && line.accountId === "account-1")).toBe(true);
    const raw = JSON.stringify(lines);
    for (const secret of [EMAIL, FIRST_CODE, NEW_PASSWORD]) {
      expect(raw).not.toContain(secret);
    }
  });
});

describe("when the site cannot send email or has no SIGN_UP_CODE_SECRET", () => {
  it("both routes answer 503 PASSWORD_RESET_UNAVAILABLE, for known and unknown emails alike", async () => {
    const world = await makeWorld({ passwordReset: false });

    for (const email of [EMAIL, "nobody@aku.edu"]) {
      const res = await requestReset(world, email);
      expect(res.status).toBe(503);
      expect(res.body.code).toBe("PASSWORD_RESET_UNAVAILABLE");
    }
    const confirm = await confirmReset(world, { code: FIRST_CODE });
    expect(confirm.status).toBe(503);
    expect(confirm.body.code).toBe("PASSWORD_RESET_UNAVAILABLE");
    expect(world.emailSender.sent).toHaveLength(0);
  });
});

describe("password reset codes", () => {
  it("are stored only as a hash that a sign-up style hash of the same code never matches", async () => {
    const hasher = new HmacPasswordResetCodeHasher("shared-secret");
    const hash = hasher.hash(FIRST_CODE);
    expect(hash).not.toContain(FIRST_CODE);
    expect(hasher.matches(FIRST_CODE, hash)).toBe(true);
    expect(hasher.matches(SECOND_CODE, hash)).toBe(false);
    const { createHmac } = await import("node:crypto");
    const signUpStyle = createHmac("sha256", "shared-secret").update(FIRST_CODE).digest("base64url");
    expect(hasher.matches(FIRST_CODE, signUpStyle)).toBe(false);
    expect(new HmacPasswordResetCodeHasher("another-secret").matches(FIRST_CODE, hash)).toBe(false);
  });

  it("a stored reset never holds the plain code", async () => {
    const reset = PasswordReset.start({
      email: EMAIL,
      accountId: "a",
      codeHash: "h",
      now: new Date(),
    });
    expect(Object.keys(reset.toProps())).not.toContain("code");
  });
});
