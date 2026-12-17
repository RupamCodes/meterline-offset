"use client";

import { Badge, Card, Field, SegmentControl, SelectInput, TextInput } from "./field";
import { PROVIDERS, modelsForProvider, priceValue } from "@/domain/pricing";
import {
  QUALITY_LABELS,
  QUALITY_REQUIREMENTS,
  TASK_TYPE_LABELS,
  TASK_TYPES,
} from "@/domain/workload/schema";
import { draftIsComplete, type LineDraft } from "./drafts";

const TASK_TYPE_OPTIONS = TASK_TYPES.map((t) => ({ value: t, label: TASK_TYPE_LABELS[t] }));
const QUALITY_OPTIONS = QUALITY_REQUIREMENTS.map((q) => ({
  value: q,
  label: QUALITY_LABELS[q],
}));

export function LineEditorCard({
  index,
  draft,
  errors,
  onChange,
  onRemove,
  canRemove,
}: {
  index: number;
  draft: LineDraft;
  errors: Record<string, string[]>;
  onChange: (patch: Partial<LineDraft>) => void;
  onRemove: () => void;
  canRemove: boolean;
}) {
  const providerModels = modelsForProvider(draft.provider);
  const providerModel = providerModels.find((m) => m.modelId === draft.model);
  const hasInput =
    providerModel && priceValue(providerModel.input) !== null
      ? `$${priceValue(providerModel.input)!.toFixed(2)}/M`
      : "price unverified";
  const hasOutput =
    providerModel && priceValue(providerModel.output) !== null
      ? `$${priceValue(providerModel.output)!.toFixed(2)}/M`
      : "price unverified";

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="font-mono text-[13px] tabular-nums text-ink-faint">
            Line {String(index + 1).padStart(2, "0")}
          </span>
          {draftIsComplete(draft) ? (
            <Badge tone="teal">Valid</Badge>
          ) : (
            <Badge tone="amber">Incomplete</Badge>
          )}
        </div>
        <button
          type="button"
          onClick={onRemove}
          disabled={!canRemove}
          className="rounded-md px-2 py-1 text-[13px] font-medium text-ink-soft transition-colors hover:bg-ink/5 hover:text-danger disabled:cursor-not-allowed disabled:opacity-40"
        >
          Remove
        </button>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
        <Field id={`provider-${draft.id}`} label="Provider" error={errors.provider}>
          <SelectInput
            id={`provider-${draft.id}`}
            value={draft.provider}
            error={!!errors.provider}
            onChange={(v) => {
              const first = modelsForProvider(v as LineDraft["provider"])[0];
              onChange({ provider: v as LineDraft["provider"], model: first ? first.modelId : "" });
            }}
            options={PROVIDERS.map((p) => ({ value: p.id, label: p.name }))}
          />
        </Field>

        <Field
          id={`model-${draft.id}`}
          label="Model"
          hint={providerModel ? `${hasInput} in · ${hasOutput} out` : undefined}
          error={errors.model}
        >
          <SelectInput
            id={`model-${draft.id}`}
            value={draft.model}
            error={!!errors.model}
            onChange={(v) => onChange({ model: v })}
            options={providerModels.map((m) => ({
              value: m.modelId,
              label: m.displayName,
              badge: m.tier,
            }))}
          />
        </Field>

        <Field id={`requests-${draft.id}`} label="Monthly requests" error={errors.monthlyRequests}>
          <TextInput
            id={`requests-${draft.id}`}
            value={draft.monthlyRequests}
            inputMode="numeric"
            placeholder="e.g. 150000"
            error={!!errors.monthlyRequests}
            onChange={(v) => onChange({ monthlyRequests: v })}
          />
        </Field>

        <Field id={`in-${draft.id}`} label="Avg input tokens / request" error={errors.inputTokensPerRequest}>
          <TextInput
            id={`in-${draft.id}`}
            value={draft.inputTokensPerRequest}
            inputMode="numeric"
            placeholder="e.g. 1200"
            error={!!errors.inputTokensPerRequest}
            onChange={(v) => onChange({ inputTokensPerRequest: v })}
          />
        </Field>

        <Field id={`out-${draft.id}`} label="Avg output tokens / request" error={errors.outputTokensPerRequest}>
          <TextInput
            id={`out-${draft.id}`}
            value={draft.outputTokensPerRequest}
            inputMode="numeric"
            placeholder="e.g. 400"
            error={!!errors.outputTokensPerRequest}
            onChange={(v) => onChange({ outputTokensPerRequest: v })}
          />
        </Field>

        <Field id={`task-${draft.id}`} label="Task type" error={errors.taskType}>
          <SelectInput
            id={`task-${draft.id}`}
            value={draft.taskType}
            error={!!errors.taskType}
            onChange={(v) => onChange({ taskType: v as LineDraft["taskType"] })}
            options={TASK_TYPE_OPTIONS}
          />
        </Field>

        <div className="md:col-span-3">
          <Field id={`quality-${draft.id}`} label="Quality requirement">
            <SegmentControl
              label="Quality requirement"
              value={draft.qualityRequirement}
              onChange={(v) => onChange({ qualityRequirement: v as LineDraft["qualityRequirement"] })}
              options={QUALITY_OPTIONS}
            />
          </Field>
        </div>

        <Field
          id={`prefix-${draft.id}`}
          label="% repeated input prefix"
          hint="0–100, share of input cacheable across requests"
          error={errors.repeatedInputPrefixPct}
        >
          <TextInput
            id={`prefix-${draft.id}`}
            value={draft.repeatedInputPrefixPct}
            inputMode="numeric"
            placeholder="e.g. 70"
            error={!!errors.repeatedInputPrefixPct}
            onChange={(v) => onChange({ repeatedInputPrefixPct: v })}
          />
        </Field>

        <Field
          id={`batch-${draft.id}`}
          label="% of requests can wait ≤ 24h"
          hint="0–100, batch-eligible share"
          error={errors.batchEligiblePct}
        >
          <TextInput
            id={`batch-${draft.id}`}
            value={draft.batchEligiblePct}
            inputMode="numeric"
            placeholder="e.g. 40"
            error={!!errors.batchEligiblePct}
            onChange={(v) => onChange({ batchEligiblePct: v })}
          />
        </Field>
      </div>
    </Card>
  );
}
