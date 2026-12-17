"use client";

/* eslint-disable react-hooks/set-state-in-effect */

import { useCallback, useLayoutEffect, useMemo, useState } from "react";
import Link from "next/link";
import { LineEditorCard } from "@/components/workload/line-editor-card";
import { Badge, Card } from "@/components/workload/field";
import {
  draftFromLine,
  newLineDraft,
  validateDraft,
  type LineDraft,
} from "@/components/workload/drafts";
import {
  createLocalStorageAdapter,
  loadWorkload,
  saveWorkload,
  clearWorkload,
} from "@/domain/workload/persistence";
import { workloadDocumentSchema, type WorkloadLine } from "@/domain/workload/schema";

function draftNumbers(draft: LineDraft): Partial<WorkloadLine> {
  const parse = (s: string): number | undefined => {
    const n = Number(s.trim().replace(",", "."));
    return Number.isFinite(n) ? n : undefined;
  };
  return {
    monthlyRequests: parse(draft.monthlyRequests),
    inputTokensPerRequest: parse(draft.inputTokensPerRequest),
    outputTokensPerRequest: parse(draft.outputTokensPerRequest),
    repeatedInputPrefixPct: parse(draft.repeatedInputPrefixPct),
    batchEligiblePct: parse(draft.batchEligiblePct),
  };
}

function bannerForStatus(status: ReturnType<typeof loadWorkload>): string | null {
  if (status.ok) return null;
  switch (status.reason) {
    case "corrupt-json":
      return "A saved workload was found but could not be read (it isn't valid stored data). You started with a fresh one-line draft.";
    case "unsupported-version":
      return "Saved data is from an unknown storage version. Review it in devtools if you need it.";
    case "empty":
      return null;
    case "invalid-document":
      return `Saved data failed validation: ${status.issues.slice(0, 2).join("; ")}. Started with a fresh draft.`;
  }
}

export default function WorkloadPage() {
  const [drafts, setDrafts] = useState<LineDraft[]>(() => [newLineDraft()]);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [loadBanner, setLoadBanner] = useState<string | null>(null);

  const storage = useMemo(() => createLocalStorageAdapter(), []);

  // This effect reads from localStorage synchronously on mount/initial render.
  // setState-in-effect is intentional: we must hydrate drafts from persistent
  // storage before the UI becomes interactive.
  useLayoutEffect(() => {
    const status = loadWorkload(storage);
    if (status.ok) {
      setDrafts(status.document.lines.map(draftFromLine));
    } else {
      setDrafts([newLineDraft()]);
      setLoadBanner(bannerForStatus(status));
    }
  }, [storage]);

  const patchDraft = useCallback((index: number, patch: Partial<LineDraft>) => {
    setDrafts((prev) => prev.map((d, i) => (i === index ? { ...d, ...patch } : d)));
    setSaveFailed(false);
  }, []);

  const addLine = useCallback(() => {
    setDrafts((prev) => {
      const last = prev[prev.length - 1];
      return [...prev, newLineDraft(last ? last.provider : undefined)];
    });
    setSaveFailed(false);
  }, []);

  const removeLine = useCallback((index: number) => {
    setDrafts((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  }, []);

  const clearAll = useCallback(() => {
    clearWorkload(storage);
    setDrafts([newLineDraft()]);
    setSavedAt(null);
    setSaveFailed(false);
    setLoadBanner("Saved data cleared. You are on a fresh one-line draft.");
  }, [storage]);

  const handleSave = useCallback(() => {
    const lines = drafts.map((d) => ({ ...d, ...draftNumbers(d) })) as WorkloadLine[];
    const document = { version: 1 as const, updatedAt: new Date().toISOString(), lines };
    const valid = workloadDocumentSchema.safeParse(document);
    if (!valid.success) {
      setSaveFailed(true);
      setSavedAt(null);
      return;
    }
    saveWorkload(storage, valid.data);
    setSaveFailed(false);
    setSavedAt(new Date().toLocaleTimeString());
  }, [drafts, storage]);

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
      <div className="flex flex-col gap-2">
        <p className="text-[13px] font-medium uppercase tracking-[0.14em] text-teal">
          Manual workload editor
        </p>
        <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
          Describe your LLM workload.
        </h1>
        <p className="max-w-2xl text-[15px] leading-relaxed text-ink-soft">
          One line per distinct workload — provider, model, volume, tokens, and how
          cache- or batch-friendly it is. Your draft is kept in this browser only and
          saved with a versioned format, so it survives reloads and never ships anywhere.
        </p>
      </div>

      {loadBanner && (
        <div
          role="status"
          className="mt-6 flex items-start gap-3 rounded-lg border border-amber/30 bg-amber-tint px-4 py-3 text-[14px] text-amber"
        >
          <Badge tone="amber">Heads up</Badge>
          <p className="pt-0.5">{loadBanner}</p>
        </div>
      )}

      <div className="mt-8 flex flex-col gap-5">
        {drafts.map((draft, i) => (
          <LineEditorCard
            key={draft.id}
            index={i}
            draft={draft}
            errors={validateDraft(draft)}
            canRemove={drafts.length > 1}
            onChange={(patch) => patchDraft(i, patch)}
            onRemove={() => removeLine(i)}
          />
        ))}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={addLine}
          className="rounded-md border border-dashed border-line-strong px-4 py-2.5 text-[14px] font-medium text-ink-soft transition-colors hover:border-teal hover:text-teal-deep"
        >
          + Add workload line
        </button>
        <div className="ml-auto flex items-center gap-3">
          {savedAt && !saveFailed && (
            <span className="font-mono text-[12px] tabular-nums text-teal-deep">
              Saved locally at {savedAt}
            </span>
          )}
          <button
            type="button"
            onClick={clearAll}
            className="rounded-md px-3 py-2 text-[13px] font-medium text-ink-faint transition-colors hover:bg-ink/5 hover:text-danger"
          >
            Clear saved data
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="rounded-md bg-teal px-5 py-2.5 text-[14px] font-semibold text-white shadow-sm transition-colors hover:bg-teal-deep"
          >
            Save draft
          </button>
        </div>
      </div>

      {saveFailed && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-[14px] text-danger"
        >
          One or more lines are incomplete or invalid — fix the highlighted fields above,
          then save again. The draft was not written.
        </div>
      )}

      <Card className="mt-10 p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[15px] font-semibold">Plain-English intake</h2>
            <p className="text-[13px] text-ink-soft">
              Describe the workload in a paragraph instead of filling fields. Unavailable
              in this build — planned for Phase 3, no AI connection is wired up yet.
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-line-strong px-3 py-1.5 text-[12px] font-semibold text-ink-faint">
            Coming in Phase 3
          </span>
        </div>
      </Card>

      <p className="mt-8 text-center text-[13px] text-ink-faint">
        Ready to price a workload?{" "}
        <Link href="/" className="font-medium text-teal-deep underline decoration-teal/40 underline-offset-2">
          Back to the overview
        </Link>
      </p>
    </div>
  );
}