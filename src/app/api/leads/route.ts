/**
 * POST /api/leads
 * Validate and persist a lead separately from public reports, with optional
 * server-rendered transactional report email via Resend.
 *
 * - Rolling 24-hour concurrency-safe deduplication via lead_create_v2
 *   (transaction-scoped Postgres advisory lock — works across UTC midnight).
 * - Durable per-IP lead limit (independent from AI intake and report creation).
 * - Durable daily & per-IP hourly email quota below Resend free-tier limits.
 * - Preserves captured lead & report link even if email delivery fails or is unconfigured.
 * - Never logs API credentials, email addresses, or full payloads.
 */
import { NextRequest, NextResponse } from "next/server";
import { hashIp, getClientIp } from "@/lib/ai/groq";
import { callRpc } from "@/lib/supabase-rpc";
import {
  getAppUrl,
  isEmailConfigured,
  sendReportEmail,
} from "@/lib/email/resend";
import type { ConversionIntent } from "@/lib/conversion";

const EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BODY_BYTES = 4096;
const ALLOWED_INTENTS = new Set<ConversionIntent>([
  "committed_capacity",
  "price_alerts",
  "report_email",
]);
const ALLOWED_SPEND_BANDS = new Set<string>([
  "under_500",
  "500_to_2k",
  "2k_to_10k",
  "10k_to_50k",
  "over_50k",
]);

function getRateLimitSecret(): string | null {
  const secret = process.env.RATE_LIMIT_SECRET;
  if (!secret || secret.length < 32) {
    return null;
  }
  return secret;
}

interface CreateLeadRequest {
  email?: unknown;
  company?: unknown;
  role?: unknown;
  monthlySpendBand?: unknown;
  reportId?: unknown;
  source?: unknown;
  conversionIntent?: unknown;
  sendEmail?: unknown;
}

interface ReportTotals {
  baselineMonthly?: unknown;
  optimizedMonthly?: unknown;
  monthlySavings?: unknown;
  annualSavings?: unknown;
  meterlineSavingsMonthly?: unknown;
}

