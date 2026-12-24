import type { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import type { EmailSenderPort } from "../../src/application/ports/outbound/email-sender.port.js";
import type { SignUpCodeEmailContent, SignUpCodeEmailInput, SignUpCodeEmailTemplatePort } from "../../src/application/ports/outbound/sign-up-code-email-template.port.js";
import type { SignUpCodeCipherPort, SignUpCodeSourcePort } from "../../src/application/ports/outbound/sign-up-code.port.js";
import type { PendingSignUp } from "../../src/domain/pending-sign-up/pending-sign-up.js";
import { describe, expect, it } from "vitest";
import { createGetCurrentAccountHandler } from "../../netlify/functions/accounts/get-current-account.js";
import { createResendSignUpCodeHandler } from "../../netlify/functions/accounts/resend-sign-up-code.js";
import { createSignInHandler } from "../../netlify/functions/accounts/sign-in.js";
import { createSignUpHandler } from "../../netlify/functions/accounts/sign-up.js";
import { createVerifySignUpHandler } from "../../netlify/functions/accounts/verify-sign-up.js";
import { createGetPackByIdHandler } from "../../netlify/functions/packs/get-pack-by-id.js";
import { createGetSessionHandler } from "../../netlify/functions/sessions/get-session.js";
import { Argon2PasswordHasher } from "../../src/adapters/outbound/argon2-password-hasher.js";
import { FakeEmailSender } from "../../src/adapters/outbound/email/fake-email-sender.js";
import { UnconfiguredEmailSender } from "../../src/adapters/outbound/email/unconfigured-email-sender.js";
import { FakeClock } from "../../src/adapters/outbound/fake-clock.js";
import { FixedSignUpCodeSource } from "../../src/adapters/outbound/fixed-sign-up-code-source.js";
import { HmacAccountTokenAdapter } from "../../src/adapters/outbound/hmac-account-token-adapter.js";
import { HmacAesSignUpCodeCipher } from "../../src/adapters/outbound/hmac-aes-sign-up-code-cipher.js";
import { HmacCapabilityTokenAdapter } from "../../src/adapters/outbound/hmac-capability-token-adapter.js";
import { InMemoryCurriculumPackRepository } from "../../src/adapters/outbound/in-memory-curriculum-pack-repository.js";
import { InMemoryGameSessionRepository } from "../../src/adapters/outbound/in-memory-game-session-repository.js";
import { InMemoryInstructorAccountRepository } from "../../src/adapters/outbound/in-memory-instructor-account-repository.js";
import { InMemoryPendingSignUpRepository } from "../../src/adapters/outbound/in-memory-pending-sign-up-repository.js";
import { PinoLogger } from "../../src/adapters/outbound/pino-logger.js";
import { UnconfiguredSignUpCodeCipher } from "../../src/adapters/outbound/unconfigured-sign-up-code-cipher.js";
import { DIABE_TEACH_PACK } from "../../src/domain/curriculum-pack/diabe-teach-pack.js";
import { InstructorAccount } from "../../src/domain/instructor-account/instructor-account.js";
import { InMemoryLogSink } from "../support/in-memory-log-sink.js";

const API_KEY = "test-api-key";
// Both token kinds share one secret here on purpose: only the `kind` claim
// keeps them apart, so these tests prove the claim alone is enough.
const SHARED_SECRET = "test-shared-token-secret";
const PASSWORD = "correct horse battery";
/** Every sign-up in these tests emails this code (a fixed code source). */
const CODE = FixedSignUpCodeSource.DEFAULT_CODE;

type Handler = (event: APIGatewayProxyEvent, context: never) => Promise<unknown>;

/** Hands out the given codes in turn, so a test can tell a new code from the first one. */
function codesInTurn(...codes: string[]): SignUpCodeSourcePort {
  return new FixedSignUpCodeSource(...codes);
}

/**
 * Plays another request that changes the Pending Sign-up right after this
 * one loads it (one wrong code typed in a second tab), so this request's
 * save meets the version guard.
 */
class RacedPendingSignUpRepository extends InMemoryPendingSignUpRepository {
  public raceNextLoad = false;

  public override async findByEmail(email: string): Promise<PendingSignUp | null> {
    const loaded = await super.findByEmail(email);
    if (this.raceNextLoad && loaded) {
      this.raceNextLoad = false;
      const other = (await super.findByEmail(email))!;
      other.verify(false, new Date("2026-11-19T08:00:00.000Z"));
      await this.update(other);
    }
    return loaded;
  }
}

/** Returns fixed content and remembers what it was asked to render. */
class FixedSignUpCodeEmailTemplate implements SignUpCodeEmailTemplatePort {
  public static readonly CONTENT: SignUpCodeEmailContent = {
    subject: "Fixed subject",
    text: "Fixed text",
    html: "<p>Fixed html</p>",
  };

  public readonly rendered: SignUpCodeEmailInput[] = [];

  public render(input: SignUpCodeEmailInput): SignUpCodeEmailContent {
    this.rendered.push(input);
    return FixedSignUpCodeEmailTemplate.CONTENT;
  }
}

interface WorldOptions {
  readonly signUpCodeSource?: SignUpCodeSourcePort;
  readonly pendingSignUpRepo?: InMemoryPendingSignUpRepository;
  readonly emailSender?: EmailSenderPort;
  readonly signUpCodeEmailTemplate?: SignUpCodeEmailTemplatePort;
  readonly signUpEmailVerification?: "on" | "off";
  readonly signUpCodeCipher?: SignUpCodeCipherPort;
}

function makeWorld(options: WorldOptions = {}) {
  const clock = new FakeClock(new Date("2026-11-19T08:00:00.000Z"));
  const accountRepo = new InMemoryInstructorAccountRepository();
  const accountTokens = new HmacAccountTokenAdapter(SHARED_SECRET, clock);
  const capabilityTokens = new HmacCapabilityTokenAdapter(SHARED_SECRET);
  const pendingSignUpRepo = options.pendingSignUpRepo ?? new InMemoryPendingSignUpRepository();
  const fakeEmailSender = new FakeEmailSender();
  let nextId = 0;
  const deps = {
    accountRepo,
    pendingSignUpRepo,
    emailSender: options.emailSender ?? fakeEmailSender,
    ...(options.signUpCodeEmailTemplate
      ? { signUpCodeEmailTemplate: options.signUpCodeEmailTemplate }
      : {}),
    // The emailed-code flow unless a test asks for off (the deployed default).
    signUpEmailVerification: options.signUpEmailVerification ?? "on",
    signUpCodeSource: options.signUpCodeSource ?? new FixedSignUpCodeSource(),
    signUpCodeCipher: options.signUpCodeCipher ?? new HmacAesSignUpCodeCipher("test-sign-up-code-secret"),
    passwordHasher: new Argon2PasswordHasher(),
    accountTokenSigner: accountTokens,
    accountTokenVerifier: accountTokens,
    idGenerator: {
      generate: () => `account-${++nextId}`,
    },
    clock,
    packRepo: new InMemoryCurriculumPackRepository([DIABE_TEACH_PACK]),
    tokenVerifier: capabilityTokens,
    apiKey: API_KEY,
    requireApiKey: true,
  };
  return {
    clock,
    accountRepo,
    pendingSignUpRepo,
    emailSender: fakeEmailSender,
    capabilityTokens,
    signUp: createSignUpHandler(deps) as unknown as Handler,
    verify: createVerifySignUpHandler(deps) as unknown as Handler,
    resend: createResendSignUpCodeHandler(deps) as unknown as Handler,
    signIn: createSignInHandler(deps) as unknown as Handler,
    me: createGetCurrentAccountHandler(deps) as unknown as Handler,
    getPack: createGetPackByIdHandler(deps) as unknown as Handler,
    getSession: createGetSessionHandler({
      ...deps,
      sessionRepo: new InMemoryGameSessionRepository(),
    }) as unknown as Handler,
  };
}

function makeEvent(
  method: string,
  path: string,
  options: { body?: unknown; rawBody?: string; token?: string; pathParameters?: Record<string, string>; logger?: PinoLogger } = {},
): APIGatewayProxyEvent {
  return {
    ...(options.logger
      ? { logger: options.logger }
      : {}),
    httpMethod: method,
    path,
    headers: {
      "content-type": "application/json",
      "x-api-key": API_KEY,
      ...(options.token
        ? { authorization: `Bearer ${options.token}` }
        : {}),
    },
    body: options.rawBody ?? (options.body === undefined
      ? null
      : JSON.stringify(options.body)),
    isBase64Encoded: false,
    pathParameters: options.pathParameters ?? null,
    queryStringParameters: null,
    multiValueHeaders: {},
    multiValueQueryStringParameters: null,
    stageVariables: null,
    requestContext: {} as never,
    resource: "",
  };
}

async function call(handler: Handler, event: APIGatewayProxyEvent) {
  const result = (await handler(event, {} as never)) as APIGatewayProxyResult;
  return {
    status: result.statusCode,
    body: JSON.parse(result.body) as Record<string, unknown>,
  };
}

function signUpEvent(body: unknown) {
  return makeEvent("POST", "/api/v1/accounts/sign-up", { body });
}

function verifyEvent(body: unknown) {
  return makeEvent("POST", "/api/v1/accounts/sign-up/verify", { body });
}

function resendEvent(body: unknown) {
  return makeEvent("POST", "/api/v1/accounts/sign-up/resend", { body });
}

type World = ReturnType<typeof makeWorld>;

/** Creates an Instructor Account the way a teacher does: sign up, then verify the emailed code. */
async function register(world: World, email = "rahman.s@aku.edu", password = PASSWORD) {
  const started = await call(world.signUp, signUpEvent({ email, password }));
  expect(started.status).toBe(202);
  const verified = await call(world.verify, verifyEvent({ email, code: CODE }));
  expect(verified.status).toBe(201);
  return verified;
}

function signInEvent(body: unknown) {
  return makeEvent("POST", "/api/v1/accounts/sign-in", { body });
}

describe("post /api/v1/accounts/sign-up", () => {
  it("emails an 8-character code and answers 202 code-sent, with no account and no Account Token yet", async () => {
    const world = makeWorld();

    const res = await call(world.signUp, signUpEvent({ email: "rahman.s@aku.edu", password: PASSWORD }));

    expect(res.status).toBe(202);
    expect(res.body).toEqual({ status: "code-sent", resendAfterSec: 60 });
    expect(world.accountRepo.storedRecords()).toHaveLength(0);
    expect(world.emailSender.sent).toHaveLength(1);
    const [email] = world.emailSender.sent;
    expect(email?.to).toBe("rahman.s@aku.edu");
    expect(email?.text).toContain(CODE);
    expect(email?.html).toContain(CODE);
    expect(email?.text).toContain("30 days");
    expect(email?.text).toContain("If you did not ask for this, ignore this email.");
  });

  it("stores the Pending Sign-up under the email trimmed and lower-cased, with the message id", async () => {
    const world = makeWorld();

    await call(world.signUp, signUpEvent({ email: "  Rahman.S@AKU.edu ", password: PASSWORD }));

    expect(world.emailSender.sent[0]?.to).toBe("rahman.s@aku.edu");
    const pending = await world.pendingSignUpRepo.findByEmail("rahman.s@aku.edu");
    expect(pending?.lastMessageId).toBe(world.emailSender.sent[0]?.messageId);
  });

  it.each([
    ["the same letters", "rahman.s@aku.edu"],
    ["different capitals and surrounding spaces", "  Rahman.S@AKU.edu "],
  ])("refuses an email already registered (%s) with 409 and sends no email", async (_label, secondEmail) => {
    const world = makeWorld();
    await register(world, "rahman.s@aku.edu");
    const emailsBefore = world.emailSender.sent.length;

    const res = await call(world.signUp, signUpEvent({ email: secondEmail, password: "another password" }));

    expect(res.status).toBe(409);
    expect(res.body.code).toBe("EMAIL_ALREADY_REGISTERED");
    expect(world.emailSender.sent).toHaveLength(emailsBefore);
    expect(world.accountRepo.storedRecords()).toHaveLength(1);
    expect(await world.pendingSignUpRepo.findByEmail("rahman.s@aku.edu")).toBeNull();
  });

  it.each([
    [
      "a missing email",
      { password: PASSWORD },
      "email",
    ],
    [
      "an email that is not a string",
      { email: 42, password: PASSWORD },
      "email",
    ],
    [
      "an email without an @",
      { email: "rahman.aku.edu", password: PASSWORD },
      "email",
    ],
    [
      "an email without a domain dot",
      { email: "rahman@aku", password: PASSWORD },
      "email",
    ],
    [
      "a blank email",
      { email: "   ", password: PASSWORD },
      "email",
    ],
    [
      "a missing password",
      { email: "rahman.s@aku.edu" },
      "password",
    ],
    [
      "a 9-character password",
      { email: "rahman.s@aku.edu", password: "123456789" },
      "password",
    ],
  ])("returns 400 and stores nothing for %s", async (_label, body, field) => {
    const world = makeWorld();

    const res = await call(world.signUp, signUpEvent(body));

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("INVALID_REQUEST_BODY");
    expect((res.body.details as Record<string, unknown>).field).toBe(field);
    expect(world.accountRepo.storedRecords()).toHaveLength(0);
    expect(await world.pendingSignUpRepo.findByEmail("rahman.s@aku.edu")).toBeNull();
    expect(world.emailSender.sent).toHaveLength(0);
  });

  it("accepts a password of exactly 10 characters", async () => {
    const world = makeWorld();

    const res = await call(world.signUp, signUpEvent({ email: "rahman.s@aku.edu", password: "1234567890" }));

    expect(res.status).toBe(202);
  });

  it("returns 400 and stores nothing for a body that is not JSON", async () => {
    const world = makeWorld();

    const res = await call(world.signUp, makeEvent("POST", "/api/v1/accounts/sign-up", { rawBody: "not json" }));

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("INVALID_REQUEST_BODY");
    expect(world.emailSender.sent).toHaveLength(0);
  });

  it("never stores the plain password or the plain code", async () => {
    const world = makeWorld();

    await call(world.signUp, signUpEvent({ email: "rahman.s@aku.edu", password: PASSWORD }));

    const stored = (await world.pendingSignUpRepo.findByEmail("rahman.s@aku.edu"))!.toProps();
    expect(JSON.stringify(stored)).not.toContain(PASSWORD);
    expect(JSON.stringify(stored)).not.toContain(CODE);
    expect(stored.passwordHash).toMatch(/^\$argon2id\$/);
  });

  it("logs the message id, and never the email, code or password", async () => {
    const world = makeWorld();
    const sink = new InMemoryLogSink();
    const logger = PinoLogger.create({ level: "debug", pretty: false, destination: sink });

    await call(world.signUp, makeEvent("POST", "/api/v1/accounts/sign-up", {
      body: { email: "rahman.s@aku.edu", password: PASSWORD },
      logger,
    }));

    const raw = sink.raw;
    expect(raw).toContain("sign-up code sent");
    expect(raw).toContain(world.emailSender.sent[0]!.messageId);
    for (const secret of ["rahman.s@aku.edu", CODE, PASSWORD]) {
      expect(raw).not.toContain(secret);
    }
  });
});

describe("the sign-up code email comes from the injected template", () => {
  const EMAIL = "rahman.s@aku.edu";

  it("sign-up sends exactly what the template returned, to the Pending Sign-up's email, with the code and 30 days", async () => {
    const template = new FixedSignUpCodeEmailTemplate();
    const world = makeWorld({ signUpCodeEmailTemplate: template });

    const res = await call(world.signUp, signUpEvent({ email: " Rahman.S@AKU.edu ", password: PASSWORD }));

    expect(res.status).toBe(202);
    expect(template.rendered).toEqual([
      { code: CODE, validForDays: 30 },
    ]);
    expect(world.emailSender.sent).toHaveLength(1);
    const { messageId: _messageId, ...sent } = world.emailSender.sent[0]!;
    expect(sent).toEqual({ to: EMAIL, ...FixedSignUpCodeEmailTemplate.CONTENT });
  });

  it("\"send the code again\" sends exactly what the template returned, to the Pending Sign-up's email", async () => {
    const template = new FixedSignUpCodeEmailTemplate();
    const world = makeWorld({ signUpCodeEmailTemplate: template });
    await call(world.signUp, signUpEvent({ email: EMAIL, password: PASSWORD }));
    world.clock.advanceSeconds(61);

    const res = await call(world.resend, resendEvent({ email: EMAIL }));

    expect(res.status).toBe(202);
    expect(template.rendered).toEqual([
      { code: CODE, validForDays: 30 },
      { code: CODE, validForDays: 30 },
    ]);
    expect(world.emailSender.sent).toHaveLength(2);
    const { messageId: _messageId, ...sent } = world.emailSender.sent[1]!;
    expect(sent).toEqual({ to: EMAIL, ...FixedSignUpCodeEmailTemplate.CONTENT });
  });
});

describe("post /api/v1/accounts/sign-up again while a Pending Sign-up exists", () => {
  const EMAIL = "rahman.s@aku.edu";
  const FIRST_CODE = "AAAABBBB";
  const SECOND_CODE = "CCCCDDDD";

  it("re-sends the same code, keeps the 30-day expiry, and the new password is the one that signs in", async () => {
    const world = makeWorld({
      signUpCodeSource: codesInTurn(FIRST_CODE, SECOND_CODE),
    });
    await call(world.signUp, signUpEvent({ email: EMAIL, password: "the first password" }));
    const firstExpiry = (await world.pendingSignUpRepo.findByEmail(EMAIL))!.toProps().expiresAt;
    world.clock.advanceSeconds(3 * 24 * 60 * 60);

    const again = await call(world.signUp, signUpEvent({ email: ` ${EMAIL.toUpperCase()} `, password: "the second password" }));

    expect(again.status).toBe(202);
    expect(again.body).toEqual({ status: "code-sent", resendAfterSec: 60 });
    expect(world.emailSender.sent).toHaveLength(2);
    expect(world.emailSender.sent[1]?.to).toBe(EMAIL);
    expect(world.emailSender.sent[1]?.text).toContain(FIRST_CODE);
    expect(world.emailSender.sent[1]?.text).not.toContain(SECOND_CODE);
    const pending = (await world.pendingSignUpRepo.findByEmail(EMAIL))!;
    expect(pending.toProps().expiresAt).toEqual(firstExpiry);
    expect(pending.lastMessageId).toBe(world.emailSender.sent[1]?.messageId);

    expect((await call(world.verify, verifyEvent({ email: EMAIL, code: SECOND_CODE }))).status).toBe(400);
    expect((await call(world.verify, verifyEvent({ email: EMAIL, code: FIRST_CODE }))).status).toBe(201);
    expect((await call(world.signIn, signInEvent({ email: EMAIL, password: "the second password" }))).status).toBe(200);
    expect((await call(world.signIn, signInEvent({ email: EMAIL, password: "the first password" }))).status).toBe(401);
  });

  it("keeps the wrong tries, so signing up again never buys more guesses", async () => {
    const world = makeWorld();
    await call(world.signUp, signUpEvent({ email: EMAIL, password: PASSWORD }));
    await call(world.verify, verifyEvent({ email: EMAIL, code: "AAAAAAAA" }));
    await call(world.verify, verifyEvent({ email: EMAIL, code: "BBBBBBBB" }));

    await call(world.signUp, signUpEvent({ email: EMAIL, password: PASSWORD }));
    const res = await call(world.verify, verifyEvent({ email: EMAIL, code: "CCCCCCCC" }));

    expect(res.body.details).toEqual({ triesLeft: 2 });
  });

  it("starts afresh, with a new code and a new 30-day expiry, once the old one has expired", async () => {
    const world = makeWorld({
      signUpCodeSource: codesInTurn(FIRST_CODE, SECOND_CODE),
    });
    await call(world.signUp, signUpEvent({ email: EMAIL, password: PASSWORD }));
    world.clock.advanceSeconds(30 * 24 * 60 * 60);

    const again = await call(world.signUp, signUpEvent({ email: EMAIL, password: PASSWORD }));

    expect(again.status).toBe(202);
    expect(world.emailSender.sent[1]?.text).toContain(SECOND_CODE);
    expect((await world.pendingSignUpRepo.findByEmail(EMAIL))!.toProps().expiresAt)
      .toEqual(new Date("2027-01-18T08:00:00.000Z"));
    expect((await call(world.verify, verifyEvent({ email: EMAIL, code: SECOND_CODE }))).status).toBe(201);
  });

  it("answers 202 without emailing when the last email went out less than a minute ago, with the wait", async () => {
    const world = makeWorld();
    await call(world.signUp, signUpEvent({ email: EMAIL, password: "the first password" }));
    world.clock.advanceSeconds(20);

    const again = await call(world.signUp, signUpEvent({ email: EMAIL, password: "the second password" }));

    expect(again.status).toBe(202);
    expect(again.body).toEqual({ status: "code-sent", resendAfterSec: 40 });
    expect(world.emailSender.sent).toHaveLength(1);
    expect((await call(world.verify, verifyEvent({ email: EMAIL, code: CODE }))).status).toBe(201);
    expect((await call(world.signIn, signInEvent({ email: EMAIL, password: "the second password" }))).status).toBe(200);
  });

  it("starts afresh with a new code after five wrong codes ended the old one", async () => {
    const world = makeWorld({
      signUpCodeSource: codesInTurn(FIRST_CODE, SECOND_CODE),
    });
    await call(world.signUp, signUpEvent({ email: EMAIL, password: PASSWORD }));
    for (let i = 0; i < 5; i++) {
      await call(world.verify, verifyEvent({ email: EMAIL, code: "ZZZZZZZZ" }));
    }

    await call(world.signUp, signUpEvent({ email: EMAIL, password: PASSWORD }));

    expect(world.emailSender.sent[1]?.text).toContain(SECOND_CODE);
    expect((await call(world.verify, verifyEvent({ email: EMAIL, code: SECOND_CODE }))).status).toBe(201);
  });
});

describe("post /api/v1/accounts/sign-up/verify", () => {
  async function startedWorld(email = "rahman.s@aku.edu") {
    const world = makeWorld();
    await call(world.signUp, signUpEvent({ email, password: PASSWORD }));
    return world;
  }

  it("creates the Instructor Account with the right code and answers 201 with an Account Token", async () => {
    const world = await startedWorld();

    const res = await call(world.verify, verifyEvent({ email: "rahman.s@aku.edu", code: CODE }));

    expect(res.status).toBe(201);
    expect(res.body.accountId).toBe("account-1");
    expect(res.body.email).toBe("rahman.s@aku.edu");
    expect(typeof res.body.accountToken).toBe("string");
    expect(res.body.expiresAt).toBe("2026-11-19T20:00:00.000Z");
    expect((await world.accountRepo.findByEmail("rahman.s@aku.edu"))?.accountId).toBe("account-1");
    expect(await world.pendingSignUpRepo.findByEmail("rahman.s@aku.edu")).toBeNull();
  });

  it("the new account signs in with the password chosen at sign-up", async () => {
    const world = await startedWorld();
    await call(world.verify, verifyEvent({ email: "rahman.s@aku.edu", code: CODE }));

    const res = await call(world.signIn, signInEvent({ email: "rahman.s@aku.edu", password: PASSWORD }));

    expect(res.status).toBe(200);
    expect(res.body.accountId).toBe("account-1");
  });

  it("ignores spaces, dashes and small letters in the code and capitals in the email", async () => {
    const world = await startedWorld();

    const res = await call(world.verify, verifyEvent({ email: " RAHMAN.S@aku.edu ", code: "k7pm-4rx9" }));

    expect(res.status).toBe(201);
  });

  it("answers 400 SIGN_UP_CODE_WRONG with the tries left for a wrong code, and creates no account", async () => {
    const world = await startedWorld();

    const first = await call(world.verify, verifyEvent({ email: "rahman.s@aku.edu", code: "AAAAAAAA" }));
    const second = await call(world.verify, verifyEvent({ email: "rahman.s@aku.edu", code: "BBBBBBBB" }));

    expect(first.status).toBe(400);
    expect(first.body.code).toBe("SIGN_UP_CODE_WRONG");
    expect(first.body.details).toEqual({ triesLeft: 4 });
    expect(second.body.details).toEqual({ triesLeft: 3 });
    expect(world.accountRepo.storedRecords()).toHaveLength(0);

    const right = await call(world.verify, verifyEvent({ email: "rahman.s@aku.edu", code: CODE }));
    expect(right.status).toBe(201);
  });

  it.each([
    ["an email that never signed up", "nobody@aku.edu"],
    ["an email whose code was already used", "rahman.s@aku.edu"],
  ])("answers 404 SIGN_UP_NOT_FOUND for %s", async (_label, email) => {
    const world = await startedWorld();
    await call(world.verify, verifyEvent({ email: "rahman.s@aku.edu", code: CODE }));

    const res = await call(world.verify, verifyEvent({ email, code: CODE }));

    expect(res.status).toBe(404);
    expect(res.body.code).toBe("SIGN_UP_NOT_FOUND");
    expect(world.accountRepo.storedRecords()).toHaveLength(1);
  });

  it.each([
    [
      "a missing code",
      { email: "rahman.s@aku.edu" },
      "code",
    ],
    [
      "a 7-character code",
      { email: "rahman.s@aku.edu", code: "K7PM4RX" },
      "code",
    ],
    [
      "a code with an O, which codes never use",
      { email: "rahman.s@aku.edu", code: "K7PO4RX9" },
      "code",
    ],
    [
      "a missing email",
      { code: CODE },
      "email",
    ],
    [
      "an email without an @",
      { email: "rahman.aku.edu", code: CODE },
      "email",
    ],
  ])("answers 400 INVALID_REQUEST_BODY for %s", async (_label, body, field) => {
    const world = await startedWorld();

    const res = await call(world.verify, verifyEvent(body));

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("INVALID_REQUEST_BODY");
    expect((res.body.details as Record<string, unknown>).field).toBe(field);
    expect((await world.pendingSignUpRepo.findByEmail("rahman.s@aku.edu"))?.wrongTries).toBe(0);
  });

  it("the fifth wrong code answers 404 SIGN_UP_NOT_FOUND and ends the Pending Sign-up, so the right code is 404 too", async () => {
    const world = await startedWorld();
    const triesLeft: unknown[] = [];
    for (let i = 0; i < 4; i++) {
      const res = await call(world.verify, verifyEvent({ email: "rahman.s@aku.edu", code: "AAAAAAAA" }));
      triesLeft.push(res.body.details);
    }

    const fifth = await call(world.verify, verifyEvent({ email: "rahman.s@aku.edu", code: "AAAAAAAA" }));
    const right = await call(world.verify, verifyEvent({ email: "rahman.s@aku.edu", code: CODE }));

    expect(triesLeft).toEqual([
      { triesLeft: 4 },
      { triesLeft: 3 },
      { triesLeft: 2 },
      { triesLeft: 1 },
    ]);
    expect(fifth.status).toBe(404);
    expect(fifth.body.code).toBe("SIGN_UP_NOT_FOUND");
    expect(right.status).toBe(404);
    expect(right.body.code).toBe("SIGN_UP_NOT_FOUND");
    expect(await world.pendingSignUpRepo.findByEmail("rahman.s@aku.edu")).toBeNull();
    expect(world.accountRepo.storedRecords()).toHaveLength(0);
  });

  it("the right code still works one second before 30 days", async () => {
    const world = await startedWorld();
    world.clock.advanceSeconds(30 * 24 * 60 * 60 - 1);

    const res = await call(world.verify, verifyEvent({ email: "rahman.s@aku.edu", code: CODE }));

    expect(res.status).toBe(201);
  });

  it("answers 404 SIGN_UP_NOT_FOUND once 30 days have passed, even for the right code, and deletes the Pending Sign-up", async () => {
    const world = await startedWorld();
    world.clock.advanceSeconds(30 * 24 * 60 * 60);

    const res = await call(world.verify, verifyEvent({ email: "rahman.s@aku.edu", code: CODE }));

    expect(res.status).toBe(404);
    expect(res.body.code).toBe("SIGN_UP_NOT_FOUND");
    expect(await world.pendingSignUpRepo.findByEmail("rahman.s@aku.edu")).toBeNull();
    expect(world.accountRepo.storedRecords()).toHaveLength(0);
  });

  it.each([
    ["a wrong code", "AAAAAAAA"],
    ["the right code", CODE],
  ])("refuses %s with 409 CONCURRENT_UPDATE_CONFLICT when another verify changed the Pending Sign-up first", async (_label, code) => {
    const pendingSignUpRepo = new RacedPendingSignUpRepository();
    const world = makeWorld({ pendingSignUpRepo });
    await call(world.signUp, signUpEvent({ email: "rahman.s@aku.edu", password: PASSWORD }));
    pendingSignUpRepo.raceNextLoad = true;

    const res = await call(world.verify, verifyEvent({ email: "rahman.s@aku.edu", code }));

    expect(res.status).toBe(409);
    expect(res.body.code).toBe("CONCURRENT_UPDATE_CONFLICT");
    expect(world.accountRepo.storedRecords()).toHaveLength(0);
    // Only the other request's wrong try counts; this one decided nothing.
    expect((await world.pendingSignUpRepo.findByEmail("rahman.s@aku.edu"))?.wrongTries).toBe(1);
  });

  it("answers 409 when the email got an account in the meantime, and deletes the Pending Sign-up", async () => {
    const world = await startedWorld();
    await world.accountRepo.create(InstructorAccount.register({
      accountId: "raced-account",
      email: "rahman.s@aku.edu",
      passwordHash: "$argon2id$other",
      createdAt: world.clock.now(),
    }));

    const res = await call(world.verify, verifyEvent({ email: "rahman.s@aku.edu", code: CODE }));

    expect(res.status).toBe(409);
    expect(res.body.code).toBe("EMAIL_ALREADY_REGISTERED");
    expect(await world.pendingSignUpRepo.findByEmail("rahman.s@aku.edu")).toBeNull();
    expect((await world.accountRepo.findByEmail("rahman.s@aku.edu"))?.accountId).toBe("raced-account");
  });

  it("logs the new accountId, and never the email, code or password", async () => {
    const world = await startedWorld();
    const sink = new InMemoryLogSink();
    const logger = PinoLogger.create({ level: "debug", pretty: false, destination: sink });

    await call(world.verify, makeEvent("POST", "/api/v1/accounts/sign-up/verify", {
      body: { email: "rahman.s@aku.edu", code: CODE },
      logger,
    }));

    const raw = sink.raw;
    expect(raw).toContain("sign-up verified");
    expect(raw).toContain("account-1");
    const created = sink.lines().find(line => line.msg === "instructor account created");
    expect(created).toMatchObject({ verification: "email-code", accountId: "account-1" });
    for (const secret of ["rahman.s@aku.edu", CODE, PASSWORD]) {
      expect(raw).not.toContain(secret);
    }
  });
});

describe("post /api/v1/accounts/sign-up with SIGN_UP_EMAIL_VERIFICATION=off", () => {
  const EMAIL = "rahman.s@aku.edu";

  it("creates the Instructor Account at once and answers 201 with a working Account Token, with no email and no Pending Sign-up", async () => {
    const world = makeWorld({ signUpEmailVerification: "off" });

    const res = await call(world.signUp, signUpEvent({ email: "  Rahman.S@AKU.edu ", password: PASSWORD }));

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      accountId: "account-1",
      email: EMAIL,
      accountToken: expect.any(String),
      expiresAt: "2026-11-19T20:00:00.000Z",
    });
    expect(world.emailSender.sent).toHaveLength(0);
    expect(await world.pendingSignUpRepo.findByEmail(EMAIL)).toBeNull();
    const stored = (await world.accountRepo.findByEmail(EMAIL))!;
    expect(stored.passwordHash).toMatch(/^\$argon2id\$/);

    const me = await call(world.me, makeEvent("GET", "/api/v1/accounts/me", { token: res.body.accountToken as string }));
    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({ accountId: "account-1", email: EMAIL });

    const signIn = await call(world.signIn, signInEvent({ email: EMAIL, password: PASSWORD }));
    expect(signIn.status).toBe(200);
  });

  it("needs no sign-up code secret and no email provider", async () => {
    const world = makeWorld({
      signUpEmailVerification: "off",
      emailSender: new UnconfiguredEmailSender(),
      signUpCodeCipher: new UnconfiguredSignUpCodeCipher(),
    });

    const res = await call(world.signUp, signUpEvent({ email: EMAIL, password: PASSWORD }));

    expect(res.status).toBe(201);
  });

  it.each([
    ["the same letters", EMAIL],
    ["different capitals and surrounding spaces", "  Rahman.S@AKU.edu "],
  ])("refuses an email already registered (%s) with 409", async (_label, secondEmail) => {
    const world = makeWorld({ signUpEmailVerification: "off" });
    expect((await call(world.signUp, signUpEvent({ email: EMAIL, password: PASSWORD }))).status).toBe(201);

    const res = await call(world.signUp, signUpEvent({ email: secondEmail, password: "another password" }));

    expect(res.status).toBe(409);
    expect(res.body.code).toBe("EMAIL_ALREADY_REGISTERED");
    expect(world.accountRepo.storedRecords()).toHaveLength(1);
  });

  it("answers 400 for a 9-character password and creates nothing", async () => {
    const world = makeWorld({ signUpEmailVerification: "off" });

    const res = await call(world.signUp, signUpEvent({ email: EMAIL, password: "123456789" }));

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("INVALID_REQUEST_BODY");
    expect((res.body.details as Record<string, unknown>).field).toBe("password");
    expect(world.accountRepo.storedRecords()).toHaveLength(0);
  });

  it("verify and resend answer 404 SIGN_UP_NOT_FOUND, before and after sign-up", async () => {
    const world = makeWorld({ signUpEmailVerification: "off" });

    for (const signedUp of [false, true]) {
      if (signedUp) {
        expect((await call(world.signUp, signUpEvent({ email: EMAIL, password: PASSWORD }))).status).toBe(201);
      }
      const verify = await call(world.verify, verifyEvent({ email: EMAIL, code: CODE }));
      expect(verify.status).toBe(404);
      expect(verify.body.code).toBe("SIGN_UP_NOT_FOUND");
      const resend = await call(world.resend, resendEvent({ email: EMAIL }));
      expect(resend.status).toBe(404);
      expect(resend.body.code).toBe("SIGN_UP_NOT_FOUND");
    }
    expect(world.emailSender.sent).toHaveLength(0);
  });

  it("logs \"instructor account created\" with verification off and the accountId, never the email or password", async () => {
    const world = makeWorld({ signUpEmailVerification: "off" });
    const sink = new InMemoryLogSink();
    const logger = PinoLogger.create({ level: "debug", pretty: false, destination: sink });

    await call(world.signUp, makeEvent("POST", "/api/v1/accounts/sign-up", {
      body: { email: EMAIL, password: PASSWORD },
      logger,
    }));

    expect(sink.lines().find(line => line.msg === "instructor account created"))
      .toMatchObject({ verification: "off", accountId: "account-1" });
    for (const secret of [EMAIL, PASSWORD]) {
      expect(sink.raw).not.toContain(secret);
    }
  });
});

