import { describe, expect, it } from "vitest";
import { ConceptChainSignUpCodeEmailTemplate } from "../src/adapters/outbound/email/concept-chain-sign-up-code-email-template.js";
import { AppRuntime } from "../src/app-runtime.js";

const noYaml = { yamlFilePath: false } as const;
const deployed = { LOG_LEVEL: "silent", MONGODB_URI: "mongodb://localhost:27017" } as const;

function buttonHrefWith(env: NodeJS.ProcessEnv): string | undefined {
  const template = AppRuntime.buildProductionDependencies(env).signUpCodeEmailTemplate!;
  const { html } = template.render({ code: "K7PM4RX9", validForDays: 30 });
  return /<a\s[^>]*href="([^"]+)"/.exec(html)?.[1];
}

describe("appRuntime sign-up code email template (sign-up-code-email-template 02)", () => {
  it("builds the Concept Chain template as the default", () => {
    expect(AppRuntime.buildProductionDependencies(deployed).signUpCodeEmailTemplate)
      .toBeInstanceOf(ConceptChainSignUpCodeEmailTemplate);
  });

  it("takes the site address from Netlify's URL", () => {
    expect(AppRuntime.loadEnvConfig({ URL: "https://concept-chain.netlify.app" }, noYaml).siteUrl)
      .toBe("https://concept-chain.netlify.app");
    expect(buttonHrefWith({ ...deployed, URL: "https://concept-chain.netlify.app" }))
      .toBe("https://concept-chain.netlify.app/verify-email");
  });

  it("lets SITE_URL win over URL", () => {
    const env = { URL: "https://concept-chain.netlify.app", SITE_URL: " https://conceptchain.org " };

    expect(AppRuntime.loadEnvConfig(env, noYaml).siteUrl).toBe("https://conceptchain.org");
    expect(buttonHrefWith({
      ...deployed,
      ...env,
    })).toBe("https://conceptchain.org/verify-email");
  });

  it("defaults to localhost:8888 under netlify dev", () => {
    expect(AppRuntime.loadEnvConfig({ NETLIFY_DEV: "true" }, noYaml).siteUrl).toBe("http://localhost:8888");
  });

  it("has no address, and so no button, on a deployed site with neither", () => {
    expect(AppRuntime.loadEnvConfig({}, noYaml).siteUrl).toBeUndefined();
    expect(AppRuntime.loadEnvConfig({ SITE_URL: "  ", URL: "" }, noYaml).siteUrl).toBeUndefined();
    expect(buttonHrefWith({ ...deployed })).toBeUndefined();
  });
});
