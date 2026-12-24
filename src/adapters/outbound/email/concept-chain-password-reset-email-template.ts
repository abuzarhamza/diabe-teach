import type {
  PasswordResetCodeEmailInput,
  PasswordResetEmailContent,
  PasswordResetEmailTemplatePort,
} from "../../../application/ports/outbound/password-reset.port.js";
import type { ConceptChainPasswordResetEmailTemplateOptions } from "./concept-chain-password-reset-email-template.types.js";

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
 * The default password reset emails (ADR-0012), in the same look as the
 * sign-up code email: one 480 px column of tables with inline styles, no
 * images, no `<style>` block, no remote fonts, every value escaped. The
 * code email's plain text keeps "password reset code is XXXXXXXX", which the
 * BDD journey reads from the dev outbox.
 */
export class ConceptChainPasswordResetEmailTemplate implements PasswordResetEmailTemplatePort {
  readonly #siteName: string;
  readonly #resetUrl: string | undefined;

  public constructor(options: ConceptChainPasswordResetEmailTemplateOptions = {}) {
    this.#siteName = options.siteName ?? "Concept Chain";
    const siteUrl = options.siteUrl?.trim().replace(/\/+$/, "");
    this.#resetUrl = siteUrl
      ? `${siteUrl}/reset-password`
      : undefined;
  }

  public renderCode(input: PasswordResetCodeEmailInput): PasswordResetEmailContent {
    const { code, validForDays } = input;
    const subject = `Your ${this.#siteName} password reset code`;
    const works = `It works for ${validForDays} days, or until you ask for a new one.`;
    const ignore = "If you did not ask for this, ignore this email: your password has not changed.";
    const text = [
      `Your ${this.#siteName} password reset code is ${code}.`,
      "",
      code,
      "",
      works,
      ...(this.#resetUrl === undefined
        ? []
        : ["", `Set a new password: ${this.#resetUrl}`]),
      "",
      ignore,
    ].join("\n");
    return {
      subject,
      text,
      html: this.#html({
        subject,
        preheader: `Your code is ready. It works for ${validForDays} days.`,
        heading: "Your password reset code",
        code,
        lines: [works],
        buttonLabel: "Set a new password",
        footnote: ignore,
      }),
    };
  }

  public renderPasswordChanged(input: { readonly changedAt: Date }): PasswordResetEmailContent {
    const subject = `Your ${this.#siteName} password was changed`;
    const when = `Your password was changed on ${input.changedAt.toUTCString()}.`;
    const notYou = "If this was not you, reset your password now and tell the site owner.";
    const text = [
      when,
      "",
      notYou,
      ...(this.#resetUrl === undefined
        ? []
        : ["", `Reset your password: ${this.#resetUrl}`]),
    ].join("\n");
    return {
      subject,
      text,
      html: this.#html({
        subject,
        preheader: "Your password was changed.",
        heading: "Your password was changed",
        lines: [when],
        buttonLabel: "Reset your password",
        footnote: notYou,
      }),
    };
  }

  #html(parts: {
    subject: string;
    preheader: string;
    heading: string;
    code?: string;
    lines: readonly string[];
    buttonLabel: string;
    footnote: string;
  }): string {
    const e = ConceptChainPasswordResetEmailTemplate.#escape;
    const codeRow = parts.code === undefined
      ? ""
      : `
<tr><td align="center" style="padding:8px 32px 16px 32px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td align="center" bgcolor="#eef2f7" style="padding:16px 8px;background-color:#eef2f7;border:1px solid #c5ccd6;border-radius:6px;font-family:${MONO};font-size:30px;font-weight:700;line-height:36px;letter-spacing:6px;color:#111827;">${e(parts.code)}</td>
</tr></table>
</td></tr>`;
    const lines = parts.lines
      .map(line => `
<tr><td style="padding:0 32px 16px 32px;font-family:${FONT};font-size:16px;line-height:24px;color:#1f2933;">${e(line)}</td></tr>`)
      .join("");
    const button = this.#resetUrl === undefined
      ? ""
      : `
<tr><td align="center" style="padding:8px 32px 24px 32px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td align="center" bgcolor="#2563eb" style="border-radius:6px;background-color:#2563eb;">
<a href="${e(this.#resetUrl)}" target="_blank" style="display:inline-block;padding:12px 28px;font-family:${FONT};font-size:16px;font-weight:600;line-height:20px;color:#ffffff;text-decoration:none;border-radius:6px;">${e(parts.buttonLabel)}</a>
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
<tr><td style="padding:12px 32px 8px 32px;font-family:${FONT};font-size:16px;line-height:24px;color:#1f2933;">${e(parts.heading)}</td></tr>${codeRow}${lines}${button}
<tr><td style="padding:8px 32px 28px 32px;font-family:${FONT};font-size:13px;line-height:20px;color:#5f6b7a;">${e(parts.footnote)}</td></tr>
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
