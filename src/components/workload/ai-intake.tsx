"use client";

import { useState, useCallback } from "react";
import { Badge, Card } from "./field";
import { getUnknownFields } from "@/lib/ai/validation";

interface ProvenanceField {
  provider: "explicit" | "inferred" | "unknown";
  model: "explicit" | "inferred" | "unknown";
  monthlyRequests: "explicit" | "inferred" | "unknown";
  inputTokensPerRequest: "explicit" | "inferred" | "unknown";
  outputTokensPerRequest: "explicit" | "inferred" | "unknown";
  taskType: "explicit" | "inferred" | "unknown";
  qualityRequirement: "explicit" | "inferred" | "unknown";
  repeatedInputPrefixPct: "explicit" | "inferred" | "unknown";
  batchEligiblePct: "explicit" | "inferred" | "unknown";
}

interface ExtractedLine {
  id: string;
  provider: "openai" | "anthropic" | "google" | "mistral" | "deepseek" | "groq" | "together" | null;
  model: string | null;
  monthlyRequests: number | null;
  inputTokensPerRequest: number | null;
  outputTokensPerRequest: number | null;
  taskType: "chat" | "classification_extraction" | "summarisation" | "code_generation" | "rag_qa" | "agentic_multi_step" | null;
  qualityRequirement: "frontier_only" | "good_enough" | "cheapest_that_works" | null;
  repeatedInputPrefixPct: number | null;
  batchEligiblePct: number | null;
  provenance: ProvenanceField;
  source: "explicit" | "inferred" | "unknown"; // Legacy field for backward compat
}

interface ExtractionResult {
  workloads: ExtractedLine[];
  errors: string[];
  warnings: string[];
  meta: {
    model: string;
    completionTokens: number;
    promptTokens: number;
    truncated: boolean;
  };
}

interface AiIntakeProps {
  onExtracted: (lines: ExtractedLine[]) => void;
  disabled?: boolean;
}

const EXAMPLE_DESCRIPTION = `We run a customer support chatbot using GPT-4o.
Monthly volume: ~150,000 requests. Average 1,200 input tokens and 400 output tokens per request.
The system prompt and few-shot examples are the same across all requests (about 60% of input is repeated).
Roughly 25% of requests can wait up to 24 hours for batch processing.
Quality requirement: good enough is fine.`;