describe("post /api/v1/accounts/sign-up with SIGN_UP_EMAIL_VERIFICATION=on", () => {
  it("is the emailed-code flow (202 code-sent)", async () => {
    const world = makeWorld({ signUpEmailVerification: "on" });

    const res = await call(world.signUp, signUpEvent({ email: "rahman.s@aku.edu", password: PASSWORD }));

    expect(res.status).toBe(202);
    expect(res.body).toEqual({ status: "code-sent", resendAfterSec: 60 });
    expect(world.emailSender.sent).toHaveLength(1);
  });
});

describe("post /api/v1/accounts/sign-up/resend", () => {
  const EMAIL = "rahman.s@aku.edu";
  const FIRST_CODE = "AAAABBBB";
  const SECOND_CODE = "CCCCDDDD";

  it("emails the same code again a minute later, answers 202, and keeps the 30-day expiry", async () => {
    const world = makeWorld({
      signUpCodeSource: codesInTurn(FIRST_CODE, SECOND_CODE),
    });
    await call(world.signUp, signUpEvent({ email: EMAIL, password: PASSWORD }));
    const firstExpiry = (await world.pendingSignUpRepo.findByEmail(EMAIL))!.toProps().expiresAt;
    world.clock.advanceSeconds(60);

    const res = await call(world.resend, resendEvent({ email: ` ${EMAIL.toUpperCase()} ` }));

    expect(res.status).toBe(202);
    expect(res.body).toEqual({ status: "code-sent", resendAfterSec: 60 });
    expect(world.emailSender.sent).toHaveLength(2);
    const [first, second] = world.emailSender.sent;
    expect(second?.to).toBe(EMAIL);
    expect(second?.text).toContain(FIRST_CODE);
    expect(second?.text).not.toContain(SECOND_CODE);
    expect(second?.text).toBe(first?.text);
    const pending = (await world.pendingSignUpRepo.findByEmail(EMAIL))!;
    expect(pending.toProps().expiresAt).toEqual(firstExpiry);
    expect(pending.lastMessageId).toBe(second?.messageId);
    expect((await call(world.verify, verifyEvent({ email: EMAIL, code: FIRST_CODE }))).status).toBe(201);
  });

  it("answers 429 RESEND_TOO_SOON with the seconds to wait right after an email, and sends nothing", async () => {
    const world = makeWorld();
    await call(world.signUp, signUpEvent({ email: EMAIL, password: PASSWORD }));
    world.clock.advanceSeconds(15);

    const res = await call(world.resend, resendEvent({ email: EMAIL }));

    expect(res.status).toBe(429);
    expect(res.body.code).toBe("RESEND_TOO_SOON");
    expect(res.body.details).toEqual({ retryAfterSec: 45 });
    expect(world.emailSender.sent).toHaveLength(1);
  });

  it("refuses a sixth email within an hour with 429, and sends again once the first is an hour old", async () => {
    const world = makeWorld();
    await call(world.signUp, signUpEvent({ email: EMAIL, password: PASSWORD }));
    for (let i = 0; i < 4; i++) {
      world.clock.advanceSeconds(60);
      expect((await call(world.resend, resendEvent({ email: EMAIL }))).status).toBe(202);
    }
    world.clock.advanceSeconds(60);

    const sixth = await call(world.resend, resendEvent({ email: EMAIL }));

    expect(sixth.status).toBe(429);
    expect(sixth.body.details).toEqual({ retryAfterSec: 3300 });
    expect(world.emailSender.sent).toHaveLength(5);
    world.clock.advanceSeconds(3300);
    expect((await call(world.resend, resendEvent({ email: EMAIL }))).status).toBe(202);
  });

  it("answers 404 SIGN_UP_NOT_FOUND for an email with no Pending Sign-up, and sends nothing", async () => {
    const world = makeWorld();

    const res = await call(world.resend, resendEvent({ email: EMAIL }));

    expect(res.status).toBe(404);
    expect(res.body.code).toBe("SIGN_UP_NOT_FOUND");
    expect(world.emailSender.sent).toHaveLength(0);
  });

  it("answers 404 once 30 days have passed, and sends nothing", async () => {
    const world = makeWorld();
    await call(world.signUp, signUpEvent({ email: EMAIL, password: PASSWORD }));
    world.clock.advanceSeconds(30 * 24 * 60 * 60);

    const res = await call(world.resend, resendEvent({ email: EMAIL }));

    expect(res.status).toBe(404);
    expect(res.body.code).toBe("SIGN_UP_NOT_FOUND");
    expect(world.emailSender.sent).toHaveLength(1);
  });

  it("answers 404 after five wrong codes ended the Pending Sign-up", async () => {
    const world = makeWorld();
    await call(world.signUp, signUpEvent({ email: EMAIL, password: PASSWORD }));
    for (let i = 0; i < 5; i++) {
      await call(world.verify, verifyEvent({ email: EMAIL, code: "ZZZZZZZZ" }));
    }
    world.clock.advanceSeconds(60);

    const res = await call(world.resend, resendEvent({ email: EMAIL }));

    expect(res.status).toBe(404);
    expect(world.emailSender.sent).toHaveLength(1);
  });

  it("answers 400 for an email that is not shaped like one", async () => {
    const world = makeWorld();

    const res = await call(world.resend, resendEvent({ email: "not-an-email" }));

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("INVALID_REQUEST_BODY");
  });

  it("logs the message id, and never the email or the code", async () => {
    const world = makeWorld();
    const sink = new InMemoryLogSink();
    const logger = PinoLogger.create({ level: "debug", pretty: false, destination: sink });
    await call(world.signUp, signUpEvent({ email: EMAIL, password: PASSWORD }));
    world.clock.advanceSeconds(60);

    await call(world.resend, makeEvent("POST", "/api/v1/accounts/sign-up/resend", {
      body: { email: EMAIL },
      logger,
    }));

    expect(sink.raw).toContain("sign-up code sent");
    expect(sink.raw).toContain(world.emailSender.sent[1]!.messageId);
    expect(sink.raw).not.toContain(EMAIL);
    expect(sink.raw).not.toContain(CODE);
  });
});

