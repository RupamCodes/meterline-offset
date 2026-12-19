/**
 * GET /api/reports/[id]
 * Retrieve a validated, server-recalculated workload analysis report.
 * Public access via unguessable UUID.
 */
import { NextRequest, NextResponse } from "next/server";
import { callRpc, isSupabaseConfigured } from "@/lib/supabase-rpc";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Database not configured" },
      { status: 503 },
    );
  }

  const { id } = await params;

  // Validate UUID format
  if (!id || !UUID_REGEX.test(id)) {
    return NextResponse.json(
      { error: "Invalid report ID format" },
      { status: 400 },
    );
  }

  const { data: dbData, error: dbError } = await callRpc("report_get", {
    p_id: id,
  });

  if (dbError) {
    console.error("Report retrieval error:", dbError.message);
    return NextResponse.json(
      { error: "Failed to retrieve report" },
      { status: dbError.isTimeout || dbError.isUnconfigured ? 503 : 500 },
    );
  }

  if (!dbData) {
    return NextResponse.json(
      { error: "Report not found" },
      { status: 404 },
    );
  }

  return NextResponse.json(
    {
      success: true,
      ...dbData,
    },
    { status: 200 },
  );
}
