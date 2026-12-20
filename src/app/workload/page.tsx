"use client";

/* eslint-disable react-hooks/set-state-in-effect */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LineEditorCard } from "@/components/workload/line-editor-card";
import { Badge } from "@/components/workload/field";
import { AiIntake } from "@/components/workload/ai-intake";
import {
  draftFromLine,
  newLineDraft,
  validateDraft,
  type LineDraft,
} from "@/components/workload/drafts";
import {
  clearWorkload,
  createLocalStorageAdapter,
  loadPriority,
  saveDocument,
  saveDrafts,
} from "@/domain/workload/persistence";
import { coerceDraftsToLines } from "@/domain/workload/drafts-schema";

type Notice =
  | { kind: "warning"; text: string }
  | { kind: "error"; text: string }
  | null;

export default function WorkloadPage() {
  const router = useRouter();
  // Hydration is synchronous in a layout effect; until it finishes the editor
  // renders nothing (empty state), so an initial draft can never overwrite
  // stored state.
  const [drafts, setDrafts] = useState<LineDraft[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [saveIssues, setSaveIssues] = useState<string[] | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [autosaveFailed, setAutosaveFailed] = useState(false);

  const storage = useMemo(() => createLocalStorageAdapter(), []);
  const hydratedRef = useRef(false);

  useLayoutEffect(() => {
    // A newer autosave always takes precedence over an older explicit save;
    // when the draft is not newer, the last explicit save wins. Corrupt or
    // invalid stored values are reported and left untouched — the next
    // autosave is gated on this effect finishing, so it cannot overwrite
    // them while the UI claims to have preserved them.
    const priority = loadPriority(storage);

    if (priority.source === "document") {
      setDrafts(priority.document.ok ? priority.document.document.lines.map(draftFromLine) : [newLineDraft()]);
    } else if (priority.source === "drafts") {
      setDrafts(priority.drafts.ok ? priority.drafts.document.lines : [newLineDraft()]);
    } else {
      setDrafts([newLineDraft()]);
    }

    setHydrated(true);
    hydratedRef.current = true;

    const draftsIssue = priority.drafts.ok ? null : (priority.drafts as { reason: string }).reason;
    if (draftsIssue === "corrupt") {
      setNotice({
        kind: "warning",
        text: "A saved draft could not be read (it is not valid stored data). It was left untouched; your next change will replace it with a fresh autosave.",
      });
    } else if (draftsIssue === "invalid") {
      const issues = ((priority.drafts as { issues?: string[] }).issues ?? []).slice(0, 2).join("; ");
      setNotice({
        kind: "warning",
        text: `The saved draft failed validation${issues ? `: ${issues}` : ""}. It was left untouched; your next change will replace it.`,
      });
    } else if (draftsIssue === "unsupported-version") {
      setNotice({
        kind: "warning",
        text: "Saved data is from an unknown storage version and was not loaded.",
      });
    }
  }, [storage]);

  // Auto-persist the in-progress draft (including partially completed forms).
  // Skipped until hydration finishes so we never clobber stored state on mount;
  // when the write itself fails (quota, disabled storage) the failure is shown
  // instead of a silent "saved" confirmation.
  useEffect(() => {
    if (!hydratedRef.current || drafts.length === 0) return;
    const ok = saveDrafts(storage, { version: 1, lines: drafts });
    setAutosaveFailed(!ok);
    if (ok) setNotice(null);
  }, [drafts, storage]);

  const patchDraft = useCallback((index: number, patch: Partial<LineDraft>) => {
    setDrafts((prev) => prev.map((d, i) => (i === index ? { ...d, ...patch } : d)));
    setSaveIssues(null);
  }, []);

  const addLine = useCallback(() => {
    setDrafts((prev) => {
      const last = prev[prev.length - 1];
      const ids = new Set(prev.map((d) => d.id));
      return [...prev, newLineDraft(last ? last.provider : undefined, ids)];
    });
    setSaveIssues(null);
  }, []);

  const removeLine = useCallback((index: number) => {
    setDrafts((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  }, []);

  const clearAll = useCallback(() => {
    const ok = clearWorkload(storage);
    setDrafts([newLineDraft()]);
    setSavedAt(null);
    setSaveIssues(null);
    if (ok) {
      setNotice({ kind: "warning", text: "Saved data cleared. You are on a fresh one-line draft." });
    } else {
      setNotice({
        kind: "error",
        text: "Could not clear saved data — browser storage is unavailable. No confirmation is shown.",
      });
    }
  }, [storage]);

  const handleSave = useCallback(() => {
    const coerced = coerceDraftsToLines(drafts);
    if (!coerced.ok) {
      setSaveIssues(coerced.issues);
      setSavedAt(null);
      return;
    }
    const document = {
      version: 1 as const,
      updatedAt: new Date().toISOString(),
      lines: coerced.lines,
    };
    const ok = saveDocument(storage, document);
    setSaveIssues(null);
    if (ok) {
      setSavedAt(new Date().toLocaleTimeString());
      setAutosaveFailed(false);
    } else {
      setSavedAt(null);
      setNotice({
        kind: "error",
        text: "The browser refused the write (storage unavailable or full), so this draft was not persisted.",
      });
    }
  }, [drafts, storage]);

  const handleAnalyze = useCallback(() => {
    const coerced = coerceDraftsToLines(drafts);
    if (!coerced.ok) {
      setSaveIssues(coerced.issues);
      return;
    }
    const document = {
      version: 1 as const,
      updatedAt: new Date().toISOString(),
      lines: coerced.lines,
    };
    const ok = saveDocument(storage, document);
    setSaveIssues(null);
    if (ok) setSavedAt(new Date().toLocaleTimeString());
    // The results page reads the freshest state from storage, so a
    // successful save means it will show exactly what was just validated.
    // On a refused write the user stays on the editor with the error
    // notice — results are never shown from stale storage.
    if (ok) router.push("/results");
    else {
      setNotice({
        kind: "error",
        text: "The browser refused the write, so this draft was not persisted. Results need a saved workload — analyze again once storage is available.",
      });
    }
  }, [drafts, storage, router]);

  if (!hydrated) return null;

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
          cache- or batch-friendly it is. Manual drafts are stored in this browser, so
          they can survive reloads. Optional AI intake sends your description to Groq;
          creating a shared report or submitting contact details sends data to our server.
        </p>
      </div>

      {autosaveFailed && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-3 rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-[14px] text-danger"
        >
          <Badge tone="neutral">Storage</Badge>
          <p className="pt-0.5">
            The autosave write was refused by the browser (storage unavailable or full).
            Your changes are in this session but <strong>not preserved for the next visit</strong> —
            saved data from before was left untouched.
          </p>
        </div>
      )}
      {notice && (
        <div
          role={notice.kind === "error" ? "alert" : "status"}
          className={
            notice.kind === "error"
              ? "mt-6 flex items-start gap-3 rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-[14px] text-danger"
              : "mt-6 flex items-start gap-3 rounded-lg border border-amber/30 bg-amber-tint px-4 py-3 text-[14px] text-amber"
          }
        >
          <Badge tone={notice.kind === "error" ? "neutral" : "amber"}>
            {notice.kind === "error" ? "Note" : "Heads up"}
          </Badge>
          <p className="pt-0.5">{notice.text}</p>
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
          {savedAt && !saveIssues && (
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
            className="rounded-md border border-teal px-4 py-2.5 text-[14px] font-semibold text-teal-deep transition-colors hover:bg-teal-tint"
          >
            Save draft
          </button>
          <button
            type="button"
            onClick={handleAnalyze}
            className="rounded-md bg-teal px-5 py-2.5 text-[14px] font-semibold text-white shadow-sm transition-colors hover:bg-teal-deep"
          >
            Analyze →
          </button>
        </div>
      </div>

      {saveIssues && saveIssues.length > 0 && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-[14px] text-danger"
        >
          <p className="font-medium">One or more lines are incomplete or invalid — the draft was not written.</p>
          <ul className="mt-1 list-inside list-disc text-[13px]">
            {saveIssues.slice(0, 4).map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
            {saveIssues.length > 4 && <li>…and {saveIssues.length - 4} more</li>}
          </ul>
        </div>
      )}

      <AiIntake
        onExtracted={(lines) => {
          const convertedLines = lines.map((l) => {
            const id = l.id || crypto.randomUUID();
            // Validate and cast provider to the proper union type
            const validProviders = ["openai", "anthropic", "google", "mistral", "deepseek", "groq", "together"] as const;
            const provider = (l.provider && validProviders.includes(l.provider))
              ? l.provider as "openai" | "anthropic" | "google" | "mistral" | "deepseek" | "groq" | "together"
              : "openai";
            return {
              id: l.id || crypto.randomUUID(),
              provider,
              model: l.model || "",
              // ExtractedLine has numbers, LineDraft expects strings
              monthlyRequests: l.monthlyRequests !== null ? String(l.monthlyRequests) : "",
              inputTokensPerRequest: l.inputTokensPerRequest !== null ? String(l.inputTokensPerRequest) : "",
              outputTokensPerRequest: l.outputTokensPerRequest !== null ? String(l.outputTokensPerRequest) : "",
              taskType: l.taskType || "chat",
              qualityRequirement: l.qualityRequirement || "good_enough",
              repeatedInputPrefixPct: l.repeatedInputPrefixPct !== null ? String(l.repeatedInputPrefixPct) : "",
              batchEligiblePct: l.batchEligiblePct !== null ? String(l.batchEligiblePct) : "",
            };
          });
          // Don't coerce to numbers - keep as strings for the draft state
          setDrafts(convertedLines);
        }}
      />

      <p className="mt-8 text-center text-[13px] text-ink-faint">
        Ready to price a workload?{" "}
        <Link href="/" className="font-medium text-teal-deep underline decoration-teal/40 underline-offset-2">
          Back to the overview
        </Link>
      </p>
    </div>
  );
}