describe("when the email service refuses or does not answer", () => {
  const EMAIL = "rahman.s@aku.edu";

  it("sign-up answers 503 EMAIL_NOT_SENT, keeps the Pending Sign-up and records no send", async () => {
    const world = makeWorld();
    world.emailSender.failing = true;

    const res = await call(world.signUp, signUpEvent({ email: EMAIL, password: PASSWORD }));

    expect(res.status).toBe(503);
    expect(res.body.code).toBe("EMAIL_NOT_SENT");
    expect(world.accountRepo.storedRecords()).toHaveLength(0);
    const pending = (await world.pendingSignUpRepo.findByEmail(EMAIL))!;
    expect(pending).not.toBeNull();
    expect(pending.lastMessageId).toBeNull();
    expect(pending.toProps().sentAt).toEqual([]);
    expect(pending.toProps().lastSentAt).toBeNull();
  });

  it("resend works at once when the service recovers: the failed send used none of the limit", async () => {
    const world = makeWorld();
    world.emailSender.failing = true;
    await call(world.signUp, signUpEvent({ email: EMAIL, password: PASSWORD }));
    world.emailSender.failing = false;

    const res = await call(world.resend, resendEvent({ email: EMAIL }));

    expect(res.status).toBe(202);
    expect(res.body).toEqual({ status: "code-sent", resendAfterSec: 60 });
    expect(world.emailSender.sent).toHaveLength(1);
    expect(world.emailSender.sent[0]?.text).toContain(CODE);
    const pending = (await world.pendingSignUpRepo.findByEmail(EMAIL))!;
    expect(pending.lastMessageId).toBe(world.emailSender.sent[0]?.messageId);
    expect(pending.toProps().lastSentAt).toEqual(world.clock.now());
    expect((await call(world.verify, verifyEvent({ email: EMAIL, code: CODE }))).status).toBe(201);
  });

  it("resend answers 503 too, records no send, and works once the service recovers", async () => {
    const world = makeWorld();
    await call(world.signUp, signUpEvent({ email: EMAIL, password: PASSWORD }));
    world.clock.advanceSeconds(60);
    world.emailSender.failing = true;

    const failed = await call(world.resend, resendEvent({ email: EMAIL }));

    expect(failed.status).toBe(503);
    expect(failed.body.code).toBe("EMAIL_NOT_SENT");
    const pending = (await world.pendingSignUpRepo.findByEmail(EMAIL))!;
    expect(pending.toProps().sentAt).toHaveLength(1);
    expect(pending.lastMessageId).toBe(world.emailSender.sent[0]?.messageId);
    world.emailSender.failing = false;
    const retried = await call(world.resend, resendEvent({ email: EMAIL }));
    expect(retried.status).toBe(202);
    expect(world.emailSender.sent).toHaveLength(2);
  });

  it("five failed resends in a row do not use up the five-an-hour limit", async () => {
    const world = makeWorld();
    world.emailSender.failing = true;
    await call(world.signUp, signUpEvent({ email: EMAIL, password: PASSWORD }));
    for (let i = 0; i < 5; i++) {
      expect((await call(world.resend, resendEvent({ email: EMAIL }))).status).toBe(503);
    }
    world.emailSender.failing = false;

    expect((await call(world.resend, resendEvent({ email: EMAIL }))).status).toBe(202);
  });

  it("a deployed site with no email configured answers 503 EMAIL_NOT_SENT and keeps the Pending Sign-up", async () => {
    const world = makeWorld({
      emailSender: new UnconfiguredEmailSender(),
    });

    const res = await call(world.signUp, signUpEvent({ email: EMAIL, password: PASSWORD }));

    expect(res.status).toBe(503);
    expect(res.body.code).toBe("EMAIL_NOT_SENT");
    expect(await world.pendingSignUpRepo.findByEmail(EMAIL)).not.toBeNull();
  });

  it("logs only \"sign-up code not sent\", never the email, code or password", async () => {
    const world = makeWorld();
    world.emailSender.failing = true;
    const sink = new InMemoryLogSink();
    const logger = PinoLogger.create({ level: "debug", pretty: false, destination: sink });

    await call(world.signUp, makeEvent("POST", "/api/v1/accounts/sign-up", {
      body: { email: EMAIL, password: PASSWORD },
      logger,
    }));
    await call(world.resend, makeEvent("POST", "/api/v1/accounts/sign-up/resend", {
      body: { email: EMAIL },
      logger,
    }));

    const messages = sink.lines().map(line => line.msg);
    expect(messages).toEqual(["sign-up code not sent", "sign-up code not sent"]);
    expect(sink.raw).not.toContain("sign-up code sent");
    for (const secret of [EMAIL, CODE, PASSWORD]) {
      expect(sink.raw).not.toContain(secret);
    }
  });
});

