"use client";

import { Card } from "@/components/workload/field";
import type { WorkloadTotals } from "./types";
import { fmtUsd } from "./format";

/**
 * Accessible savings breakdown: a horizontal stacked bar comparing current
 * vs optimized spend (segments sum to the baseline, so nothing is counted
 * twice), with the simulated Meterline discount shown as a separate strip
 * beneath the bar — it is a further hypothetical reduction on top of
 * optimized spend, not part of the provider-price baseline.
 */
export function BreakdownBar({ totals }: { totals: WorkloadTotals }) {
  const baseline = totals.baselineMonthly;
  const optimized = totals.optimizedMonthly;
  const savings = totals.monthlySavings;

  if (baseline === null || optimized === null) {
    return (
      <Card className="p-5">
        <h2 className="text-[15px] font-semibold">Savings breakdown</h2>
        <p className="mt-2 text-[13px] text-ink-soft">
          At least one workload line could not be priced, so a total breakdown is not
          available. See each line card for what was and was not computable.
        </p>
      </Card>
    );
  }

  const pctOpt = baseline > 0 ? Math.min(100, (optimized / baseline) * 100) : 0;
  const pctSave = Math.max(0, 100 - pctOpt);

  return (
    <Card className="p-5">
      <h2 className="text-[15px] font-semibold">Where the savings come from</h2>

      <div
        role="img"
        aria-label={`Of ${fmtUsd(baseline)} current monthly spend, ${fmtUsd(
          optimized,
        )} (${pctOpt.toFixed(0)}%) remains under the optimized plan, saving ${fmtUsd(
          savings,
        )} (${pctSave.toFixed(0)}%) at provider prices.`}
        className="mt-4 flex h-8 w-full overflow-hidden rounded-full border border-line-strong bg-paper"
      >
        <div className="h-full bg-ink" style={{ width: `${pctOpt}%` }} aria-hidden="true" />
        <div className="h-full bg-teal" style={{ width: `${pctSave}%` }} aria-hidden="true" />
      </div>

      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[12px]">
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="h-3 w-3 rounded-sm bg-ink" />
          <span className="text-ink-soft">Spends the same</span>
          <span className="font-mono tabular-nums">{fmtUsd(optimized)}</span>
        </span>
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="h-3 w-3 rounded-sm bg-teal" />
          <span className="text-ink-soft">Saveable at provider prices (models, caching, batch)</span>
          <span className="font-mono tabular-nums text-teal-deep">{fmtUsd(savings)}</span>
        </span>
      </div>

      {/* Simulated Meterline committed-capacity discount — hypothetical,
          applied on top of the optimized spend, so it gets its own strip
          and never mixes with the baseline reconciliation above. */}
      {totals.meterlineSavingsMonthly !== null && totals.meterlineMonthly !== null && (
        <div
          role="img"
          aria-label={`If the simulated Meterline 20 percent committed-capacity discount applied to all optimized spend, monthly cost would fall further to ${fmtUsd(
            totals.meterlineMonthly,
          )}, an additional ${fmtUsd(totals.meterlineSavingsMonthly)} per month.`}
          className="mt-4 flex h-4 w-full overflow-hidden rounded-full border border-amber/30 bg-amber-tint"
        >
          <div
            className="h-full bg-amber"
            style={{
              width: `${
                baseline > 0
                  ? Math.max(0, 100 - (totals.meterlineMonthly / baseline) * 100)
                  : 0
              }%`,
            }}
            aria-hidden="true"
          />
        </div>
      )}
      {totals.meterlineSavingsMonthly !== null && (
        <p className="mt-2 text-[12px] text-ink-soft">
          <span aria-hidden="true" className="mr-2 inline-block h-2.5 w-2.5 rounded-sm bg-amber align-middle" />
          Additional Meterline committed-capacity discount (simulated):{" "}
          <span className="font-mono tabular-nums text-amber">{fmtUsd(totals.meterlineSavingsMonthly)}</span>{" "}
          per month, {fmtUsd(totals.meterlineMonthly)} total. Hypothetical — see the
          assumptions below before relying on it.
        </p>
      )}

      <table className="mt-5 w-full border-collapse text-[13px] tabular-nums">
        <caption className="sr-only">Savings breakdown by category</caption>
        <thead>
          <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-ink-faint">
            <th scope="col" className="py-2 pr-4 font-semibold">Category</th>
            <th scope="col" className="py-2 text-right font-semibold">Monthly</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-line/60">
            <td className="py-2">Current spend (provider list prices)</td>
            <td className="py-2 text-right">{fmtUsd(baseline)}</td>
          </tr>
          <tr className="border-b border-line/60">
            <td className="py-2">Optimized spend (provider prices, no Meterline discount)</td>
            <td className="py-2 text-right font-medium text-teal-deep">{fmtUsd(optimized)}</td>
          </tr>
          <tr className="border-b border-line/60">
            <td className="py-2">
              Potential savings — <span className="text-ink-faint">current − optimized</span>
            </td>
            <td className="py-2 text-right font-medium text-teal-deep">{fmtUsd(savings)}</td>
          </tr>
          <tr>
            <td className="py-2">With simulated Meterline committed-capacity discount</td>
            <td className="py-2 text-right text-amber">{fmtUsd(totals.meterlineMonthly)}</td>
          </tr>
        </tbody>
      </table>
    </Card>
  );
}
