"use client";

import { Badge, Card } from "@/components/workload/field";
import type { LineAnalysis } from "./types";
import { fmtUsd } from "./format";
import { TASK_TYPE_LABELS, QUALITY_LABELS } from "@/domain/workload/schema";

export function LineCard({ index, la }: { index: number; la: LineAnalysis }) {
  const { line, scenarios } = la;
  const swap = scenarios.find((s) => s.kind === "swap");
  const stay = scenarios.find((s) => s.kind === "stay");

  if (la.unpriced) {
    return (
      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[13px] tabular-nums text-ink-faint">
            Line {String(index + 1).padStart(2, "0")}
          </span>
          <span className="text-[14px] font-semibold">{line.model}</span>
          <Badge tone="amber">Cannot price</Badge>
        </div>
        <ul className="mt-3 list-inside list-disc text-[13px] leading-relaxed text-ink-soft">
          {la.reasons.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
      </Card>
    );
  }

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[13px] tabular-nums text-ink-faint">
          Line {String(index + 1).padStart(2, "0")}
        </span>
        <span className="text-[14px] font-semibold">
          {la.currentModel?.displayName ?? line.model}
        </span>
        <Badge tone="neutral">{TASK_TYPE_LABELS[line.taskType]}</Badge>
        <Badge tone="neutral">{QUALITY_LABELS[line.qualityRequirement]}</Badge>
        {la.alreadyOptimal && <Badge tone="teal">Already optimal</Badge>}
      </div>

      <p className="mt-3 text-[13px] leading-relaxed text-ink-soft">
        {line.monthlyRequests.toLocaleString()} requests / month ·{" "}
        {line.inputTokensPerRequest.toLocaleString()} in ·{" "}
        {line.outputTokensPerRequest.toLocaleString()} out
        {line.repeatedInputPrefixPct > 0 &&
          ` · ${line.repeatedInputPrefixPct}% repeated prefix`}
        {line.batchEligiblePct > 0 && ` · ${line.batchEligiblePct}% batch-eligible`}
      </p>

      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="rounded-lg bg-paper p-3">
          <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-ink-faint">Now / month</p>
          <p className="mt-1 font-mono text-[17px] font-semibold tabular-nums">{fmtUsd(la.baselineMonthly)}</p>
        </div>
        <div className="rounded-lg bg-teal-tint p-3">
          <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-teal-deep">Optimized / month</p>
          <p className="mt-1 font-mono text-[17px] font-semibold tabular-nums text-teal-deep">
            {fmtUsd(la.optimizedMonthly)}
          </p>
        </div>
        <div className="rounded-lg bg-paper p-3">
          <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-ink-faint">You could save</p>
          <p className="mt-1 font-mono text-[17px] font-semibold tabular-nums text-teal-deep">
            {la.monthlySavings !== null && la.monthlySavings > 0 ? fmtUsd(la.monthlySavings) : fmtUsd(0)}
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-1.5">
        <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-ink-faint">Why</p>
        {la.reasons.map((r, i) => (
          <p key={i} className="flex items-start gap-2 text-[13px] leading-snug text-ink-soft">
            <span aria-hidden="true" className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-teal" />
            {r}
          </p>
        ))}
      </div>

      {la.topOptions.length > 0 && (
        <div className="mt-4 flex flex-col gap-1.5">
          <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-ink-faint">
            Top eligible model options
          </p>
          <ol className="flex flex-col gap-1.5">
            {la.topOptions.map((c, i) => {
              const isCurrent = c.model.modelId === line.model;
              const delta =
                c.standardMonthly !== null && la.baselineMonthly !== null
                  ? la.baselineMonthly - c.standardMonthly
                  : null;
              const tradeoffs: string[] = [];
              if (isCurrent) {
                tradeoffs.push("Current model — zero migration effort.");
              } else {
                tradeoffs.push(
                  `Requires prompt/output evaluation before switching (${c.model.tier} tier).`,
                );
              }
              if (c.model.availability === "preview") {
                tradeoffs.push("Preview model — pricing/stability may change.");
              }
              if (c.model.batch) {
                tradeoffs.push("Batch pricing published.");
              } else {
                tradeoffs.push("No published batch discount.");
              }
              if (c.model.cache) {
                tradeoffs.push("Prompt caching published.");
              } else {
                tradeoffs.push("No published prompt-cache rate.");
              }
              return (
                <li
                  key={c.model.modelId}
                  className="flex flex-col gap-1 rounded-md border border-line bg-paper px-3 py-2 text-[13px]"
                >
                  <div className="flex flex-wrap items-baseline gap-x-3">
                    <span className="font-mono text-[12px] text-ink-faint">{i + 1}</span>
                    <span className="font-medium">{c.model.displayName}</span>
                    <Badge tone="neutral">{c.model.tier}</Badge>
                    <span className="ml-auto font-mono tabular-nums text-ink-soft">
                      {c.standardMonthly !== null
                        ? `${fmtUsd(c.standardMonthly)} / mo`
                        : "price not published"}
                      {delta !== null && delta > 0.01 && (
                        <span className="ml-2 text-teal-deep">(save {fmtUsd(delta)})</span>
                      )}
                    </span>
                  </div>
                  <p className="text-[12px] leading-snug text-ink-faint">
                    {tradeoffs.join(" · ")}
                  </p>
                </li>
              );
            })}
          </ol>
          {la.topOptions.length < 3 && (
            <p className="text-[12px] text-ink-faint">
              Only {la.topOptions.length} compatible{" "}
              {la.topOptions.length === 1 ? "model meets" : "models meet"} the{" "}
              {QUALITY_LABELS[line.qualityRequirement].toLowerCase()} floor and published-price requirements for{" "}
              {TASK_TYPE_LABELS[line.taskType].toLowerCase()}.
            </p>
          )}
        </div>
      )}

      {(swap || stay) && (
        <details className="mt-4 rounded-md border border-line bg-paper px-3 py-2">
          <summary className="cursor-pointer text-[13px] font-medium text-ink-soft hover:text-teal-deep">
            Compare scenarios for this line
          </summary>
          <ul className="mt-2 flex flex-col gap-1">
            {[stay, swap, ...scenarios.filter((s) => s.kind === "routing" || s.kind === "cache" || s.kind === "batch")].map(
              (s, i) =>
                s ? (
                  <li key={`${s.kind}-${i}`} className="text-[13px] tabular-nums text-ink-soft">
                    <span className="font-medium text-ink">{s.label}</span> — {fmtUsd(s.monthlyCost)}
                    {s.savingsVsStay !== null && s.savingsVsStay > 0 && (
                      <span className="ml-2 text-teal-deep">(−{fmtUsd(s.savingsVsStay)})</span>
                    )}
                  </li>
                ) : null,
            )}
          </ul>
        </details>
      )}
    </Card>
  );
}
