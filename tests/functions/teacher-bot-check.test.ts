import type { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import type { HumanCheckVerdict } from "../../src/application/ports/outbound/human-check.port.js";
import { describe, expect, it } from "vitest";
import { createResendSignUpCodeHandler } from "../../netlify/functions/accounts/resend-sign-up-code.js";
import { createSignInHandler } from "../../netlify/functions/accounts/sign-in.js";
import { createSignUpHandler } from "../../netlify/functions/accounts/sign-up.js";
import { createVerifySignUpHandler } from "../../netlify/functions/accounts/verify-sign-up.js";
import { Argon2PasswordHasher } from "../../src/adapters/outbound/argon2-password-hasher.js";
import { FakeEmailSender } from "../../src/adapters/outbound/email/fake-email-sender.js";
import { FakeClock } from "../../src/adapters/outbound/fake-clock.js";
import { FixedSignUpCodeSource } from "../../src/adapters/outbound/fixed-sign-up-code-source.js";
import { HmacAccountTokenAdapter } from "../../src/adapters/outbound/hmac-account-token-adapter.js";
import { HmacAesSignUpCodeCipher } from "../../src/adapters/outbound/hmac-aes-sign-up-code-cipher.js";
import { FakeHumanCheck } from "../../src/adapters/outbound/human-check/fake-human-check.js";
import { InMemoryInstructorAccountRepository } from "../../src/adapters/outbound/in-memory-instructor-account-repository.js";
import { InMemoryPendingSignUpRepository } from "../../src/adapters/outbound/in-memory-pending-sign-up-repository.js";
import { PinoLogger } from "../../src/adapters/outbound/pino-logger.js";
import { InMemoryLogSink } from "../support/in-memory-log-sink.js";

const API_KEY = "test-api-key";
const PASSWORD = "correct horse battery";
const EMAIL = "rahman.s@aku.edu";
const TOKEN = "turnstile-token-from-the-widget";
const FIELD = "cf-turnstile-response";

type Handler = (event: APIGatewayProxyEvent, context: never) => Promise<unknown>;

function makeWorld(options: { humanCheck?: FakeHumanCheck; signUpEmailVerification?: "on" | "off" } = {}) {
  const clock = new FakeClock(new Date("2026-11-19T08:00:00.000Z"));
  const accountRepo = new InMemoryInstructorAccountRepository();
  const pendingSignUpRepo = new InMemoryPendingSignUpRepository();
  const emailSender = new FakeEmailSender();
  const accountTokens = new HmacAccountTokenAdapter("test-account-token-secret", clock);
  let nextId = 0;
  const deps = {
    accountRepo,
    pendingSignUpRepo,
    emailSender,
    signUpCodeSource: new FixedSignUpCodeSource(),
    signUpCodeCipher: new HmacAesSignUpCodeCipher("test-sign-up-code-secret"),
    passwordHasher: new Argon2PasswordHasher(),
    accountTokenSigner: accountTokens,
    accountTokenVerifier: accountTokens,
    idGenerator: {
      generate: () => `account-${++nextId}`,
    },
    clock,
    apiKey: API_KEY,
    requireApiKey: true,
    signUpEmailVerification: options.signUpEmailVerification ?? "on",
    humanCheck: options.humanCheck,
  };
  return {
    accountRepo,
    pendingSignUpRepo,
    emailSender,
    signUp: createSignUpHandler(deps) as unknown as Handler,
    signIn: createSignInHandler(deps) as unknown as Handler,
    resend: createResendSignUpCodeHandler(deps) as unknown as Handler,
    verify: createVerifySignUpHandler(deps) as unknown as Handler,
  };
}

function event(path: string, body: unknown, options: { logger?: PinoLogger; sourceIp?: string; rawBody?: string } = {}): APIGatewayProxyEvent {
  return {
    ...(options.logger
      ? { logger: options.logger }
      : {}),
    httpMethod: "POST",
    path,
    headers: { "content-type": "application/json", "x-api-key": API_KEY },
    body: options.rawBody ?? JSON.stringify(body),
    isBase64Encoded: false,
    pathParameters: null,
    queryStringParameters: null,
    multiValueHeaders: {},
    multiValueQueryStringParameters: null,
    stageVariables: null,
    requestContext: {
      identity: { sourceIp: options.sourceIp ?? "" },
    } as never,
    resource: "",
  };
}

async function call(handler: Handler, request: APIGatewayProxyEvent) {
  const result = (await handler(request, {} as never)) as APIGatewayProxyResult;
  return {
    status: result.statusCode,
    body: JSON.parse(result.body) as Record<string, unknown>,
  };
}

const SIGN_UP = "/api/v1/accounts/sign-up";
const SIGN_IN = "/api/v1/accounts/sign-in";
const RESEND = "/api/v1/accounts/sign-up/resend";
const VERIFY = "/api/v1/accounts/sign-up/verify";

const FAILED: HumanCheckVerdict = {
  outcome: "failed",
  reasons: ["invalid-input-response"],
};
const UNAVAILABLE: HumanCheckVerdict = {
  outcome: "unavailable",
  reasons: ["timeout"],
};

describe("bot check on sign-up (teacher-bot-check 01)", () => {
  it("a passing token reaches sign-up: 202, the code emailed, the token checked once with the caller's IP", async () => {
    const humanCheck = new FakeHumanCheck();
    const world = makeWorld({ humanCheck });

    const res = await call(world.signUp, event(SIGN_UP, { email: EMAIL, password: PASSWORD, [FIELD]: TOKEN }, { sourceIp: "203.0.113.7" }));

    expect(res.status).toBe(202);
    expect(world.emailSender.sent).toHaveLength(1);
    expect(humanCheck.requests).toEqual([
      { token: TOKEN, remoteIp: "203.0.113.7" },
    ]);
  });

  it("no token: 400 HUMAN_CHECK_FAILED, Cloudflare never asked, nothing stored or emailed", async () => {
    const humanCheck = new FakeHumanCheck();
    const world = makeWorld({ humanCheck });

    const res = await call(world.signUp, event(SIGN_UP, { email: EMAIL, password: PASSWORD }));

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("HUMAN_CHECK_FAILED");
    expect(humanCheck.requests).toHaveLength(0);
    expect(await world.pendingSignUpRepo.findByEmail(EMAIL)).toBeNull();
    expect(world.emailSender.sent).toHaveLength(0);
  });

  it("a refused token: 400 HUMAN_CHECK_FAILED, nothing stored or emailed", async () => {
    const world = makeWorld({
      humanCheck: new FakeHumanCheck(FAILED),
    });

    const res = await call(world.signUp, event(SIGN_UP, { email: EMAIL, password: PASSWORD, [FIELD]: TOKEN }));

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("HUMAN_CHECK_FAILED");
    expect(await world.pendingSignUpRepo.findByEmail(EMAIL)).toBeNull();
    expect(world.emailSender.sent).toHaveLength(0);
  });

  it("cloudflare unavailable: 503 HUMAN_CHECK_UNAVAILABLE", async () => {
    const world = makeWorld({
      humanCheck: new FakeHumanCheck(UNAVAILABLE),
    });

    const res = await call(world.signUp, event(SIGN_UP, { email: EMAIL, password: PASSWORD, [FIELD]: TOKEN }));

    expect(res.status).toBe(503);
    expect(res.body.code).toBe("HUMAN_CHECK_UNAVAILABLE");
  });

  it("a body that breaks the schema is 400 INVALID_REQUEST_BODY without asking Cloudflare", async () => {
    const humanCheck = new FakeHumanCheck();
    const world = makeWorld({ humanCheck });

    const res = await call(world.signUp, event(SIGN_UP, { email: EMAIL, password: "short", [FIELD]: TOKEN }));

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("INVALID_REQUEST_BODY");
    expect(humanCheck.requests).toHaveLength(0);
  });

  it("a token that is not a string is refused without asking Cloudflare", async () => {
    const humanCheck = new FakeHumanCheck();
    const world = makeWorld({ humanCheck });

    const res = await call(world.signUp, event(SIGN_UP, { email: EMAIL, password: PASSWORD, [FIELD]: 42 }));

    expect(res.status).toBe(400);
    expect(humanCheck.requests).toHaveLength(0);
  });

  it("with verification off the check still runs before the account is created", async () => {
    const world = makeWorld({
      humanCheck: new FakeHumanCheck(FAILED),
      signUpEmailVerification: "off",
    });

    const res = await call(world.signUp, event(SIGN_UP, { email: EMAIL, password: PASSWORD, [FIELD]: TOKEN }));

    expect(res.status).toBe(400);
    expect(world.accountRepo.storedRecords()).toHaveLength(0);
  });

  it("logs the outcome and Cloudflare's codes, never the token", async () => {
    const world = makeWorld({
      humanCheck: new FakeHumanCheck(FAILED),
    });
    const sink = new InMemoryLogSink();
    const logger = PinoLogger.create({ level: "debug", pretty: false, destination: sink });

    await call(world.signUp, event(SIGN_UP, { email: EMAIL, password: PASSWORD, [FIELD]: TOKEN }, { logger }));

    const line = sink.lines().find(entry => entry.msg === "human check refused");
    expect(line).toMatchObject({
      outcome: "failed",
      reasons: ["invalid-input-response"],
    });
    expect(sink.raw).not.toContain(TOKEN);
  });
});

describe("bot check on sign-in and resend (teacher-bot-check 01)", () => {
  async function registered(world: ReturnType<typeof makeWorld>) {
    await call(world.signUp, event(SIGN_UP, { email: EMAIL, password: PASSWORD, [FIELD]: TOKEN }));
    const verified = await call(world.verify, event(VERIFY, { email: EMAIL, code: FixedSignUpCodeSource.DEFAULT_CODE }));
    expect(verified.status).toBe(201);
  }

  it("sign-in with a passing token signs in; without one it is 400 before the password is checked", async () => {
    const humanCheck = new FakeHumanCheck();
    const world = makeWorld({ humanCheck });
    await registered(world);

    const ok = await call(world.signIn, event(SIGN_IN, { email: EMAIL, password: PASSWORD, [FIELD]: TOKEN }));
    expect(ok.status).toBe(200);

    const missing = await call(world.signIn, event(SIGN_IN, { email: EMAIL, password: "wrong password!" }));
    expect(missing.status).toBe(400);
    expect(missing.body.code).toBe("HUMAN_CHECK_FAILED");
    const [stored] = world.accountRepo.storedRecords();
    expect(stored?.failedSignInCount ?? 0).toBe(0);
  });

  it("sign-in when Cloudflare is down is 503", async () => {
    const world = makeWorld({
      humanCheck: new FakeHumanCheck(UNAVAILABLE),
    });

    const res = await call(world.signIn, event(SIGN_IN, { email: EMAIL, password: PASSWORD, [FIELD]: TOKEN }));

    expect(res.status).toBe(503);
    expect(res.body.code).toBe("HUMAN_CHECK_UNAVAILABLE");
  });

  it("resend without a token is 400 and sends no email; with one it re-sends", async () => {
    const humanCheck = new FakeHumanCheck();
    const world = makeWorld({ humanCheck });
    await call(world.signUp, event(SIGN_UP, { email: EMAIL, password: PASSWORD, [FIELD]: TOKEN }));
    expect(world.emailSender.sent).toHaveLength(1);

    const missing = await call(world.resend, event(RESEND, { email: EMAIL }));
    expect(missing.status).toBe(400);
    expect(missing.body.code).toBe("HUMAN_CHECK_FAILED");
    expect(world.emailSender.sent).toHaveLength(1);

    const refused = new FakeHumanCheck(FAILED);
    const strict = makeWorld({ humanCheck: refused });
    expect((await call(strict.resend, event(RESEND, { email: EMAIL, [FIELD]: TOKEN }))).status).toBe(400);
  });

  it("verify needs no token", async () => {
    const humanCheck = new FakeHumanCheck();
    const world = makeWorld({ humanCheck });
    await call(world.signUp, event(SIGN_UP, { email: EMAIL, password: PASSWORD, [FIELD]: TOKEN }));

    const res = await call(world.verify, event(VERIFY, { email: EMAIL, code: FixedSignUpCodeSource.DEFAULT_CODE }));

    expect(res.status).toBe(201);
    expect(humanCheck.requests).toHaveLength(1);
  });
});

describe("bot check off (no TURNSTILE_SECRET_KEY) (teacher-bot-check 01)", () => {
  it("sign-up, sign-in and resend work with no token, and a stray token is ignored", async () => {
    const world = makeWorld();

    expect((await call(world.signUp, event(SIGN_UP, { email: EMAIL, password: PASSWORD }))).status).toBe(202);
    expect((await call(world.resend, event(RESEND, { email: EMAIL, [FIELD]: TOKEN }))).status).not.toBe(400);
    expect((await call(world.signIn, event(SIGN_IN, { email: EMAIL, password: PASSWORD }))).status).toBe(401);
  });
});
