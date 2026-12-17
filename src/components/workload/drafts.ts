/**
 * Draft types for the workload editor.
 *
 * A "draft" keeps the free-text fields exactly as typed (numbers as strings,
 * possibly empty). Validation runs the same Zod schema the persisted
 * document uses, so what the user sees validated is precisely what gets
 * saved. IDs are SSR-safe (Math.random-based).
 */
import {
  QUALITY_REQUIREMENTS,
  TASK_TYPES,
  workloadLineSchema,
  type WorkloadLine,
} from "@/domain/workload/schema";
import { PROVIDER_IDS, modelsForProvider } from "@/domain/pricing";

let idCounter = 0;
function newId(): string {
  // Incrementing counter - no Date.now() or Math.random() to avoid Next.js prerender errors.
  return "line-" + (idCounter++).toString(36);
}

export const NUMERIC_FIELDS = [
  "monthlyRequests",
  "inputTokensPerRequest",
  "outputTokensPerRequest",
  "repeatedInputPrefixPct",
  "batchEligiblePct",
] as const;

export type LineDraft = Omit<
  WorkloadLine,
  (typeof NUMERIC_FIELDS)[number]
> & {
  monthlyRequests: string;
  inputTokensPerRequest: string;
  outputTokensPerRequest: string;
  repeatedInputPrefixPct: string;
  batchEligiblePct: string;
};

export function newLineDraft(provider?: (typeof PROVIDER_IDS)[number]): LineDraft {
  const p = provider ?? PROVIDER_IDS[0];
  const first = modelsForProvider(p)[0];
  return {
    id: newId(),
    provider: p,
    model: first ? first.modelId : "",
    monthlyRequests: "",
    inputTokensPerRequest: "",
    outputTokensPerRequest: "",
    taskType: TASK_TYPES[0],
    qualityRequirement: QUALITY_REQUIREMENTS[1],
    repeatedInputPrefixPct: "",
    batchEligiblePct: "",
  };
}

export function draftFromLine(line: WorkloadLine): LineDraft {
  const num = (n: number | null | undefined) =>
    n === null || n === undefined ? "" : String(n);
  return {
    ...line,
    monthlyRequests: num(line.monthlyRequests),
    inputTokensPerRequest: num(line.inputTokensPerRequest),
    outputTokensPerRequest: num(line.outputTokensPerRequest),
    repeatedInputPrefixPct: num(line.repeatedInputPrefixPct),
    batchEligiblePct: num(line.batchEligiblePct),
  };
}

/** Per-field error map for one draft line, from the Zod line schema. */
export function validateDraft(draft: LineDraft): Record<string, string[]> {
  const result = workloadLineSchema.safeParse(draft);
  if (result.success) return {};
  const errors: Record<string, string[]> = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? "");
    (errors[key] ??= []).push(issue.message);
  }
  return errors;
}

export function draftIsComplete(draft: LineDraft): boolean {
  return Object.keys(validateDraft(draft)).length === 0;
}
