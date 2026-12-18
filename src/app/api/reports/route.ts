/**
 * POST /api/reports
 * Create a validated, server-recalculated workload analysis report.
 * Stores immutable snapshot under unguessable UUID.
 * All validation done server-side with allowlisted fields only.
 */
import { NextRequest, NextResponse } from "next/server";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { analyzeWorkload } from "@/domain/cost/engine";
import type { WorkloadLine } from "@/domain/workload/schema";
import { CATALOG, PROVIDER_MODELS } from "@/domain/pricing";
import type { Database } from "@/types/supabase";
import { hashIp, getClientIp } from "@/lib/ai/groq";

// Server-only Supabase client with service role (initialized lazily for build-time compatibility)
let supabase: SupabaseClient<Database> | null = null;
function getSupabase(): SupabaseClient<Database> | null {
  if (supabase) return supabase;
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !supabaseServiceKey) {
    return null;
  }
  supabase = createClient<Database>(supabaseUrl, supabaseServiceKey, {
    auth: { persistSession: false },
  });
  return supabase;
}

function getRateLimitSecret(): string | null {
  const secret = process.env.RATE_LIMIT_SECRET;
  if (!secret || secret.length < 32) {
    return null;
  }
  return secret;
}

interface CreateReportRequest {
  workload: WorkloadLine[];
  catalogVersion: string;
  catalogVerifiedAt: string;
  // Client-provided analysis/totals are IGNORED - server recalculates
}

type RateLimitResult = { allowed: boolean };