describe("post /api/v1/accounts/sign-in", () => {
  async function registeredWorld() {
    const world = makeWorld();
    const signedUp = await register(world);
    return { world, accountId: signedUp.body.accountId };
  }

  it("returns 200 with an Account Token for the right password", async () => {
    const { world, accountId } = await registeredWorld();

    const res = await call(world.signIn, signInEvent({ email: "rahman.s@aku.edu", password: PASSWORD }));

    expect(res.status).toBe(200);
    expect(res.body.accountId).toBe(accountId);
    expect(res.body.email).toBe("rahman.s@aku.edu");
    expect(typeof res.body.accountToken).toBe("string");
  });

  it("finds the account whatever the email's capitals or surrounding spaces", async () => {
    const { world } = await registeredWorld();

    const res = await call(world.signIn, signInEvent({ email: " RAHMAN.S@aku.edu  ", password: PASSWORD }));

    expect(res.status).toBe(200);
  });

  it("gives a wrong password and an unknown email the same 401 body", async () => {
    const { world } = await registeredWorld();

    const wrongPassword = await call(world.signIn, signInEvent({ email: "rahman.s@aku.edu", password: "not the password" }));
    const unknownEmail = await call(world.signIn, signInEvent({ email: "nobody@aku.edu", password: PASSWORD }));

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual({ code: "INVALID_CREDENTIALS", message: "Email or password is incorrect." });
    expect(unknownEmail.body).toEqual(wrongPassword.body);
  });

  it("gives a missing password the same 401 body", async () => {
    const { world } = await registeredWorld();

    const res = await call(world.signIn, signInEvent({ email: "rahman.s@aku.edu" }));

    expect(res.status).toBe(401);
    expect(res.body.code).toBe("INVALID_CREDENTIALS");
  });
});

