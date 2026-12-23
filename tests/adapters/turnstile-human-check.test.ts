import type { SiteverifyFetch } from "../../src/adapters/outbound/human-check/turnstile-human-check.types.js";
import { describe, expect, it } from "vitest";
import { MAX_TURNSTILE_TOKEN_LENGTH, SITEVERIFY_URL, TurnstileHumanCheck } from "../../src/adapters/outbound/human-check/turnstile-human-check.js";

const SECRET = "test-turnstile-secret";

interface Sent {
  url: string;
  body: Record<string, unknown>;
  headers: Record<string, string>;
}

function stubFetch(answer: () => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>) {
  const sent: Sent[] = [];
  const fetch: SiteverifyFetch = async (url, init) => {
    sent.push({
      url,
      body: JSON.parse(init.body) as Record<string, unknown>,
      headers: init.headers,
    });
    return answer();
  };
  return { fetch, sent };
}

function jsonAnswer(body: unknown, status = 200) {
  return async () => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
}

describe("turnstileHumanCheck (teacher-bot-check 01)", () => {
  it("posts the secret, the token and the remote IP to Cloudflare Siteverify as JSON", async () => {
    const { fetch, sent } = stubFetch(jsonAnswer({ "success": true, "error-codes": [] }));
    const check = new TurnstileHumanCheck({ secretKey: SECRET, fetch });

    const verdict = await check.verify({ token: "token-1", remoteIp: "203.0.113.7" });

    expect(verdict).toEqual({ outcome: "passed" });
    expect(sent).toEqual([
      {
        url: SITEVERIFY_URL,
        headers: { "Content-Type": "application/json" },
        body: { secret: SECRET, response: "token-1", remoteip: "203.0.113.7" },
      },
    ]);
  });

  it("leaves out remoteip when the IP is unknown", async () => {
    const { fetch, sent } = stubFetch(jsonAnswer({ success: true }));

    await new TurnstileHumanCheck({ secretKey: SECRET, fetch }).verify({ token: "token-1" });

    expect(sent[0]!.body).toEqual({ secret: SECRET, response: "token-1" });
  });

  it("a refused token fails with Cloudflare's error codes", async () => {
    const { fetch } = stubFetch(jsonAnswer({
      "success": false,
      "error-codes": ["timeout-or-duplicate"],
    }));

    const verdict = await new TurnstileHumanCheck({ secretKey: SECRET, fetch }).verify({ token: "used" });

    expect(verdict).toEqual({
      outcome: "failed",
      reasons: ["timeout-or-duplicate"],
    });
  });

  it("cloudflare's internal-error is unavailable, not the caller's fault", async () => {
    const { fetch } = stubFetch(jsonAnswer({
      "success": false,
      "error-codes": ["internal-error"],
    }));

    const verdict = await new TurnstileHumanCheck({ secretKey: SECRET, fetch }).verify({ token: "t" });

    expect(verdict).toEqual({
      outcome: "unavailable",
      reasons: ["internal-error"],
    });
  });

  it("keeps only short plain error codes from the answer", async () => {
    const { fetch } = stubFetch(jsonAnswer({
      "success": false,
      "error-codes": ["invalid-input-response", "<script>", 42],
    }));

    const verdict = await new TurnstileHumanCheck({ secretKey: SECRET, fetch }).verify({ token: "t" });

    expect(verdict).toEqual({
      outcome: "failed",
      reasons: ["invalid-input-response"],
    });
  });

  it("a non-2xx answer or an unreadable body is unavailable", async () => {
    const down = stubFetch(jsonAnswer({}, 502));
    expect(await new TurnstileHumanCheck({ secretKey: SECRET, fetch: down.fetch }).verify({ token: "t" }))
      .toEqual({
        outcome: "unavailable",
        reasons: ["http-502"],
      });

    const odd = stubFetch(jsonAnswer("not an object"));
    expect(await new TurnstileHumanCheck({ secretKey: SECRET, fetch: odd.fetch }).verify({ token: "t" }))
      .toEqual({
        outcome: "unavailable",
        reasons: ["unreadable-answer"],
      });
  });

  it("a network error is unavailable", async () => {
    const { fetch } = stubFetch(async () => {
      throw new TypeError("fetch failed");
    });

    expect(await new TurnstileHumanCheck({ secretKey: SECRET, fetch }).verify({ token: "t" }))
      .toEqual({
        outcome: "unavailable",
        reasons: ["request-failed"],
      });
  });

  it("no answer within the timeout is unavailable", async () => {
    const fetch: SiteverifyFetch = (_url, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener("abort", () => reject(init.signal.reason));
    });

    expect(await new TurnstileHumanCheck({ secretKey: SECRET, fetch, timeoutMs: 5 }).verify({ token: "t" }))
      .toEqual({
        outcome: "unavailable",
        reasons: ["timeout"],
      });
  });

  it("an empty or over-long token fails without asking Cloudflare", async () => {
    const { fetch, sent } = stubFetch(jsonAnswer({ success: true }));
    const check = new TurnstileHumanCheck({ secretKey: SECRET, fetch });

    expect(await check.verify({ token: "" })).toEqual({
      outcome: "failed",
      reasons: ["missing-input-response"],
    });
    expect(await check.verify({
      token: "x".repeat(MAX_TURNSTILE_TOKEN_LENGTH + 1),
    }))
      .toEqual({
        outcome: "failed",
        reasons: ["token-too-long"],
      });
    expect(sent).toHaveLength(0);
  });
});
