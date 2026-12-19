"use client";

/* eslint-disable react-hooks/set-state-in-effect */

import Link from "next/link";
import { useLayoutEffect, useMemo, useState } from "react";
import { Badge, Card } from "@/components/workload/field";
import { SummaryTiles } from "@/components/results/summary-tiles";
import { LineCard } from "@/components/results/line-card";
import { BreakdownBar } from "@/components/results/breakdown-bar";
import { AssumptionsPanel } from "@/components/results/assumptions";
import { ShareAndConvert } from "@/components/results/share-and-convert";
import {
  loadPriority,
  createLocalStorageAdapter,
} from "@/domain/workload/persistence";
import { coerceDraftsToLines } from "@/domain/workload/drafts-schema";
import { analyzeWorkload } from "@/domain/cost/engine";
import { CATALOG } from "@/domain/pricing";
import type { WorkloadLine } from "@/domain/workload/schema";

type State =
  | { phase: "loading" }
  | { phase: "empty" }
  | { phase: "invalid"; issues: string[] }
  | {
      phase: "ready";
      lines: WorkloadLine[];
      analysis: ReturnType<typeof analyzeWorkload>;
      catalogVersion: string;
      catalogVerifiedAt: string;
      generatedAt: string;
    };

export default function ResultsPage() {
  const storage = useMemo(() => createLocalStorageAdapter(), []);
  const [state, setState] = useState<State>({ phase: "loading" });

  useLayoutEffect(() => {
    // The same priority rule as the editor: a newer autosave beats an older
    // explicit save, so results always reflect the freshest workload.
    const p = loadPriority(storage);

    let lines: WorkloadLine[] | null = null;
    if (p.source === "document" && p.document.ok) {
      lines = p.document.document.lines;
    } else if (p.source === "drafts" && p.drafts.ok) {
      const coerced = coerceDraftsToLines(p.drafts.document.lines);
      if (!coerced.ok) {
        setState({ phase: "invalid", issues: coerced.issues });
        return;
      }
      lines = coerced.lines;
    }

    if (lines === null || lines.length === 0) {
      setState({ phase: "empty" });
      return;
    }

    const analysis = analyzeWorkload(lines);
    setState({
      phase: "ready",
      lines,
      analysis,
      catalogVersion: CATALOG.meta.version,
      catalogVerifiedAt: CATALOG.meta.verifiedAt,
      generatedAt: new Date().toISOString(),
    });
  }, [storage]);

  if (state.phase === "loading") {
    return <div className="mx-auto max-w-6xl px-5 py-14 text-[14px] text-ink-faint" aria-busy="true">Reading your workload…</div>;
  }

  if (state.phase === "empty") {
    return (
      <div className="mx-auto w-full max-w-3xl px-5 py-14 sm:px-8">
        <EmptyState
          title="No workload yet"
          body="Describe at least one workload line — provider, model, volume, tokens — and the analysis will appear here. Nothing you enter is required except that; no email or account needed."
        />
      </div>
    );
  }

  if (state.phase === "invalid") {
    return (
      <div className="mx-auto w-full max-w-3xl px-5 py-14 sm:px-8">
        <Card className="p-6">
          <h1 className="text-[17px] font-semibold">Your saved draft is not complete yet</h1>
          <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">
            These fields need values before the cost engine can run:
          </p>
          <ul className="mt-3 list-inside list-disc space-y-1 text-[13px] text-danger">
            {state.issues.slice(0, 8).map((i, k) => (
              <li key={k}>{i}</li>
            ))}
            {state.issues.length > 8 && (
              <li>…and {state.issues.length - 8} more</li>
            )}
          </ul>
          <Link
            href="/workload"
            className="mt-5 inline-block rounded-md bg-teal px-4 py-2.5 text-[14px] font-semibold text-white transition-colors hover:bg-teal-deep"
          >
            Finish the workload editor
          </Link>
        </Card>
      </div>
    );
  }

  // phase === "ready" (narrowed by elimination)
  const lines = state.lines;
  const analysis = state.analysis;

  // Aggregate savings breakdown across all lines
  const aggregatedBreakdown = analysis.lines.reduce(
    (acc, la) => {
      if (la.savingsBreakdown) {
        acc.model += la.savingsBreakdown.model;
        acc.routing += la.savingsBreakdown.routing;
        acc.cache += la.savingsBreakdown.cache;
        acc.batch += la.savingsBreakdown.batch;
        acc.residual += la.savingsBreakdown.residual;
      }
      return acc;
    },
    { model: 0, routing: 0, cache: 0, batch: 0, residual: 0 },
  );

  // Extend the totals with the aggregated breakdown for the breakdown bar
  const totalsWithBreakdown = {
    ...analysis.totals,
    savingsBreakdown: aggregatedBreakdown,
  };

  const allZeroUsage = lines.every((l) => l.monthlyRequests === 0);
  const noSavings =
    analysis.totals.monthlySavings !== null && analysis.totals.monthlySavings <= 0;

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
      <div className="flex flex-col gap-2">
        <p className="text-[13px] font-medium uppercase tracking-[0.14em] text-teal">
          Workload analysis
        </p>
        <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
          Where your LLM spend can move.
        </h1>
        <p className="max-w-2xl text-[15px] leading-relaxed text-ink-soft">
          Computed against catalog v{state.catalogVersion} (verified{" "}
          {state.catalogVerifiedAt}). Every figure below is
          reproducible — same input, same numbers.
        </p>
      </div>

      {allZeroUsage && (
        <div role="status" className="mt-6 rounded-lg border border-amber/30 bg-amber-tint px-4 py-3 text-[14px] text-amber">
          All lines have 0 monthly requests — spend and savings are $0.00. This is a
          valid, empty-bill result, not an error.
        </div>
      )}
      {noSavings && !allZeroUsage && (
        <div role="status" className="mt-6 rounded-lg border border-line bg-paper-raised px-4 py-3 text-[14px] text-ink-soft">
          Your workload is already at the cheapest the verified catalog can recommend —
          the no-change scenario is retained for every line.
        </div>
      )}

      <div className="mt-8">
        <SummaryTiles totals={analysis.totals} linesCount={lines.length} />
      </div>

      <div className="mt-8">
        <BreakdownBar totals={totalsWithBreakdown} />
      </div>

      <h2 className="mt-12 text-[13px] font-semibold uppercase tracking-[0.14em] text-ink-faint">
        Per-workload recommendations
      </h2>
      <div className="mt-4 flex flex-col gap-5">
        {analysis.lines.map((la, i) => (
          <LineCard key={la.line.id} index={i} la={la} />
        ))}
      </div>

      <ShareAndConvert
        lines={lines}
        monthlySavings={analysis.totals.monthlySavings}
        catalogVersion={state.catalogVersion}
        catalogVerifiedAt={state.catalogVerifiedAt}
      />

      <div className="mt-12">
        <AssumptionsPanel payload={{ ...state, lines }} />
      </div>

      <p className="mt-8 text-center text-[13px] text-ink-faint">
        <Link href="/workload" className="font-medium text-teal-deep underline decoration-teal/40 underline-offset-2">
          Edit the workload
        </Link>{" "}
        ·{" "}
        <Link href="/" className="font-medium text-teal-deep underline decoration-teal/40 underline-offset-2">
          Back to overview
        </Link>
      </p>
    </div>
  );
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed border-line-strong bg-paper-raised px-6 py-16 text-center">
      <Badge tone="neutral">{title}</Badge>
      <p className="max-w-md text-[15px] leading-relaxed text-ink-soft">{body}</p>
      <Link
        href="/workload"
        className="rounded-md bg-teal px-5 py-2.5 text-[14px] font-semibold text-white shadow-sm transition-colors hover:bg-teal-deep"
      >
        Open the workload editor
      </Link>
    </div>
  );
}