describe("post /api/v1/accounts/sign-in locks after five wrong passwords", () => {
  const EMAIL = "rahman.s@aku.edu";
  const WRONG = "not the password";

  async function registeredWorld() {
    const world = makeWorld();
    await register(world, EMAIL);
    return world;
  }

  async function signIn(world: World, password: string, email = EMAIL) {
    return call(world.signIn, signInEvent({ email, password }));
  }

  async function wrongPasswords(world: World, times: number) {
    const responses = [];
    for (let attempt = 0; attempt < times; attempt++) {
      responses.push(await signIn(world, WRONG));
    }
    return responses;
  }

  it("signs in after four wrong passwords and resets the count", async () => {
    const world = await registeredWorld();

    const wrong = await wrongPasswords(world, 4);
    expect(wrong.map(res => res.status)).toEqual([401, 401, 401, 401]);
    expect((await world.accountRepo.findByEmail(EMAIL))?.failedSignInCount).toBe(4);

    const res = await signIn(world, PASSWORD);

    expect(res.status).toBe(200);
    const stored = await world.accountRepo.findByEmail(EMAIL);
    expect(stored?.failedSignInCount).toBe(0);
    expect(stored?.lockedUntil).toBeNull();
    // A fresh run of four wrong passwords after the reset still does not lock.
    expect((await wrongPasswords(world, 4)).map(r => r.status)).toEqual([401, 401, 401, 401]);
    expect((await signIn(world, PASSWORD)).status).toBe(200);
  });

  it("locks the account on the fifth wrong password, and then refuses the right password with 423", async () => {
    const world = await registeredWorld();

    const wrong = await wrongPasswords(world, 5);

    expect(wrong.slice(0, 4).map(res => res.status)).toEqual([401, 401, 401, 401]);
    expect(wrong[4]!.status).toBe(423);
    expect(wrong[4]!.body.code).toBe("ACCOUNT_TEMPORARILY_LOCKED");
    expect((await world.accountRepo.findByEmail(EMAIL))?.lockedUntil?.toISOString())
      .toBe("2026-11-19T08:15:00.000Z");

    const right = await signIn(world, PASSWORD);

    expect(right.status).toBe(423);
    expect(right.body).toEqual({
      code: "ACCOUNT_TEMPORARILY_LOCKED",
      message: "Too many wrong passwords. Sign-in is temporarily locked; try again later.",
      details: { lockedUntil: "2026-11-19T08:15:00.000Z" },
    });
    expect(right.body.accountToken).toBeUndefined();
  });

  it("keeps the lock for the whole 15 minutes, without extending it on further attempts", async () => {
    const world = await registeredWorld();
    await wrongPasswords(world, 5);

    world.clock.advanceSeconds(14 * 60 + 59);
    expect((await signIn(world, WRONG)).status).toBe(423);
    expect((await signIn(world, PASSWORD)).status).toBe(423);
    expect((await world.accountRepo.findByEmail(EMAIL))?.lockedUntil?.toISOString())
      .toBe("2026-11-19T08:15:00.000Z");
  });

  it("signs in with the right password once the clock passes 15 minutes", async () => {
    const world = await registeredWorld();
    await wrongPasswords(world, 5);

    world.clock.advanceSeconds(15 * 60);
    const res = await signIn(world, PASSWORD);

    expect(res.status).toBe(200);
    expect(typeof res.body.accountToken).toBe("string");
    const stored = await world.accountRepo.findByEmail(EMAIL);
    expect(stored?.failedSignInCount).toBe(0);
    expect(stored?.lockedUntil).toBeNull();
  });

  it("needs five fresh wrong passwords to lock again after a lock ends", async () => {
    const world = await registeredWorld();
    await wrongPasswords(world, 5);
    world.clock.advanceSeconds(15 * 60);

    const wrong = await wrongPasswords(world, 5);

    expect(wrong.map(res => res.status)).toEqual([401, 401, 401, 401, 423]);
  });

  it("gives wrong passwords for an unknown email the generic 401 and creates nothing", async () => {
    const world = await registeredWorld();
    const before = world.accountRepo.storedRecords();

    const responses = [];
    for (let attempt = 0; attempt < 6; attempt++) {
      responses.push(await signIn(world, WRONG, "nobody@aku.edu"));
    }

    for (const res of responses) {
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ code: "INVALID_CREDENTIALS", message: "Email or password is incorrect." });
    }
    expect(world.accountRepo.storedRecords()).toEqual(before);
    expect(await world.accountRepo.findByEmail("nobody@aku.edu")).toBeNull();
  });
});

