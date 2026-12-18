/**
 * Editable draft schema — the "loose" half of the draft/document split.
 *
 * A LineDraft is what the user is actively typing: required business fields
 * are still mandatory, but every numeric field may be a *string*, including
 * the empty string. Blank fields never become zero silently.
 *
 * The validated calculation input (WorkloadLine) comes from
 * workloadDocumentSchema / workloadLineSchema in schema.ts. Persisted
 * documents are always validated against that canonical schema; drafts are
 * persisted separately under their own versioned key.
 */
import { z } from "zod";
import { PROVIDER_IDS, PROVIDER_MODELS } from "../pricing";
import {
  QUALITY_REQUIREMENTS,
  TASK_TYPES,
  workloadDocumentSchema,
  type WorkloadLine,
} from "./schema";
import { generateLineId } from "./ids";

export const NUMERIC_DRAFT_FIELDS = [
  "monthlyRequests",
  "inputTokensPerRequest",
  "outputTokensPerRequest",
  "repeatedInputPrefixPct",
  "batchEligiblePct",
] as const;

export const lineDraftSchema = z.object({
  id: z.string().uuid(),
  provider: z.enum(PROVIDER_IDS),
  model: z.string().min(1, "Model is required"),
  monthlyRequests: z.string(),
  inputTokensPerRequest: z.string(),
  outputTokensPerRequest: z.string(),
  taskType: z.enum(TASK_TYPES),
  qualityRequirement: z.enum(QUALITY_REQUIREMENTS),
  repeatedInputPrefixPct: z.string(),
  batchEligiblePct: z.string(),
});

export type LineDraft = z.infer<typeof lineDraftSchema>;

export const draftDocumentSchema = z
  .object({
    version: z.literal(1),
    /**
     * When the draft was last auto-saved. Required: a draft is an autosaved,
     * timestamped state, and load-time priority ("newer autosave beats
     * older explicit save") is decided from these timestamps. A stored draft
     * without a timestamp is rejected as invalid, never silently trusted.
     */
    updatedAt: z.string().datetime(),
    lines: z.array(lineDraftSchema),
  })
  .superRefine((doc, ctx) => {
    const seen = new Set<string>();
    for (const line of doc.lines) {
      if (seen.has(line.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["lines"],
          message: `Duplicate line ID ${line.id} — IDs must be unique`,
        });
      }
      seen.add(line.id);
    }
  });

export type DraftDocument = z.infer<typeof draftDocumentSchema>;

/** Envelope persisted under the drafts key. */
export const draftEnvelopeSchema = z.object({
  app: z.literal("offset-by-meterline"),
  storageVersion: z.literal(1),
  document: draftDocumentSchema,
});

export type DraftEnvelope = z.infer<typeof draftEnvelopeSchema>;

/**
 * Convert typed drafts into the validated calculation input by coercing the
 * numeric strings through the canonical Zod schema — one conversion, no
 * duplicate parsing in the UI layer. Returns the issues when any numeric
 * field is blank or out of range; the document must not be saved then.
 */
export function coerceDraftsToLines(
  drafts: readonly LineDraft[],
):
  | { ok: true; lines: WorkloadLine[] }
  | { ok: false; issues: string[] } {
  const lines = drafts.map((d) => ({ ...d }));
  const result = workloadDocumentSchema.safeParse({
    version: 1,
    // Sentinel timestamp; the caller stamps the real time when saving.
    updatedAt: "1970-01-01T00:00:00.000Z",
    lines,
  });
  if (!result.success) {
    const issues = result.error.issues.map(
      (i) => `${i.path.length ? i.path.join(".") : "(root)"}: ${i.message}`,
    );
    return { ok: false, issues };
  }
  return { ok: true, lines: result.data.lines };
}

export function draftProviderModels(provider: LineDraft["provider"]): readonly string[] {
  return PROVIDER_MODELS[provider] ?? [];
}

/**
 * Build a fresh, schema-valid draft line. The id is a real v4 UUID,
 * collision-free against `existing` (restored lines + lines added this
 * session). Numeric fields start blank — they are never defaulted to zero,
 * so "empty" and "0" stay distinguishable.
 */
export function newLineDraft(
  provider?: (typeof PROVIDER_IDS)[number],
  existing: ReadonlySet<string> = new Set(),
): LineDraft {
  const p = provider ?? PROVIDER_IDS[0];
  const first = draftProviderModels(p)[0];
  return {
    id: generateLineId(existing),
    provider: p,
    model: first ?? "",
    monthlyRequests: "",
    inputTokensPerRequest: "",
    outputTokensPerRequest: "",
    taskType: TASK_TYPES[0],
    qualityRequirement: QUALITY_REQUIREMENTS[1],
    repeatedInputPrefixPct: "",
    batchEligiblePct: "",
  };
}
