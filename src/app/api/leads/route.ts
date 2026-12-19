/**
 * POST /api/leads
 * Create a lead after displaying calculation results.
 * Validates and persists leads server-side, separately from public reports.
 * Enforces durable per-IP submission limits (independent from AI intake and reports).
 * Prevents duplicate submissions both via check and concurrency-safe DB constraint.
 */
import { NextRequest, NextResponse } from "next/server";
import { hashIp, getClientIp } from "@/lib/ai/groq";
import { callRpc } from "@/lib/supabase-rpc";

const EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getRateLimitSecret(): string | null {
  const secret = process.env.RATE_LIMIT_SECRET;
  if (!secret || secret.length < 32) {
    return null;
  }
  return secret;
}

interface CreateLeadRequest {
  email: string;
  company?: string;
  role?: string;
  monthlySpendBand?: string;
  reportId?: string;
  source?: string;
}

export async function POST(request: NextRequest) {
  const rateLimitSecret = getRateLimitSecret();
  if (!rateLimitSecret) {
    return NextResponse.json(
      { error: "Rate limit secret not configured" },
      { status: 503 },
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

  // Parse request
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400 },
    );
  }

  if (!body || typeof body !== "object") {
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
  if (reqBody.company !== undefined && (typeof reqBody.company !== "string" || reqBody.company.length > 100)) {
    return NextResponse.json(
      { error: "Company name too long (max 100 chars)" },
      { status: 400 },
    );
  }

  if (reqBody.role !== undefined && (typeof reqBody.role !== "string" || reqBody.role.length > 50)) {
    return NextResponse.json(
      { error: "Role too long (max 50 chars)" },
      { status: 400 },
    );
  }

  if (reqBody.monthlySpendBand !== undefined && (typeof reqBody.monthlySpendBand !== "string" || reqBody.monthlySpendBand.length > 50)) {
    return NextResponse.json(
      { error: "Invalid monthly spend band" },
      { status: 400 },
    );
  }

  if (reqBody.source !== undefined && (typeof reqBody.source !== "string" || reqBody.source.trim().length === 0 || reqBody.source.length > 50)) {
    return NextResponse.json(
      { error: "Source must be a non-empty string (max 50 chars)" },
      { status: 400 },
    );
  }

  // Validate reportId if provided
  if (reqBody.reportId !== undefined && reqBody.reportId !== null && (typeof reqBody.reportId !== "string" || !UUID_REGEX.test(reqBody.reportId))) {
    return NextResponse.json(
      { error: "Invalid report ID format" },
      { status: 400 },
    );
  }

  const reportId = reqBody.reportId ?? null;

  // Check for duplicate email for same report within 24 hours
  if (reportId) {
    const dupResult = await callRpc("lead_duplicate_check", {
      p_email: normalizedEmail,
      p_report_id: reportId,
      p_since: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    });

    if (dupResult.error) {
      console.error("Lead duplicate check error:", dupResult.error.message);
      return NextResponse.json(
        { error: "Failed to check for duplicate submissions" },
        { status: dupResult.error.isTimeout || dupResult.error.isUnconfigured ? 503 : 500 },
      );
    }

    if (dupResult.data) {
      return NextResponse.json(
        { error: "A lead with this email for this report was already submitted recently" },
        { status: 409 },
      );
    }
  }

  // Store lead using RPC (DB unique index enforces concurrency-safe dedup per email+report+day)
  const dbResult = await callRpc("lead_create", {
    p_email: normalizedEmail,
    p_source: reqBody.source?.trim() || "results-page",
    p_report_id: reportId,
  });

  if (dbResult.error) {
    if (dbResult.error.code === "23505" || dbResult.error.status === 409) {
      return NextResponse.json(
        { error: "A lead with this email for this report was already submitted recently" },
        { status: 409 },
      );
    }
    console.error("Lead creation error:", dbResult.error.message);
    return NextResponse.json(
      { error: "Failed to create lead" },
      { status: dbResult.error.isTimeout || dbResult.error.isUnconfigured ? 503 : 500 },
    );
  }

  const leadId = dbResult.data?.id;
  if (!leadId) {
    return NextResponse.json(
      { error: "Failed to create lead - no data returned" },
      { status: 500 },
    );
  }

  return NextResponse.json(
    {
      success: true,
      leadId,
      message: "Lead captured successfully",
    },
    { status: 201 },
  );
}