describe("accountAuth security scheme (GET /api/v1/accounts/me)", () => {
  it("accepts the Account Token returned by sign-up and by sign-in", async () => {
    const world = makeWorld();
    const signedUp = await register(world);
    const signedIn = await call(world.signIn, signInEvent({ email: "rahman.s@aku.edu", password: PASSWORD }));

    for (const token of [signedUp.body.accountToken, signedIn.body.accountToken]) {
      const res = await call(world.me, makeEvent("GET", "/api/v1/accounts/me", {
        token: String(token),
      }));
      expect(res.status).toBe(200);
      expect(res.body.accountId).toBe(signedUp.body.accountId);
      expect(res.body.email).toBe("rahman.s@aku.edu");
    }
  });

  it("returns 401 with no token", async () => {
    const world = makeWorld();

    const res = await call(world.me, makeEvent("GET", "/api/v1/accounts/me"));

    expect(res.status).toBe(401);
    expect(res.body.code).toBe("UNAUTHORIZED_TOKEN");
  });

  it("rejects a Capability Token with 401 (fails closed)", async () => {
    const world = makeWorld();
    const capabilityToken = await world.capabilityTokens.signToken({ role: "instructor", sessionId: "session-1" });

    const res = await call(world.me, makeEvent("GET", "/api/v1/accounts/me", { token: capabilityToken }));

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ code: "UNAUTHORIZED_TOKEN", message: "Malformed, invalid, or expired account token." });
  });

  it("rejects a tampered or garbage token with 401", async () => {
    const world = makeWorld();
    const signedUp = await register(world);
    const [header, payload, signature] = String(signedUp.body.accountToken).split(".");
    const otherFirst = signature!.startsWith("A")
      ? "B"
      : "A";
    const tampered = `${header}.${payload}.${otherFirst}${signature!.slice(1)}`;

    for (const token of [tampered, "not-a-jwt"]) {
      const res = await call(world.me, makeEvent("GET", "/api/v1/accounts/me", { token }));
      expect(res.status).toBe(401);
    }
  });

  it("rejects an Account Token once its 12 hours have passed", async () => {
    const world = makeWorld();
    const signedUp = await register(world);
    const token = String(signedUp.body.accountToken);

    world.clock.advanceSeconds(12 * 60 * 60 - 60);
    expect((await call(world.me, makeEvent("GET", "/api/v1/accounts/me", { token }))).status).toBe(200);

    world.clock.advanceSeconds(120);
    expect((await call(world.me, makeEvent("GET", "/api/v1/accounts/me", { token }))).status).toBe(401);
  });
});

