/**
 * Server-only transactional email helper using Resend free-tier REST API.
 *
 * - Never exposes credentials to client code.
 * - Uses native fetch + AbortController with bounded timeout.
 * - Distinguishes provider acceptance from confirmed delivery.
 * - Never logs API keys or recipient email addresses.
 */

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const EMAIL_TIMEOUT_MS = 6000;

export interface ReportEmailPayload {
  to: string;
  reportUrl: string;
  baselineMonthly: number;
  optimizedMonthly: number;
  monthlySavings: number;
  annualSavings: number;
  catalogVersion: string;
  catalogVerifiedAt: string;
  meterlineSavingsMonthly?: number | null;
}

export type EmailSendResult =
  | { status: "provider_accepted"; providerId: string }
  | { status: "skipped_unconfigured"; error: string }
  | { status: "failed"; error: string; isTimeout?: boolean };

export function isEmailConfigured(): boolean {
  return Boolean(
    process.env.RESEND_API_KEY?.trim() &&
      process.env.EMAIL_FROM?.trim() &&
      process.env.APP_URL?.trim(),
  );
}

export function getAppUrl(): string | null {
  const raw = process.env.APP_URL?.trim();
  if (!raw) return null;
  return raw.replace(/\/+$/, "");
}

function fmtUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function buildReportEmailContent(payload: ReportEmailPayload): {
  subject: string;
  html: string;
  text: string;
} {
  const baseline = fmtUsd(payload.baselineMonthly);
  const optimized = fmtUsd(payload.optimizedMonthly);
  const monthly = fmtUsd(payload.monthlySavings);
  const annual = fmtUsd(payload.annualSavings);
  const meterlineNote =
    payload.meterlineSavingsMonthly && payload.meterlineSavingsMonthly > 0
      ? `Separate hypothetical Meterline 20% discount (fictional service): ${fmtUsd(payload.meterlineSavingsMonthly)}/mo additional savings on optimized spend.`
      : null;

  const subject = `Your Offset LLM Cost Report — ${monthly}/mo estimated savings`;

  const textLines = [
    "Offset by Meterline — LLM Cost Analysis Report",
    "",
    `Baseline monthly cost:  ${baseline}/mo`,
    `Optimized monthly cost: ${optimized}/mo`,
    `Estimated monthly savings: ${monthly}/mo`,
    `Estimated annual savings:  ${annual}/yr`,
    ...(meterlineNote ? ["", meterlineNote] : []),
    "",
    `View your immutable report: ${payload.reportUrl}`,
    "",
    `Pricing catalog: v${payload.catalogVersion} (verified ${payload.catalogVerifiedAt}).`,
    "",
    "Disclaimers:",
    "- All figures are deterministic estimates based on published provider pricing and your submitted workload assumptions.",
    "- Meterline is a fictional product created for an assessment; any committed-capacity 20% discount shown is strictly hypothetical.",
    "- Your public report contains no email, company name, or raw intake text.",
  ];

  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:24px;background:#f7f7f4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#142223;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #d7dfdd;border-radius:10px;padding:28px;">
    <p style="margin:0 0 6px;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#0e7a72;font-weight:600;">Offset by Meterline</p>
    <h1 style="margin:0 0 18px;font-size:22px;line-height:1.3;">Your LLM Cost Analysis Report</h1>
    <table role="presentation" style="width:100%;border-collapse:collapse;margin-bottom:20px;font-size:14px;">
      <tr><td style="padding:8px 0;border-bottom:1px solid #e6ecea;color:#4a5e5f;">Baseline monthly cost</td><td style="padding:8px 0;border-bottom:1px solid #e6ecea;text-align:right;font-family:monospace;font-weight:600;">${escapeHtml(baseline)}/mo</td></tr>
      <tr><td style="padding:8px 0;border-bottom:1px solid #e6ecea;color:#4a5e5f;">Optimized monthly cost</td><td style="padding:8px 0;border-bottom:1px solid #e6ecea;text-align:right;font-family:monospace;font-weight:600;">${escapeHtml(optimized)}/mo</td></tr>
      <tr><td style="padding:8px 0;border-bottom:1px solid #e6ecea;color:#4a5e5f;">Estimated monthly savings</td><td style="padding:8px 0;border-bottom:1px solid #e6ecea;text-align:right;font-family:monospace;font-weight:700;color:#0e7a72;">${escapeHtml(monthly)}/mo</td></tr>
      <tr><td style="padding:8px 0;color:#4a5e5f;">Estimated annual savings</td><td style="padding:8px 0;text-align:right;font-family:monospace;font-weight:700;color:#0e7a72;">${escapeHtml(annual)}/yr</td></tr>
    </table>
    ${meterlineNote ? `<p style="margin:0 0 18px;padding:12px;background:#eef8f6;border:1px solid #b9e2dc;border-radius:6px;font-size:13px;color:#0a5852;">${escapeHtml(meterlineNote)}</p>` : ""}
    <p style="margin:0 0 22px;">
      <a href="${escapeHtml(payload.reportUrl)}" style="display:inline-block;padding:12px 20px;background:#0e7a72;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600;font-size:14px;">View public report</a>
    </p>
    <p style="margin:0 0 8px;font-size:12px;color:#627576;">Catalog v${escapeHtml(payload.catalogVersion)} &middot; Verified ${escapeHtml(payload.catalogVerifiedAt)}</p>
    <p style="margin:0;font-size:12px;line-height:1.5;color:#627576;">
      Figures are deterministic estimates from published provider pricing and your workload inputs.
      Meterline is a fictional product; any 20% committed-capacity discount is strictly hypothetical.
      The public report excludes your email, company, and raw intake description.
    </p>
  </div>
</body>
</html>`;

  return { subject, html, text: textLines.join("\n") };
}

export async function sendReportEmail(
  payload: ReportEmailPayload,
  options?: { idempotencyKey?: string; timeoutMs?: number },
): Promise<EmailSendResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  const appUrl = getAppUrl();

  if (!apiKey || !from || !appUrl) {
    return {
      status: "skipped_unconfigured",
      error: "Transactional email is not configured (missing RESEND_API_KEY, EMAIL_FROM, or APP_URL).",
    };
  }

  const { subject, html, text } = buildReportEmailContent(payload);
  const timeoutMs = options?.timeoutMs ?? EMAIL_TIMEOUT_MS;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    };
    if (options?.idempotencyKey) {
      headers["Idempotency-Key"] = options.idempotencyKey;
    }

    const response = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers,
      body: JSON.stringify({
        from,
        to: [payload.to],
        subject,
        html,
        text,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        status: "failed",
        error: `Email provider rejected request (HTTP ${response.status})`,
      };
    }

    const data = (await response.json().catch(() => null)) as { id?: unknown } | null;
    if (!data || typeof data.id !== "string" || !data.id) {
      return {
        status: "failed",
        error: "Email provider returned no message id",
      };
    }

    return {
      status: "provider_accepted",
      providerId: data.id,
    };
  } catch (error: unknown) {
    const isAbort =
      (error instanceof DOMException && error.name === "AbortError") ||
      (error instanceof Error && error.name === "AbortError");
    if (isAbort) {
      return {
        status: "failed",
        error: "Email provider request timed out",
        isTimeout: true,
      };
    }
    return {
      status: "failed",
      error: "Email provider request failed",
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
