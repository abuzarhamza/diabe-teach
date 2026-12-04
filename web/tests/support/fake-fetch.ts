import { vi } from "vitest";

// Rule: every request a screen sends must have a reply. A request with no configured reply still gets
// 404 NOT_FOUND (so the screen keeps going), but it is recorded and the shared afterEach in setup.ts
// fails the test, listing each unmatched "METHOD /path". When a 404 is the point of the test, say so:
// answer that route with "not-found", or pass `{ allowUnmatched: true }` to accept 404 for any route.

export interface FakeReply {
  status: number;
  body?: unknown;
}

// A reply may be given later (a function returning a promise, to hold the request pending or to answer
// from the request, e.g. its query), or "network-error" to make fetch itself reject, as it does when
// the API is not running, or "not-found" for the explicit default 404 NOT_FOUND.
export type FakeAnswer = FakeReply | "network-error" | "not-found" | ((request: RecordedRequest) => Promise<FakeReply>);

export interface FakeFetchOptions {
  // Accept a 404 NOT_FOUND for any request with no reply, instead of failing the test.
  allowUnmatched?: boolean;
}

let unmatchedRequests: string[] = [];

// Returns the "METHOD /path" of each request that had no reply since the last call, and forgets them.
export function takeUnmatchedRequests(): string[] {
  const taken = unmatchedRequests;
  unmatchedRequests = [];
  return taken;
}

function notFound(method: string, path: string): FakeReply {
  return {
    status: 404,
    body: { code: "NOT_FOUND", message: `No fake reply for ${method} ${path}.`, details: null },
  };
}

export interface RecordedRequest {
  method: string;
  path: string;
  // The query string as name → value (`{}` when there is none); replies are still looked up by path only.
  query: Record<string, string>;
  headers: Record<string, string>;
  body: unknown;
}

// Replaces the global fetch with one that answers per "METHOD /path" with contract-shaped JSON,
// and records every request so a test can check what was sent.
export function installFakeFetch(replies: Record<string, FakeAnswer>, options: FakeFetchOptions = {}): RecordedRequest[] {
  const requests: RecordedRequest[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: string, init: RequestInit = {}) => {
    const method = (init.method ?? "GET").toUpperCase();
    const url = new URL(input, "http://localhost:5173");
    const path = url.pathname;
    const headers = Object.fromEntries(new Headers(init.headers).entries());
    const request: RecordedRequest = {
      method,
      path,
      query: Object.fromEntries(url.searchParams.entries()),
      headers,
      body: typeof init.body === "string"
        ? JSON.parse(init.body)
        : undefined,
    };
    requests.push(request);
    const answer = replies[`${method} ${path}`];
    if (answer === "network-error")
      throw new TypeError("Failed to fetch");
    if (answer === undefined && !options.allowUnmatched)
      unmatchedRequests.push(`${method} ${path}`);
    const reply = typeof answer === "function"
      ? await answer(request)
      : answer === undefined || answer === "not-found"
        ? notFound(method, path)
        : answer;
    return new Response(reply.body === undefined
      ? null
      : JSON.stringify(reply.body), {
      status: reply.status,
      headers: { "content-type": "application/json" },
    });
  }));
  return requests;
}