describe("bearerAuth security scheme refuses Account Tokens", () => {
  // The pack reads take either kind (react-bug-batch 02), so a session read stands for the
  // Capability-Token-only routes. Both kinds share one secret here: only the `kind` claim tells them apart.
  it("returns 401 when an Account Token is sent where a Capability Token is required", async () => {
    const world = makeWorld();
    const signedUp = await register(world);

    const res = await call(world.getSession, makeEvent("GET", "/api/v1/sessions/session-1", {
      token: String(signedUp.body.accountToken),
      pathParameters: { sessionId: "session-1" },
    }));

    expect(res.status).toBe(401);
    expect(res.body.code).toBe("UNAUTHORIZED_TOKEN");
  });

  it("still accepts a Capability Token there (an unknown session is then 404, not 401)", async () => {
    const world = makeWorld();
    const capabilityToken = await world.capabilityTokens.signToken({ role: "instructor", sessionId: "session-1" });

    const res = await call(world.getSession, makeEvent("GET", "/api/v1/sessions/session-1", {
      token: capabilityToken,
      pathParameters: { sessionId: "session-1" },
    }));

    expect(res.status).toBe(404);
  });

  it("on the pack read, which takes either kind, accepts the Account Token as an Account Token", async () => {
    const world = makeWorld();
    const signedUp = await register(world);

    const res = await call(world.getPack, makeEvent("GET", "/api/v1/packs/diabe-teach", {
      token: String(signedUp.body.accountToken),
      pathParameters: { packId: "diabe-teach" },
    }));

    expect(res.status).toBe(200);
  });
});
