import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeFetch, takeUnmatchedRequests } from "./fake-fetch.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fake fetch: requests with no reply", () => {
  it("answers 404 NOT_FOUND and records \"METHOD /path\" so the shared afterEach fails the test", async () => {
    installFakeFetch({});

    const response = await fetch("/api/v1/packs?status=all", { method: "GET" });

    expect(response.status).toBe(404);
    expect(takeUnmatchedRequests()).toEqual(["GET /api/v1/packs"]);
  });

  it("does not record a route answered \"not-found\"", async () => {
    installFakeFetch({ "POST /api/v1/sessions": "not-found" });

    const response = await fetch("/api/v1/sessions", { method: "POST", body: "{}" });

    expect(response.status).toBe(404);
    expect((await response.json()).code).toBe("NOT_FOUND");
    expect(takeUnmatchedRequests()).toEqual([]);
  });

  it("does not record anything with { allowUnmatched: true }", async () => {
    installFakeFetch({}, { allowUnmatched: true });

    const response = await fetch("/api/v1/accounts/me");

    expect(response.status).toBe(404);
    expect(takeUnmatchedRequests()).toEqual([]);
  });
});
