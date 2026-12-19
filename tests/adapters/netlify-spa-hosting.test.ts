import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";

// react-web-ui ticket 14: Netlify serves the React app (web/dist) beside the
// API functions. The routing itself is checked under `npm run dev:local:web`.
describe("netlify.toml serves the React app (react-web-ui 14)", () => {
  const repoRoot = join(import.meta.dirname, "../..");
  const raw = readFileSync(join(repoRoot, "netlify.toml"), "utf8");
  const toml = parse(raw) as {
    build?: { command?: string; publish?: string };
    redirects?: Array<{ from?: string; to?: string; status?: number; force?: boolean }>;
  };
  const redirects = toml.redirects ?? [];

  it("builds the web package and publishes web/dist", () => {
    expect(toml.build?.publish).toBe("web/dist");
    expect(toml.build?.command).toContain("npm run typecheck");
    expect(toml.build?.command).toContain("npm ci --prefix web");
    expect(toml.build?.command).toContain("npm run build:web");
  });

  it("answers unknown /api/ paths with the JSON 404 before the SPA fallback", () => {
    const apiIndex = redirects.findIndex(r => r.from === "/api/*");
    const spaIndex = redirects.findIndex(r => r.from === "/*");
    expect(apiIndex).toBeGreaterThanOrEqual(0);
    expect(redirects[apiIndex]).toMatchObject({ to: "/_errors/api-not-found.json", status: 404 });
    expect(apiIndex).toBeLessThan(spaIndex);

    const body = JSON.parse(readFileSync(join(repoRoot, "web/public/_errors/api-not-found.json"), "utf8")) as Record<string, unknown>;
    expect(body).toEqual({
      code: "ROUTE_NOT_FOUND",
      message: expect.any(String),
    });
  });

  it("falls back to index.html for deep links, without forcing over real files", () => {
    const spa = redirects.find(r => r.from === "/*");
    expect(spa).toMatchObject({ to: "/index.html", status: 200 });
    expect(spa?.force).not.toBe(true);
    expect(redirects.at(-1)?.from).toBe("/*");
    expect(existsSync(join(repoRoot, "web/index.html"))).toBe(true);
  });

  it("never sets VITE_API_KEY (Vite would publish it in the bundle)", () => {
    expect(raw).not.toContain("VITE_API_KEY");
  });
});
