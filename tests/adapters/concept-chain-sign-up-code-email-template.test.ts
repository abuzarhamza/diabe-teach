import { describe, expect, it } from "vitest";
import { ConceptChainSignUpCodeEmailTemplate } from "../../src/adapters/outbound/email/concept-chain-sign-up-code-email-template.js";

const CODE = "K7PM4RX9";
const input = { code: CODE, validForDays: 30 } as const;
const SITE_URL = "https://concept-chain.example.org";

function render(options?: ConstructorParameters<typeof ConceptChainSignUpCodeEmailTemplate>[0]) {
  return new ConceptChainSignUpCodeEmailTemplate(options).render(input);
}

function urlsIn(html: string): string[] {
  return html.match(/https?:\/\/[^\s"'<>)]+/g) ?? [];
}

describe("conceptChainSignUpCodeEmailTemplate (sign-up-code-email-template 02)", () => {
  it("has the subject that says it is the sign-up code", () => {
    expect(render({ siteUrl: SITE_URL }).subject).toBe("Your Concept Chain sign-up code");
  });

  it("shows the code unsplit in the plain text and the HTML", () => {
    const email = render({ siteUrl: SITE_URL });

    expect(email.text).toMatch(/sign-up code is ([A-Z2-9]{8})/);
    expect(email.text).toContain(`Your Concept Chain sign-up code is ${CODE}.`);
    expect(email.text.split("\n")).toContain(CODE);
    expect(email.html).toMatch(new RegExp(`>\\s*${CODE}\\s*<`));
  });

  it("says how long the code works and to ignore an unexpected email, in both parts", () => {
    const email = render({ siteUrl: SITE_URL });

    for (const part of [email.text, email.html]) {
      expect(part).toContain("It works for 30 days, until you use it.");
      expect(part).toContain("If you did not ask for this, ignore this email.");
    }
    expect(email.html).toContain("Your code is ready. It works for 30 days.");
  });

  it("takes the number of days from validForDays", () => {
    const email = new ConceptChainSignUpCodeEmailTemplate().render({ code: CODE, validForDays: 7 });

    expect(email.text).toContain("It works for 7 days, until you use it.");
    expect(email.html).toContain("It works for 7 days, until you use it.");
  });

  it("links the Enter your code button to the site's /verify-email with no query string", () => {
    const email = render({ siteUrl: SITE_URL });

    expect(email.html).toContain(`href="${SITE_URL}/verify-email"`);
    expect(email.html).toContain("Enter your code");
    expect(email.text).toContain(`${SITE_URL}/verify-email`);
    expect(urlsIn(email.html).every(url => !url.includes("?"))).toBe(true);
    expect(email.html).not.toContain(`${CODE}"`);
  });

  it("does not double the slash when the site address ends with one", () => {
    expect(render({ siteUrl: `${SITE_URL}/` }).html).toContain(`href="${SITE_URL}/verify-email"`);
  });

  it("has no images, no style block and no remote URL other than the button", () => {
    const email = render({ siteUrl: SITE_URL });

    expect(email.html).not.toMatch(/<img/i);
    expect(email.html).not.toMatch(/<style/i);
    expect(email.html).not.toMatch(/<link/i);
    expect(new Set(urlsIn(email.html))).toEqual(new Set([`${SITE_URL}/verify-email`]));
  });

  it("declares a language, a title and light and dark colour schemes", () => {
    const { html } = render({ siteUrl: SITE_URL });

    expect(html).toMatch(/^<!DOCTYPE html>/i);
    expect(html).toMatch(/<html\s[^>]*lang="en"/);
    expect(html).toMatch(/<title>[^<]+<\/title>/);
    expect(html).toContain("color-scheme: light dark");
  });

  it("escapes a site name containing < and &", () => {
    const { html, text } = render({ siteName: "Chains <b>&</b> Co", siteUrl: SITE_URL });

    expect(html).toContain("Chains &lt;b&gt;&amp;&lt;/b&gt; Co");
    expect(html).not.toContain("<b>&</b>");
    expect(text).toContain("Chains <b>&</b> Co");
  });

  it("escapes a site address containing a quote", () => {
    const { html } = render({ siteUrl: "https://x.example\"onmouseover=\"alert(1)" });

    expect(html).not.toContain("\"onmouseover");
    expect(html).toContain("&quot;onmouseover");
  });

  it("has no button and no link when there is no site address", () => {
    const email = render();

    expect(email.html).not.toContain("Enter your code");
    expect(email.html).not.toMatch(/<a\b/i);
    expect(email.html).not.toContain("verify-email");
    expect(urlsIn(email.html)).toEqual([]);
    expect(email.text).not.toContain("verify-email");
    expect(email.text).toContain(`Your Concept Chain sign-up code is ${CODE}.`);
  });

  it("uses Concept Chain as the default site name", () => {
    const { html } = render();

    expect(html).toContain("Concept Chain");
  });
});
