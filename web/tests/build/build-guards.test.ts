import { describe, expect, it } from "vitest";
import { assertNoApiKeyInNetlifyBuild } from "../../build-guards";

describe("assertNoApiKeyInNetlifyBuild (react-web-ui 14)", () => {
  it("refuses a Netlify build that has VITE_API_KEY set", () => {
    expect(() => assertNoApiKeyInNetlifyBuild({ NETLIFY: "true", VITE_API_KEY: "secret" }))
      .toThrow(/VITE_API_KEY is set in a Netlify build/);
  });

  it("allows a Netlify build without VITE_API_KEY", () => {
    expect(() => assertNoApiKeyInNetlifyBuild({ NETLIFY: "true" })).not.toThrow();
    expect(() => assertNoApiKeyInNetlifyBuild({ NETLIFY: "true", VITE_API_KEY: "" })).not.toThrow();
  });

  it("allows a local build with VITE_API_KEY (npm run dev:web against a key-checking server)", () => {
    expect(() => assertNoApiKeyInNetlifyBuild({ VITE_API_KEY: "secret" })).not.toThrow();
  });
});