function asFiniteNumber(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

export async function POST(request: NextRequest) {
  const rateLimitSecret = getRateLimitSecret();
  if (!rateLimitSecret) {
    return NextResponse.json(
      { error: "Rate limit secret not configured" },
      { status: 503 },
    );
  }

  // Bound raw payload size early
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
      return NextResponse.json(
        { error: "Request body too large" },
        { status: 413 },
      );
    }
  }

  // Parse request text with strict byte bound before hitting DB rate limits
  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return NextResponse.json(
      { error: "Failed to read request body" },
      { status: 400 },
    );
  }

  if (new TextEncoder().encode(rawText).byteLength > MAX_BODY_BYTES) {
    return NextResponse.json(
      { error: "Request body too large" },
      { status: 413 },
    );
  }

  // Independent rate limiting for lead creation
  const ip = getClientIp(request);
  const hashedIp = hashIp(ip, rateLimitSecret);

  const rateLimitResult = await callRpc("rate_limit_lead_create", {
    p_ip_hash: hashedIp,
  });

  if (rateLimitResult.error) {
    console.error("Lead creation rate limit check error:", rateLimitResult.error.message);
    return NextResponse.json(
      { error: "Rate limit check failed" },
      { status: 503 },
    );
  }

  if (!rateLimitResult.data?.allowed) {
    return NextResponse.json(
      { error: "Lead submission rate limit exceeded (5 per hour)" },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(rawText);
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400 },
    );
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 },
    );
  }

  const reqBody = body as CreateLeadRequest;

  // Validate required email
  if (!reqBody.email || typeof reqBody.email !== "string") {
    return NextResponse.json(
      { error: "Email is required" },
      { status: 400 },
    );
  }

  const normalizedEmail = reqBody.email.trim().toLowerCase();
  if (normalizedEmail.length > 254 || !EMAIL_REGEX.test(normalizedEmail)) {
    return NextResponse.json(
      { error: "Invalid email format" },
      { status: 400 },
    );
  }

  // Optional fields validation
  let company: string | null = null;
  if (reqBody.company !== undefined && reqBody.company !== null && reqBody.company !== "") {
    if (typeof reqBody.company !== "string" || reqBody.company.trim().length > 100) {
      return NextResponse.json(
        { error: "Company name too long (max 100 chars)" },
        { status: 400 },
      );
    }
    company = reqBody.company.trim() || null;
  }

  let role: string | null = null;
  if (reqBody.role !== undefined && reqBody.role !== null && reqBody.role !== "") {
    if (typeof reqBody.role !== "string" || reqBody.role.trim().length > 50) {
      return NextResponse.json(
        { error: "Role too long (max 50 chars)" },
        { status: 400 },
      );
    }
    role = reqBody.role.trim() || null;
  }

  let monthlySpendBand: string | null = null;
  if (
    reqBody.monthlySpendBand !== undefined &&
    reqBody.monthlySpendBand !== null &&
    reqBody.monthlySpendBand !== ""
  ) {
    if (
      typeof reqBody.monthlySpendBand !== "string" ||
      reqBody.monthlySpendBand.length > 50 ||
      !ALLOWED_SPEND_BANDS.has(reqBody.monthlySpendBand)
    ) {
      return NextResponse.json(
        { error: "Invalid monthly spend band" },
        { status: 400 },
      );
    }
    monthlySpendBand = reqBody.monthlySpendBand;
  }

  let source = "results-page";
  if (reqBody.source !== undefined && reqBody.source !== null) {
    if (
      typeof reqBody.source !== "string" ||
      reqBody.source.trim().length === 0 ||
      reqBody.source.trim().length > 50
    ) {
      return NextResponse.json(
        { error: "Source must be a non-empty string (max 50 chars)" },
        { status: 400 },
      );
    }
    source = reqBody.source.trim();
  }

  let conversionIntent: ConversionIntent = "report_email";
  if (reqBody.conversionIntent !== undefined && reqBody.conversionIntent !== null) {
    if (
      typeof reqBody.conversionIntent !== "string" ||
      !ALLOWED_INTENTS.has(reqBody.conversionIntent as ConversionIntent)
    ) {
      return NextResponse.json(
        { error: "Invalid conversion intent" },
        { status: 400 },
      );
    }
    conversionIntent = reqBody.conversionIntent as ConversionIntent;
  }

  // Validate reportId if provided
  let reportId: string | null = null;
  if (reqBody.reportId !== undefined && reqBody.reportId !== null && reqBody.reportId !== "") {
    if (typeof reqBody.reportId !== "string" || !UUID_REGEX.test(reqBody.reportId)) {
      return NextResponse.json(
        { error: "Invalid report ID format" },
        { status: 400 },
      );
    }
    reportId = reqBody.reportId;
  }

  const wantsEmail = reqBody.sendEmail === true && reportId !== null;
  const initialEmailStatus = wantsEmail ? "pending" : "not_requested";

  // Atomic lead persistence + rolling 24h concurrency-safe deduplication
  const createResult = await callRpc("lead_create_v2", {
    p_email: normalizedEmail,
    p_source: source,
    p_report_id: reportId,
    p_company: company,
    p_role: role,
    p_monthly_spend_band: monthlySpendBand,
    p_conversion_intent: conversionIntent,
    p_initial_email_status: initialEmailStatus,
  });

  if (createResult.error) {
    if (createResult.error.code === "23505" || createResult.error.status === 409) {
      return NextResponse.json(
        { error: "A lead with this email for this report was already submitted in the last 24 hours." },
        { status: 409 },
      );
    }
    console.error("Lead creation error:", createResult.error.message);
    return NextResponse.json(
      { error: "Failed to create lead" },
      { status: createResult.error.isTimeout || createResult.error.isUnconfigured ? 503 : 500 },
    );
  }

  const created = createResult.data;
  if (!created?.id) {
    return NextResponse.json(
      { error: "Failed to create lead - no data returned" },
      { status: 500 },
    );
  }

  if (created.duplicate) {
    return NextResponse.json(
      {
        error: "A submission with this email for this report was already received in the last 24 hours. No duplicate email was sent.",
        duplicate: true,
      },
      { status: 409 },
    );
  }

  const leadId = created.id;
  const appUrl = getAppUrl();
  const reportUrl = reportId
    ? appUrl
      ? `${appUrl}/report/${reportId}`
      : `/report/${reportId}`
    : null;

  // If email was not requested, we are done.
  if (!wantsEmail || !reportId) {
    return NextResponse.json(
      {
        success: true,
        leadId,
        reportUrl,
        emailStatus: "not_requested" as const,
        message: "Your details were saved.",
      },
      { status: 201 },
    );
  }

  // Check email configuration BEFORE reserving daily quota
  if (!isEmailConfigured() || !appUrl) {
    const emailError =
      "Transactional email is not configured on this environment (missing RESEND_API_KEY, EMAIL_FROM, or APP_URL).";
    await callRpc("lead_update_email_status", {
      p_lead_id: leadId,
      p_status: "skipped_unconfigured",
      p_error: emailError,
    });
    return NextResponse.json(
      {
        success: true,
        leadId,
        reportUrl,
        emailStatus: "skipped_unconfigured" as const,
        emailMessage: emailError,
        message: "Your details were saved, and your shareable report link is ready below.",
      },
      { status: 201 },
    );
  }

  // Fetch authoritative server-side report snapshot for email content
  const reportResult = await callRpc("report_get", { p_id: reportId });
  if (reportResult.error || !reportResult.data) {
    const emailError = "Could not load the report snapshot to send email.";
    await callRpc("lead_update_email_status", {
      p_lead_id: leadId,
      p_status: "failed",
      p_error: emailError,
    });
    return NextResponse.json(
      {
        success: true,
        leadId,
        reportUrl,
        emailStatus: "failed" as const,
        emailMessage: emailError,
        message: "Your details were saved, but the report email could not be sent.",
      },
      { status: 201 },
    );
  }

  // Reserve durable daily + per-IP hourly email quota
  const quotaResult = await callRpc("email_quota_reserve", {
    p_ip_hash: hashedIp,
    p_daily_limit: 50,
    p_ip_hour_limit: 3,
  });

  if (quotaResult.error || !quotaResult.data?.allowed) {
    const emailError = quotaResult.error
      ? "Email quota service unavailable. No email was sent."
      : quotaResult.data?.reason === "daily_quota_exceeded"
        ? "Daily email sending limit reached. Please use your report link below."
        : "Hourly email limit reached for your connection. Please use your report link below.";
    await callRpc("lead_update_email_status", {
      p_lead_id: leadId,
      p_status: "quota_exceeded",
      p_error: emailError,
    });
    return NextResponse.json(
      {
        success: true,
        leadId,
        reportUrl,
        emailStatus: "quota_exceeded" as const,
        emailMessage: emailError,
        message: "Your details were saved, and your report link is ready below.",
      },
      { status: 201 },
    );
  }

  const snapshot = reportResult.data;
  const totals = (snapshot.totals ?? {}) as ReportTotals;
  const absoluteReportUrl = `${appUrl}/report/${reportId}`;

  const sendResult = await sendReportEmail(
    {
      to: normalizedEmail,
      reportUrl: absoluteReportUrl,
      baselineMonthly: asFiniteNumber(totals.baselineMonthly),
      optimizedMonthly: asFiniteNumber(totals.optimizedMonthly),
      monthlySavings: asFiniteNumber(totals.monthlySavings),
      annualSavings: asFiniteNumber(totals.annualSavings),
      meterlineSavingsMonthly: asFiniteNumber(totals.meterlineSavingsMonthly),
      catalogVersion: snapshot.catalog_version,
      catalogVerifiedAt: snapshot.catalog_verified_at,
    },
    { idempotencyKey: `lead:${leadId}` },
  );

  if (sendResult.status === "provider_accepted") {
    await callRpc("lead_update_email_status", {
      p_lead_id: leadId,
      p_status: "provider_accepted",
      p_provider_id: sendResult.providerId,
    });
    return NextResponse.json(
      {
        success: true,
        leadId,
        reportUrl: absoluteReportUrl,
        emailStatus: "provider_accepted" as const,
        emailMessage:
          "Email accepted by the delivery provider (inbox delivery depends on recipient mail servers). Your report link is also available below.",
        message: "Your details were saved and your report email was queued with the provider.",
      },
      { status: 201 },
    );
  }

  // Provider rejected, timed out, or unconfigured — preserve lead & report link honestly
  const finalStatus =
    sendResult.status === "skipped_unconfigured" ? "skipped_unconfigured" : "failed";
  await callRpc("lead_update_email_status", {
    p_lead_id: leadId,
    p_status: finalStatus,
    p_error: sendResult.error,
  });

  return NextResponse.json(
    {
      success: true,
      leadId,
      reportUrl: absoluteReportUrl,
      emailStatus: finalStatus,
      emailMessage: `${sendResult.error} Your lead was saved and your report link still works below.`,
      message: "Your details were saved, but the email could not be sent.",
    },
    { status: 201 },
  );
}
