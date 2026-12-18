/**
 * POST /api/reports
 * Create a validated, server-recalculated workload analysis report.
 * Stores immutable snapshot under unguessable UUID.
 */
import { NextRequest, NextResponse } from "next/server";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { analyzeWorkload } from "@/domain/cost/engine";
import type { WorkloadLine } from "@/domain/workload/schema";
import { CATALOG } from "@/domain/pricing";
import type { Database } from "@/types/supabase";

// Server-only Supabase client with service role
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

let supabase: SupabaseClient<Database> | null = null;
if (supabaseUrl && supabaseServiceKey) {
  supabase = createClient<Database>(supabaseUrl, supabaseServiceKey, {
    auth: { persistSession: false },
  });
}

// Type for the reports table insert payload
type ReportInsert = Database["public"]["Tables"]["reports"]["Insert"];

interface CreateReportRequest {
  workload: WorkloadLine[];
  catalogVersion: string;
  catalogVerifiedAt: string;
  analysis?: unknown;       // Client-provided (for reference)
  totals?: unknown;         // Client-provided (for reference)
}

export async function POST(request: NextRequest) {
  if (!supabase) {
    return NextResponse.json(
      { error: "Database not configured" },
      { status: 503 },
    );
  }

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

  if (!reqBody.catalogVersion || !reqBody.catalogVerifiedAt) {
    return NextResponse.json(
      { error: "Missing catalogVersion or catalogVerifiedAt" },
      { status: 400 },
    );
  }

  // Validate each workload line
  const validationErrors: string[] = [];
  const validatedWorkload: WorkloadLine[] = [];

  for (let i = 0; i < reqBody.workload.length; i++) {
    const line = reqBody.workload[i];
    if (!line || typeof line !== "object") {
      validationErrors.push(`Line ${i}: not an object`);
      continue;
    }
    const errors: string[] = [];

    if (!line.provider || typeof line.provider !== "string") {
      errors.push("provider required");
    }
    if (!line.model || typeof line.model !== "string") {
      errors.push("model required");
    }
    if (typeof line.monthlyRequests !== "number" || line.monthlyRequests < 0) {
      errors.push("monthlyRequests must be a non-negative number");
    }
    if (typeof line.inputTokensPerRequest !== "number" || line.inputTokensPerRequest < 0) {
      errors.push("inputTokensPerRequest must be a non-negative number");
    }
    if (typeof line.outputTokensPerRequest !== "number" || line.outputTokensPerRequest < 0) {
      errors.push("outputTokensPerRequest must be a non-negative number");
    }
    if (!line.taskType || typeof line.taskType !== "string") {
      errors.push("taskType required");
    }
    if (!line.qualityRequirement || typeof line.qualityRequirement !== "string") {
      errors.push("qualityRequirement required");
    }
    if (typeof line.repeatedInputPrefixPct !== "number" || line.repeatedInputPrefixPct < 0 || line.repeatedInputPrefixPct > 100) {
      void errors.push("repeatedInputPrefixPct must be 0-100");
    }
    if (typeof line.batchEligiblePct !== "number" || line.batchEligiblePct < 0 || line.batchEligiblePct > 100) {
      void errors.push("batchEligiblePct must be 0-100");
    }
    if (!line.id || typeof line.id !== "string") {
      void errors.push("id (UUID) required");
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

  // Prepare report data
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

  // Store in Supabase (using Supabase if configured, otherwise in-memory fallback)
  // Note: Supabase integration requires database migrations to be applied
  const insertPayload = {
    catalog_version: catalogVersion,
    catalog_verified_at: catalogVerifiedAt,
    workload: validatedWorkload,
    analysis: reportData.analysis,
    totals: reportData.totals,
  } satisfies Database["public"]["Tables"]["reports"]["Insert"];

  let data: { id: string; created_at: string } | null = null;
  let error: Error | null = null;

  if (supabase) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: dbData, error: dbError } = await (supabase as any)
      .from("reports")
      .insert(insertPayload)
      .select("id, created_at")
      .single();
    data = dbData;
    error = dbError;
  } else {
    // In-memory fallback for development
    const id = crypto.randomUUID();
    data = { id, created_at: new Date().toISOString() };
  }

  if (error) {
    console.error("Report creation error:", error);
    return NextResponse.json(
      { error: "Failed to create report" },
      { status: 500 },
    );
  }

  if (!data) {
    return NextResponse.json(
      { error: "Failed to create report - no data returned" },
      { status: 500 },
    );
  }

  return NextResponse.json({
    success: true,
    reportId: data.id,
    createdAt: data.created_at,
    // Return the server-recalculated results
    ...reportData,
  }, { status: 201 });
}