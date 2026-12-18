"use client";

import { Card } from "@/components/workload/field";
import type { WorkloadTotals } from "./types";

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});

function money(v: number | null, dashOnNull = true): string {
  if (v === null) return dashOnNull ? "—" : "—";
  return usd.format(v);
}

export function SummaryTiles({ totals, linesCount }: { totals: WorkloadTotals; linesCount: number }) {
  const hasPriced = totals.baselineMonthly !== null;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Card className="p-5">
        <p className="text-[12px] font-medium uppercase tracking-[0.12em] text-ink-faint">
          Current monthly spend
        </p>
        <p className="mt-2 font-mono text-[28px] font-semibold tabular-nums text-ink">
          {money(totals.baselineMonthly)}
        </p>
        <p className="mt-1 text-[12px] text-ink-faint">
          {linesCount} workload line{linesCount === 1 ? "" : "s"}, standard rates
        </p>
      </Card>
      <Card className="p-5">
        <p className="text-[12px] font-medium uppercase tracking-[0.12em] text-ink-faint">
          Optimized monthly spend
        </p>
        <p className="mt-2 font-mono text-[28px] font-semibold tabular-nums text-teal-deep">
          {money(totals.optimizedMonthly)}
        </p>
        <p className="mt-1 text-[12px] text-ink-faint">
          best non-double-counted model + caching + batching
        </p>
      </Card>
      <Card className="p-5">
        <p className="text-[12px] font-medium uppercase tracking-[0.12em] text-ink-faint">
          Potential savings
        </p>
        <p className="mt-2 font-mono text-[28px] font-semibold tabular-nums text-teal-deep">
          {hasPriced ? money(totals.monthlySavings) : "—"}
        </p>
        <p className="mt-1 text-[12px] text-ink-faint">
          {hasPriced ? `≈ ${money(totals.annualSavings)} / year` : "cannot be priced"}
        </p>
      </Card>
      <Card className="border-dashed p-5">
        <p className="text-[12px] font-medium uppercase tracking-[0.12em] text-ink-faint">
          Meterline committed capacity (simulated)
        </p>
        <p className="mt-2 font-mono text-[28px] font-semibold tabular-nums text-amber">
          {money(totals.meterlineSavingsMonthly)}
        </p>
        <p className="mt-1 text-[12px] text-ink-faint">
          additional, hypothetical — see assumptions
        </p>
      </Card>
    </div>
  );
}
