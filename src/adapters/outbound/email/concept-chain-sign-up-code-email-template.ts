import type {
  SignUpCodeEmailContent,
  SignUpCodeEmailInput,
  SignUpCodeEmailTemplatePort,
} from "../../../application/ports/outbound/sign-up-code-email-template.port.js";
import type { ConceptChainSignUpCodeEmailTemplateOptions } from "./concept-chain-sign-up-code-email-template.types.js";

const HTML_ESCAPES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  "\"": "&quot;",
  "'": "&#39;",
};

const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const MONO = "'SFMono-Regular', Menlo, Consolas, 'Liberation Mono', 'Courier New', monospace";

/**
 * The default sign-up code email (ADR-0011): the site name, the code large
 * in a monospace box, how long it works, an "Enter your code" button to the
 * site's `/verify-email`, and the ignore sentence. One 480 px column of
 * tables with inline styles, readable in light and dark mode, with no
 * images, no `<style>` block, no remote fonts and no query string. Every
 * value put into the HTML is escaped. The plain text keeps "sign-up code is
 * XXXXXXXX", which the BDD teacher journey reads from the dev outbox.
 */
export class ConceptChainSignUpCodeEmailTemplate implements SignUpCodeEmailTemplatePort {
  readonly #siteName: string;
  readonly #verifyEmailUrl: string | undefined;

  public constructor(options: ConceptChainSignUpCodeEmailTemplateOptions = {}) {
    this.#siteName = options.siteName ?? "Concept Chain";
    const siteUrl = options.siteUrl?.trim().replace(/\/+$/, "");
    this.#verifyEmailUrl = siteUrl
      ? `${siteUrl}/verify-email`
      : undefined;
  }

  public render(input: SignUpCodeEmailInput): SignUpCodeEmailContent {
    const { code, validForDays } = input;
    const subject = `Your ${this.#siteName} sign-up code`;
    const preheader = `Your code is ready. It works for ${validForDays} days.`;
    const works = `It works for ${validForDays} days, until you use it.`;
    const ignore = "If you did not ask for this, ignore this email.";

    const text = [
      `Your ${this.#siteName} sign-up code is ${code}.`,
      "",
      code,
      "",
      works,
      ...(this.#verifyEmailUrl === undefined
        ? []
        : ["", `Enter your code: ${this.#verifyEmailUrl}`]),
      "",
      ignore,
    ].join("\n");

    return {
      subject,
      text,
      html: this.#html({
        subject,
        preheader,
        code,
        works,
        ignore,
      }),
    };
  }

  #html(parts: {
    subject: string;
    preheader: string;
    code: string;
    works: string;
    ignore: string;
  }): string {
    const e = ConceptChainSignUpCodeEmailTemplate.#escape;
    const button = this.#verifyEmailUrl === undefined
      ? ""
      : `
<tr><td align="center" style="padding:8px 32px 24px 32px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td align="center" bgcolor="#2563eb" style="border-radius:6px;background-color:#2563eb;">
<a href="${e(this.#verifyEmailUrl)}" target="_blank" style="display:inline-block;padding:12px 28px;font-family:${FONT};font-size:16px;font-weight:600;line-height:20px;color:#ffffff;text-decoration:none;border-radius:6px;">Enter your code</a>
</td></tr></table>
</td></tr>`;

    return `<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${e(parts.subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f5f7;color-scheme: light dark;supported-color-schemes: light dark;">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:#f4f5f7;">${e(parts.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f4f5f7" style="background-color:#f4f5f7;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="max-width:480px;width:100%;background-color:#ffffff;border:1px solid #d9dde3;border-radius:8px;">
<tr><td style="padding:28px 32px 4px 32px;font-family:${FONT};font-size:18px;font-weight:700;line-height:24px;color:#1f2933;">${e(this.#siteName)}</td></tr>
<tr><td style="padding:12px 32px 8px 32px;font-family:${FONT};font-size:16px;line-height:24px;color:#1f2933;">Your sign-up code</td></tr>
<tr><td align="center" style="padding:8px 32px 16px 32px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td align="center" bgcolor="#eef2f7" style="padding:16px 8px;background-color:#eef2f7;border:1px solid #c5ccd6;border-radius:6px;font-family:${MONO};font-size:30px;font-weight:700;line-height:36px;letter-spacing:6px;color:#111827;">${e(parts.code)}</td>
</tr></table>
</td></tr>
<tr><td style="padding:0 32px 16px 32px;font-family:${FONT};font-size:16px;line-height:24px;color:#1f2933;">${e(parts.works)}</td></tr>${button}
<tr><td style="padding:8px 32px 28px 32px;font-family:${FONT};font-size:13px;line-height:20px;color:#5f6b7a;">${e(parts.ignore)}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;
  }

  static #escape(value: string): string {
    return value.replace(/[&<>"']/g, char => HTML_ESCAPES[char] ?? char);
  }
}