export function AiIntake({ onExtracted, disabled }: AiIntakeProps) {
  const [description, setDescription] = useState(EXAMPLE_DESCRIPTION);
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<ExtractionResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleExtract = useCallback(async () => {
    if (!description.trim()) return;

    setIsLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch("/api/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: description.trim(), maxWorkloads: 5 }),
      });

      const data = await response.json();

      if (!response.ok && !(response.status === 422 && Array.isArray(data.workloads) && data.workloads.length > 0)) {
        throw new Error(data.error || (Array.isArray(data.errors) ? data.errors.join("; ") : "") || "Extraction failed");
      }

      // API now returns { workloads, errors, warnings, meta }
      // workloads have full provenance info; errors are for invalid lines
      // warnings are for fields that need user verification
      if (data.errors && data.errors.length > 0) {
        setResult(data); // Show validated rows and skipped-row errors together.
        setError(null);
      } else {
        setResult(data);
        setError(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Extraction failed");
    } finally {
      setIsLoading(false);
    }
  }, [description]);

  const handleConfirm = useCallback(() => {
    if (result?.workloads && result.workloads.length > 0) {
      onExtracted(result.workloads);
    }
  }, [result, onExtracted]);

  const handleUseExample = useCallback(() => {
    setDescription(EXAMPLE_DESCRIPTION);
  }, []);

  const handleClear = useCallback(() => {
    setDescription("");
    setResult(null);
    setError(null);
  }, []);

  return (
    <Card className="p-5">
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-[15px] font-semibold">Plain-English intake</h2>
          <Badge tone="neutral">AI-powered</Badge>
        </div>
        <p className="text-[13px] leading-relaxed text-ink-soft">
          Describe your workload in plain English. The AI will extract structured workload lines
          for you to review and confirm before analysis. Your description is sent to Groq
          for extraction; avoid including secrets or confidential content.
        </p>

        <Field
          id="ai-description"
          label="Workload description"
          hint="Up to 5000 characters"
        >
          <textarea
            id="ai-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={isLoading || disabled}
            className="w-full min-h-[120px] rounded-md border bg-paper-raised px-3 py-2 text-[14px] text-ink placeholder:text-ink-faint/70 focus:border-teal focus:ring-2 focus:ring-teal/15 outline-none transition-colors"
            placeholder="e.g., We run a customer support chatbot using GPT-4o. Monthly volume: ~150,000 requests..."
          />
        </Field>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExtract}
            disabled={isLoading || disabled || !description.trim()}
            className="rounded-md bg-teal px-4 py-2 text-[14px] font-semibold text-white shadow-sm transition-colors hover:bg-teal-deep disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? "Extracting…" : "Extract workloads"}
          </button>
          <button
            type="button"
            onClick={handleUseExample}
            disabled={isLoading || disabled}
            className="rounded-md border border-line-strong px-3 py-2 text-[13px] font-medium text-ink-soft transition-colors hover:border-teal hover:text-teal-deep"
          >
            Use example
          </button>
          <button
            type="button"
            onClick={handleClear}
            disabled={isLoading || disabled || !description.trim()}
            className="rounded-md px-3 py-2 text-[13px] font-medium text-ink-faint transition-colors hover:bg-ink/5 hover:text-danger"
          >
            Clear
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-[14px] text-danger"
          >
            <p className="font-medium">Extraction issues:</p>
            <ul className="mt-1 list-inside list-disc text-[13px]">
              {error.split("; ").map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          </div>
        )}

        {result && result.workloads.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[13px] font-semibold">Extracted workloads</h3>
              <span className="text-[12px] text-ink-faint">
                {result.workloads.length} workload(s) extracted
              </span>
            </div>

            <div className="space-y-2">
              {result.workloads.map((w, i) => (
                <ExtractedWorkloadCard
                  key={`${w.provider}-${w.model}-${i}`}
                  index={i}
                  workload={w}
                />
              ))}
            </div>

            {(result.warnings && result.warnings.length > 0) && (
              <div className="rounded-lg border border-amber/30 bg-amber-tint px-3 py-2 text-[12px] text-amber">
                <p className="font-medium">Please verify these fields:</p>
                <ul className="mt-1 list-inside list-disc text-[11px]">
                  {result.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            {(result.errors && result.errors.length > 0) && (
              <div className="rounded-lg border border-amber/30 bg-amber-tint px-3 py-2 text-[12px] text-amber">
                <p className="font-medium">Some rows could not be imported; add them manually:</p>
                <ul className="mt-1 list-inside list-disc text-[11px]">
                  {result.errors.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              </div>
            )}

            <p className="text-[12px] text-ink-soft">Using these rows replaces the current draft. Review and complete them in the editor before analyzing.</p>
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <button
                type="button"
                onClick={handleConfirm}
                className="rounded-md bg-teal px-4 py-2 text-[14px] font-semibold text-white shadow-sm transition-colors hover:bg-teal-deep"
              >
                Use {result.workloads.length} workload(s) in editor
              </button>
              <button
                type="button"
                onClick={() => setResult(null)}
                className="rounded-md border border-line-strong px-3 py-2 text-[13px] font-medium text-ink-faint transition-colors hover:border-teal hover:text-teal-deep"
              >
                Edit manually instead
              </button>
            </div>
          </div>
        )}

        {result && result.workloads.length === 0 && !isLoading && !error && (
          <div className="rounded-lg border border-amber/30 bg-amber-tint px-4 py-3 text-[14px] text-amber">
            The AI could not extract any valid workloads from your description.
            Please try being more specific about provider, model, volume, and tokens.
          </div>
        )}
      </div>
    </Card>
  );
}

function ExtractedWorkloadCard({ index, workload }: { index: number; workload: ExtractedLine }) {
  const getSourceBadge = (source: "explicit" | "inferred" | "unknown") => {
    switch (source) {
      case "explicit":
        return <Badge tone="teal">Explicit</Badge>;
      case "inferred":
        return <Badge tone="amber">Inferred</Badge>;
      default:
        return <Badge tone="neutral">Unknown</Badge>;
    }
  };

  const getFieldSource = (provenance: ProvenanceField, field: keyof ProvenanceField) => {
    return provenance[field];
  };

  const formatValue = (value: number | null | undefined): string => {
    if (value === null || value === undefined) return "—";
    return typeof value === "number" ? value.toLocaleString() : String(value);
  };

  // Get the overall provenance for the workload
  const providerSource = getFieldSource(workload.provenance, "provider");
  const modelSource = getFieldSource(workload.provenance, "model");

  return (
    <div className="rounded-md border border-line bg-paper-raised p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[12px] tabular-nums text-ink-faint">
          Workload {index + 1}
        </span>
        {/* Show overall source based on provider/model */}
        {getSourceBadge(providerSource !== "unknown" ? providerSource : modelSource)}
      </div>

      <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[12px]">
        <div>
          <span className="text-ink-faint">Provider:</span>
          <span className="ml-1 font-medium">{workload.provider ?? "—"}</span>
          {workload.provider && (
            <span className="ml-1 text-[10px] text-ink-faint">
              ({providerSource})
            </span>
          )}
        </div>
        <div>
          <span className="text-ink-faint">Model:</span>
          <span className="ml-1 font-medium">{workload.model ?? "—"}</span>
          {workload.model && (
            <span className="ml-1 text-[10px] text-ink-faint">
              ({modelSource})
            </span>
          )}
        </div>
        <div>
          <span className="text-ink-faint">Monthly requests:</span>
          <span className="ml-1 font-mono tabular-nums">{formatValue(workload.monthlyRequests)}</span>
          {workload.monthlyRequests !== null && (
            <span className="ml-1 text-[10px] text-ink-faint">
              ({getFieldSource(workload.provenance, "monthlyRequests")})
            </span>
          )}
        </div>
        <div>
          <span className="text-ink-faint">Input tokens:</span>
          <span className="ml-1 font-mono tabular-nums">{formatValue(workload.inputTokensPerRequest)}</span>
          {workload.inputTokensPerRequest !== null && (
            <span className="ml-1 text-[10px] text-ink-faint">
              ({getFieldSource(workload.provenance, "inputTokensPerRequest")})
            </span>
          )}
        </div>
        <div>
          <span className="text-ink-faint">Output tokens:</span>
          <span className="ml-1 font-mono tabular-nums">{formatValue(workload.outputTokensPerRequest)}</span>
          {workload.outputTokensPerRequest !== null && (
            <span className="ml-1 text-[10px] text-ink-faint">
              ({getFieldSource(workload.provenance, "outputTokensPerRequest")})
            </span>
          )}
        </div>
        <div>
          <span className="text-ink-faint">Task:</span>
          <span className="ml-1">{workload.taskType ?? "—"}</span>
          {workload.taskType && (
            <span className="ml-1 text-[10px] text-ink-faint">
              ({getFieldSource(workload.provenance, "taskType")})
            </span>
          )}
        </div>
        <div>
          <span className="text-ink-faint">Quality:</span>
          <span className="ml-1">{workload.qualityRequirement ?? "—"}</span>
          {workload.qualityRequirement && (
            <span className="ml-1 text-[10px] text-ink-faint">
              ({getFieldSource(workload.provenance, "qualityRequirement")})
            </span>
          )}
        </div>
        <div>
          <span className="text-ink-faint">Repeated prefix:</span>
          <span className="ml-1 font-mono tabular-nums">{formatValue(workload.repeatedInputPrefixPct)}%</span>
          {workload.repeatedInputPrefixPct !== null && (
            <span className="ml-1 text-[10px] text-ink-faint">
              ({getFieldSource(workload.provenance, "repeatedInputPrefixPct")})
            </span>
          )}
        </div>
        <div>
          <span className="text-ink-faint">Batch eligible:</span>
          <span className="ml-1 font-mono tabular-nums">{formatValue(workload.batchEligiblePct)}%</span>
          {workload.batchEligiblePct !== null && (
            <span className="ml-1 text-[10px] text-ink-faint">
              ({getFieldSource(workload.provenance, "batchEligiblePct")})
            </span>
          )}
        </div>
      </div>

      {/* Show unknown fields warning */}
      {(() => {
        const unknownFields = Object.entries(workload.provenance)
          .filter(([, v]) => v === "unknown")
          .map(([k]) => k);
        if (unknownFields.length > 0) {
          return (
            <div key="unknown-warning" className="mt-2 p-2 rounded bg-amber-tint border border-amber/30 text-[11px] text-amber">
              <span className="font-medium">Missing (please fill in): </span>
              {unknownFields.join(", ")}
            </div>
          );
        }
        return null;
      })()}
    </div>
  );
}

function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] font-medium text-ink-soft">
        {label}
        {hint && <span className="ml-1.5 font-normal text-ink-faint">{hint}</span>}
      </label>
      {children}
    </div>
  );
}