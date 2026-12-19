"use client";

import { Card } from "@/components/workload/field";
import type { WorkloadTotals } from "./types";
import { fmtUsd } from "./format";

/**
 * Accessible savings breakdown: a horizontal stacked bar comparing current
 * vs optimized spend, with separate segments for model swap, caching, and batching.
 * The Meterline discount is shown as a separate strip beneath the bar.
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

  // Use the per-line aggregated breakdown if available
  const breakdown = totals.savingsBreakdown ?? { model: 0, routing: 0, cache: 0, batch: 0, residual: 0 };
  const modelSave = Math.max(0, breakdown.model);
  const routingSave = Math.max(0, breakdown.routing ?? 0);
  const cacheSave = Math.max(0, breakdown.cache);
  const batchSave = Math.max(0, breakdown.batch);
  const residual = breakdown.residual;

  // Verify reconciliation
  const totalBreakdown = modelSave + routingSave + cacheSave + batchSave + residual;
  const actualSavings = savings ?? 0;
  const reconciliationGap = actualSavings - totalBreakdown;

  const pctOpt = baseline > 0 ? Math.min(100, (optimized / baseline) * 100) : 0;
  const pctSave = Math.max(0, 100 - pctOpt);
  const pctModel = baseline > 0 ? Math.min(100, (modelSave / baseline) * 100) : 0;
  const pctRouting = baseline > 0 ? Math.min(100, (routingSave / baseline) * 100) : 0;
  const pctCache = baseline > 0 ? Math.min(100, (cacheSave / baseline) * 100) : 0;
  const pctBatch = baseline > 0 ? Math.min(100, (batchSave / baseline) * 100) : 0;

  return (
    <Card className="p-5">
      <h2 className="text-[15px] font-semibold">Where the savings come from</h2>

      {/* Provider-price savings bar (teal segments = model + cache + batch) */}
      <div
        role="img"
        aria-label={`Of ${fmtUsd(baseline)} current monthly spend, ${fmtUsd(
          optimized,
        )} (${pctOpt.toFixed(0)}%) remains. Provider-price savings: ${fmtUsd(
          savings,
        )} (${pctSave.toFixed(0)}%) — model swap ${fmtUsd(modelSave)}, routing ${fmtUsd(routingSave)}, caching ${fmtUsd(cacheSave)}, batching ${fmtUsd(batchSave)}.`}
        className="mt-4 flex h-8 w-full overflow-hidden rounded-full border border-line-strong bg-paper"
      >
        <div className="h-full bg-ink" style={{ width: `${pctOpt}%` }} aria-hidden="true" />
        {modelSave > 0 && (
          <div className="h-full bg-teal/80" style={{ width: `${pctModel}%` }} aria-hidden="true" />
        )}
        {routingSave > 0 && (
          <div className="h-full bg-teal-deep/75" style={{ width: `${pctRouting}%` }} aria-hidden="true" />
        )}
        {cacheSave > 0 && (
          <div className="h-full bg-teal" style={{ width: `${pctCache}%` }} aria-hidden="true" />
        )}
        {batchSave > 0 && (
          <div className="h-full bg-teal/60" style={{ width: `${pctBatch}%` }} aria-hidden="true" />
        )}
        {residual !== 0 && residual > 0 && (
          <div className="h-full bg-amber/50" style={{ width: `${Math.min(100, Math.max(0, (residual / baseline) * 100))}%` }} aria-hidden="true" />
        )}
      </div>

      {/* Legend with amounts */}
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[12px]">
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="h-3 w-3 rounded-sm bg-ink" />
          <span className="text-ink-soft">Spends the same</span>
          <span className="font-mono tabular-nums">{fmtUsd(optimized)}</span>
        </span>
        {modelSave > 0 && (
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="h-3 w-3 rounded-sm bg-teal/80" />
            <span className="text-ink-soft">Model swap</span>
            <span className="font-mono tabular-nums text-teal-deep">{fmtUsd(modelSave)}</span>
          </span>
        )}
        {routingSave > 0 && (
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="h-3 w-3 rounded-sm bg-teal-deep/75" />
            <span className="text-ink-soft">Routing</span>
            <span className="font-mono tabular-nums text-teal-deep">{fmtUsd(routingSave)}</span>
          </span>
        )}
        {cacheSave > 0 && (
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="h-3 w-3 rounded-sm bg-teal" />
            <span className="text-ink-soft">Caching</span>
            <span className="font-mono tabular-nums text-teal-deep">{fmtUsd(cacheSave)}</span>
          </span>
        )}
        {batchSave > 0 && (
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="h-3 w-3 rounded-sm bg-teal/60" />
            <span className="text-ink-soft">Batching</span>
            <span className="font-mono tabular-nums text-teal-deep">{fmtUsd(batchSave)}</span>
          </span>
        )}
        {residual !== 0 && residual > 0 && (
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="h-3 w-3 rounded-sm bg-amber/50" />
            <span className="text-ink-soft">Other / rounding</span>
            <span className="font-mono tabular-nums text-amber">{fmtUsd(residual)}</span>
          </span>
        )}
      </div>

      {/* Reconciliation note if there's a gap */}
      {Math.abs(reconciliationGap) > 0.01 && (
        <p className="mt-2 text-[11px] text-ink-faint">
          Note: breakdown sums to ${fmtUsd(totalBreakdown)} vs headline ${fmtUsd(actualSavings)} (gap ${fmtUsd(reconciliationGap)}).
        </p>
      )}

      {/* Simulated Meterline committed-capacity discount — hypothetical,
          applied on top of the optimized spend, so it gets its own strip
          and never mixes with the provider-price baseline. */}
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
                  ? Math.max(0, 100 - (totals.meterlineMonthly! / baseline) * 100)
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
          {modelSave > 0 && (
            <tr className="border-b border-line/60">
              <td className="py-2 pl-6">└ Model swap</td>
              <td className="py-2 text-right text-teal-deep">{fmtUsd(modelSave)}</td>
            </tr>
          )}
          {routingSave > 0 && (
            <tr className="border-b border-line/60">
              <td className="py-2 pl-6">└ Routing</td>
              <td className="py-2 text-right text-teal-deep">{fmtUsd(routingSave)}</td>
            </tr>
          )}
          {cacheSave > 0 && (
            <tr className="border-b border-line/60">
              <td className="py-2 pl-6">└ Caching</td>
              <td className="py-2 text-right text-teal-deep">{fmtUsd(cacheSave)}</td>
            </tr>
          )}
          {batchSave > 0 && (
            <tr className="border-b border-line/60">
              <td className="py-2 pl-6">└ Batching</td>
              <td className="py-2 text-right text-teal-deep">{fmtUsd(batchSave)}</td>
            </tr>
          )}
          {residual !== 0 && residual > 0 && (
            <tr className="border-b border-line/60">
              <td className="py-2 pl-6">└ Other / rounding</td>
              <td className="py-2 text-right text-amber">{fmtUsd(residual)}</td>
            </tr>
          )}
          <tr>
            <td className="py-2">With simulated Meterline committed-capacity discount</td>
            <td className="py-2 text-right text-amber">{fmtUsd(totals.meterlineMonthly)}</td>
          </tr>
        </tbody>
      </table>
    </Card>
  );
}