export async function POST(request: NextRequest) {
  const supabaseClient = getSupabase();
  const rateLimitSecret = getRateLimitSecret();

  if (!supabaseClient || !rateLimitSecret) {
    return NextResponse.json(
      { error: "Database or rate limit secret not configured" },
      { status: 503 },
    );
  }

  // TypeScript narrowing: we know supabaseClient is non-null here
  // Use type assertion for RPC calls to avoid Database function type issues
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const client = supabaseClient as any;

  // Rate limiting for report creation (separate from AI intake)
  const ip = getClientIp(request);
  const hashedIp = hashIp(ip, rateLimitSecret);

  // Check report creation rate limit via RPC
  const rateLimitResult = await client.rpc("rate_limit_report_create", {
    p_ip_hash: hashedIp,
  });

  if (rateLimitResult.error) {
    console.error("Report creation rate limit check error:", rateLimitResult.error);
    return NextResponse.json(
      { error: "Rate limit check failed" },
      { status: 500 },
    );
  }

  const rateLimitData = rateLimitResult.data as RateLimitResult | null;
  if (!rateLimitData?.allowed) {
    return NextResponse.json(
      { error: "Report creation rate limit exceeded (10 per hour)" },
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

  // Validate request structure
  const reqBody = body as CreateReportRequest;

  if (!reqBody.workload || !Array.isArray(reqBody.workload)) {
    return NextResponse.json(
      { error: "Missing or invalid 'workload' array" },
      { status: 400 },
    );
  }

  // Bound request size
  if (reqBody.workload.length > 20) {
    return NextResponse.json(
      { error: "Too many workload lines (max 20)" },
      { status: 400 },
    );
  }

  if (!reqBody.catalogVersion || !reqBody.catalogVerifiedAt) {
    return NextResponse.json(
      { error: "Missing catalogVersion or catalogVerifiedAt" },
      { status: 400 },
    );
  }

  // Validate each workload line against canonical schema
  const validationErrors: string[] = [];
  const validatedWorkload: WorkloadLine[] = [];

  for (let i = 0; i < reqBody.workload.length; i++) {
    const line = reqBody.workload[i];
    if (!line || typeof line !== "object") {
      validationErrors.push(`Line ${i}: not an object`);
      continue;
    }
    const errors: string[] = [];

    // Validate provider
    if (!line.provider || typeof line.provider !== "string" ||
        !["openai", "anthropic", "google", "mistral", "deepseek", "groq", "together"].includes(line.provider)) {
      errors.push("provider required and must be valid");
    }

    // Validate model
    if (!line.model || typeof line.model !== "string" || line.model.length === 0) {
      errors.push("model required");
    }

    // Validate provider/model combination
    if (line.provider && line.model) {
      const validModels = PROVIDER_MODELS[line.provider as keyof typeof PROVIDER_MODELS];
      if (!validModels?.includes(line.model)) {
        errors.push(`invalid provider/model combination: ${line.provider}/${line.model}`);
      }
    }

    // Validate numeric fields - must be numbers, not strings, non-negative, finite
    if (typeof line.monthlyRequests !== "number" || !Number.isFinite(line.monthlyRequests) ||
        line.monthlyRequests < 0 || line.monthlyRequests > 1_000_000_000 || !Number.isInteger(line.monthlyRequests)) {
      errors.push("monthlyRequests must be a non-negative integer <= 1B");
    }
    if (typeof line.inputTokensPerRequest !== "number" || !Number.isFinite(line.inputTokensPerRequest) ||
        line.inputTokensPerRequest < 0 || line.inputTokensPerRequest > 10_000_000 || !Number.isInteger(line.inputTokensPerRequest)) {
      errors.push("inputTokensPerRequest must be a non-negative integer <= 10M");
    }
    if (typeof line.outputTokensPerRequest !== "number" || !Number.isFinite(line.outputTokensPerRequest) ||
        line.outputTokensPerRequest < 0 || line.outputTokensPerRequest > 10_000_000 || !Number.isInteger(line.outputTokensPerRequest)) {
      errors.push("outputTokensPerRequest must be a non-negative integer <= 10M");
    }

    // Validate taskType
    const validTaskTypes = ["chat", "classification_extraction", "summarisation", "code_generation", "rag_qa", "agentic_multi_step"];
    if (!line.taskType || typeof line.taskType !== "string" || !validTaskTypes.includes(line.taskType)) {
      errors.push("taskType required and must be valid");
    }

    // Validate qualityRequirement
    const validQuality = ["frontier_only", "good_enough", "cheapest_that_works"];
    if (!line.qualityRequirement || typeof line.qualityRequirement !== "string" || !validQuality.includes(line.qualityRequirement)) {
      errors.push("qualityRequirement required and must be valid");
    }

    // Validate percentages
    if (typeof line.repeatedInputPrefixPct !== "number" || !Number.isFinite(line.repeatedInputPrefixPct) ||
        line.repeatedInputPrefixPct < 0 || line.repeatedInputPrefixPct > 100) {
      errors.push("repeatedInputPrefixPct must be a number 0-100");
    }
    if (typeof line.batchEligiblePct !== "number" || !Number.isFinite(line.batchEligiblePct) ||
        line.batchEligiblePct < 0 || line.batchEligiblePct > 100) {
      errors.push("batchEligiblePct must be a number 0-100");
    }

    // Validate UUID id
    if (!line.id || typeof line.id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(line.id)) {
      errors.push("id (UUID) required");
    }

    if (errors.length > 0) {
      validationErrors.push(`Line ${i}: ${errors.join(", ")}`);
    } else {
      validatedWorkload.push(line as WorkloadLine);
    }
  }

  if (validationErrors.length > 0) {
    return NextResponse.json(
      { error: "Invalid workload", details: validationErrors },
      { status: 422 },
    );
  }

  if (validatedWorkload.length === 0) {
    return NextResponse.json(
      { error: "At least one valid workload line required" },
      { status: 422 },
    );
  }

  // Server-side recalculation (authoritative)
  const analysis = analyzeWorkload(validatedWorkload);

  // Prepare report data with ALLOWLISTED fields only
  const catalogVersion = CATALOG.meta.version;
  const catalogVerifiedAt = CATALOG.meta.verifiedAt;

  const reportData = {
    workload: validatedWorkload,
    analysis: {
      lines: analysis.lines.map((la) => ({
        line: la.line,
        baselineMonthly: la.baselineMonthly,
        optimizedMonthly: la.optimizedMonthly,
        monthlySavings: la.monthlySavings,
        annualSavings: la.annualSavings,
        scenarios: la.scenarios,
        reasons: la.reasons,
        alreadyOptimal: la.alreadyOptimal,
        unpriced: la.unpriced,
      })),
      totals: analysis.totals,
    },
    totals: analysis.totals,
  };

  // Store in Supabase using RPC for validation
  // The RPC does server-side validation and stores the actual calculated analysis/totals
  const { data: dbData, error: dbError } = await client.rpc("report_create", {
    p_workload: validatedWorkload,
    p_catalog_version: catalogVersion,
    p_catalog_verified_at: catalogVerifiedAt,
    p_analysis: reportData.analysis,
    p_totals: reportData.totals,
  });

  if (dbError) {
    console.error("Report creation error:", dbError);
    return NextResponse.json(
      { error: "Failed to create report" },
      { status: 500 },
    );
  }

  const reportId = dbData?.id;
  const createdAt = dbData?.created_at;

  if (!reportId || !createdAt) {
    return NextResponse.json(
      { error: "Failed to create report - no data returned" },
      { status: 500 },
    );
  }

  return NextResponse.json({
    success: true,
    reportId,
    createdAt,
    // Return the server-recalculated results
    ...reportData,
  }, { status: 201 });
}