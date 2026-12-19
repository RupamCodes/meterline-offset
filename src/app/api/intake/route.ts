/**
 * POST /api/intake
 * AI-powered workload extraction from plain English.
 * Rate-limited, validated, and budget-protected via consolidated atomic RPC.
 */
import { NextRequest, NextResponse } from "next/server";
import { extractWorkload, hashIp, getClientIp } from "@/lib/ai/groq";
import { rateLimitCheck, isRateLimitStorageAvailable } from "@/lib/rate-limit";

export async function POST(request: NextRequest) {
  // Check if rate limit storage is available
  if (!isRateLimitStorageAvailable()) {
    return NextResponse.json(
      { error: "Rate limit storage unavailable. Please configure Supabase and run migrations." },
      { status: 503 },
    );
  }

  // Rate limiting + budget check (single atomic RPC)
  const ip = getClientIp(request);
  const rateLimitSecret = process.env.RATE_LIMIT_SECRET;
  if (!rateLimitSecret) {
    return NextResponse.json(
      { error: "Rate limit secret not configured" },
      { status: 500 },
    );
  }
  const hashedIp = hashIp(ip, rateLimitSecret);

  const rateLimitResult = await rateLimitCheck(hashedIp);
  if (!rateLimitResult.allowed) {
    if (rateLimitResult.unavailable) {
      return NextResponse.json(
        { error: "Rate limit check unavailable" },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { error: "Rate limit exceeded", retryAfter: rateLimitResult.retryAfter, reason: rateLimitResult.reason },
      { status: 429, headers: { "Retry-After": String(rateLimitResult.retryAfter) } },
    );
  }

  try {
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

    // Validate request structure
    if (!body || typeof body !== "object" || !("description" in body)) {
      return NextResponse.json(
        { error: "Missing 'description' field" },
        { status: 400 },
      );
    }

    const { description, maxWorkloads = 5 } = body as { description?: string; maxWorkloads?: number };

    // Validate description
    if (typeof description !== "string" || description.trim().length === 0) {
      return NextResponse.json(
        { error: "Description must be a non-empty string" },
        { status: 400 },
      );
    }

    if (description.length > 5000) {
      return NextResponse.json(
        { error: "Description too long (max 5000 characters)" },
        { status: 400 },
      );
    }

    const maxW = Math.min(Math.max(1, Math.floor(Number(maxWorkloads) || 5)), 10);

    // Call AI extraction
    const result = await extractWorkload(
      { description: description.trim(), maxWorkloads: maxW },
    );

    // Return both valid workloads and errors/warnings for user review
    if (result.errors.length > 0) {
      return NextResponse.json(
        {
          success: false,
          workloads: result.workloads,
          errors: result.errors,
          warnings: result.warnings,
          meta: result.meta
        },
        { status: 422 },
      );
    }

    return NextResponse.json(
      { success: true, workloads: result.workloads, errors: [], warnings: result.warnings, meta: result.meta },
      { status: 200 },
    );
  } catch (error) {
    console.error("Intake error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}