/**
 * Public report page at /report/[id]
 * Renders an immutable report snapshot with workload volumes, baseline cost,
 * recommendations, savings, and pricing version.
 * Excludes all lead information, raw descriptions, and other personal data.
 */
import { Metadata } from "next";
import { notFound } from "next/navigation";
import { formatCurrency } from "@/components/results/format";
import { callRpc } from "@/lib/supabase-rpc";
import { ReportClient } from "./ReportClient";

// Force dynamic rendering - this page accesses external data
export const dynamic = "force-dynamic";

interface ReportData {
  id: string;
  version: number;
  catalog_version: string;
  catalog_verified_at: string;
  workload: Array<{
    id: string;
    provider: string;
    model: string;
    monthlyRequests: number;
    inputTokensPerRequest: number;
    outputTokensPerRequest: number;
    taskType: string;
    qualityRequirement: string;
    repeatedInputPrefixPct: number;
    batchEligiblePct: number;
  }>;
  analysis: {
    lines: Array<{
      line: {
        id: string;
        provider: string;
        model: string;
        monthlyRequests: number;
        inputTokensPerRequest: number;
        outputTokensPerRequest: number;
        taskType: string;
        qualityRequirement: string;
        repeatedInputPrefixPct: number;
        batchEligiblePct: number;
      };
      baselineMonthly: number;
      optimizedMonthly: number;
      monthlySavings: number;
      annualSavings: number;
      scenarios: Array<{
        kind: string;
        label: string;
        monthlyCost: number;
        savingsVsStay: number;
        notes: string[];
      }>;
      reasons: string[];
      alreadyOptimal: boolean;
      unpriced: boolean;
    }>;
    totals: {
      baselineMonthly: number;
      optimizedMonthly: number;
      monthlySavings: number;
      annualSavings: number;
      meterlineMonthly: number;
      meterlineSavingsMonthly: number;
    };
  };
  totals: {
    baselineMonthly: number;
    optimizedMonthly: number;
    monthlySavings: number;
    annualSavings: number;
    meterlineMonthly: number;
    meterlineSavingsMonthly: number;
  };
  created_at: string;
}

async function getReport(id: string): Promise<ReportData | null> {
  const { data: dbData, error: dbError } = await callRpc("report_get", {
    p_id: id,
  });

  if (dbError || !dbData) return null;
  return dbData as unknown as ReportData;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const report = await getReport(id);

  if (!report) {
    return {
      title: "Report Not Found | Offset by Meterline",
      description: "The requested report could not be found.",
    };
  }

  const totals = report.analysis.totals;
  const savingsPct = totals.baselineMonthly > 0
    ? Math.round((totals.monthlySavings / totals.baselineMonthly) * 100)
    : 0;

  return {
    title: `Offset Report: ${formatCurrency(totals.baselineMonthly)}/mo → ${formatCurrency(totals.optimizedMonthly)}/mo (${savingsPct}% savings)`,
    description: `Offset analysis: ${report.workload.length} workload(s), ${formatCurrency(totals.monthlySavings)}/mo savings (${savingsPct}%). Verified pricing as of ${report.catalog_verified_at}.`,
    openGraph: {
      title: `Offset Report: ${savingsPct}% savings on LLM costs`,
      description: `${formatCurrency(totals.baselineMonthly)}/mo → ${formatCurrency(totals.optimizedMonthly)}/mo. ${report.workload.length} workload(s) analyzed.`,
      type: "article",
      publishedTime: report.created_at,
      tags: ["llm", "cost-optimization", "ai", "meterline"],
    },
    twitter: {
      card: "summary_large_image",
      title: `Offset Report: ${savingsPct}% savings`,
      description: `${formatCurrency(totals.baselineMonthly)}/mo → ${formatCurrency(totals.optimizedMonthly)}/mo (${formatCurrency(totals.monthlySavings)}/mo saved)`,
    },
  };
}

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  // Validate UUID format
  if (!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    notFound();
  }

  const report = await getReport(id);

  if (!report) {
    notFound();
  }

  return <ReportClient report={report} />;
}