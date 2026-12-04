import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { usePinnedPack } from "../../../src/features/packs/pack-hooks.ts";
import { installFakeFetch } from "../../support/fake-fetch.ts";
import { packDetail, packDetailReply } from "../../support/pack-fixtures.ts";

function wrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("usePinnedPack (react-results 01)", () => {
  it("reads the pinned Pack Version from …/versions/{packVersion}, without a token", async () => {
    const requests = installFakeFetch({
      "GET /api/v1/packs/thyroid-basics/versions/1.0.0": packDetailReply(packDetail({ version: "1.0.0" })),
    });

    const { result } = renderHook(() => usePinnedPack("thyroid-basics", "1.0.0"), {
      wrapper: wrapper(),
    });

    await waitFor(() => expect(result.current.data?.version).toBe("1.0.0"));
    const reads = requests.filter(r => r.method === "GET" && r.path.startsWith("/api/v1/packs/"));
    expect(reads.map(r => r.path)).toEqual(["/api/v1/packs/thyroid-basics/versions/1.0.0"]);
    expect(reads[0]!.headers.authorization).toBeUndefined();
  });

  it("falls back to the latest-version read when the state has no packVersion", async () => {
    const requests = installFakeFetch({
      "GET /api/v1/packs/thyroid-basics": packDetailReply(packDetail()),
    });

    const { result } = renderHook(() => usePinnedPack("thyroid-basics", null), {
      wrapper: wrapper(),
    });

    await waitFor(() => expect(result.current.data?.version).toBe("1.1.0"));
    const reads = requests.filter(r => r.method === "GET" && r.path.startsWith("/api/v1/packs/"));
    expect(reads.map(r => r.path)).toEqual(["/api/v1/packs/thyroid-basics"]);
  });

  it("caches by id and version: a second reader of the same pinned version sends no new request", async () => {
    const requests = installFakeFetch({
      "GET /api/v1/packs/thyroid-basics/versions/1.0.0": packDetailReply(packDetail({ version: "1.0.0" })),
    });
    const shared = wrapper();

    const first = renderHook(() => usePinnedPack("thyroid-basics", "1.0.0"), { wrapper: shared });
    await waitFor(() => expect(first.result.current.data?.version).toBe("1.0.0"));
    const second = renderHook(() => usePinnedPack("thyroid-basics", "1.0.0"), { wrapper: shared });

    expect(second.result.current.data?.version).toBe("1.0.0");
    expect(requests.filter(r => r.method === "GET" && r.path.startsWith("/api/v1/packs/"))).toHaveLength(1);
  });
});
