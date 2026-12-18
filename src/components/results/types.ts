import type { LineAnalysis } from "@/domain/cost/engine";
import type { WorkloadLine } from "@/domain/workload/schema";

export type { LineAnalysis };

export interface WorkloadTotals {
  baselineMonthly: number | null;
  optimizedMonthly: number | null;
  monthlySavings: number | null;
  annualSavings: number | null;
  meterlineMonthly: number | null;
  meterlineSavingsMonthly: number | null;
}

export interface ResultsPayload {
  lines: WorkloadLine[];
  analysis: { lines: LineAnalysis[]; totals: WorkloadTotals };
  generatedAt: string;
  /** The verified catalog version the numbers were computed against. */
  catalogVersion: string;
  catalogVerifiedAt: string;
}
