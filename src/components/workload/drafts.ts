/**
 * Draft types for the workload editor.
 *
 * A LineDraft keeps the numeric fields exactly as typed (strings, possibly
 * empty). Line identity is a real v4 UUID (SSR-safe generator in
 * domain/workload/ids.ts). Validation reuses the canonical Zod document
 * schema — there is no second numeric-conversion path in the UI layer.
 */
import { workloadLineSchema, type WorkloadLine } from "@/domain/workload/schema";
import type { LineDraft } from "@/domain/workload/drafts-schema";

// The draft factory lives in the domain layer (no React dependency) so the
// persistence + regression tests can exercise the same code the UI uses.
export { newLineDraft } from "@/domain/workload/drafts-schema";

export type { LineDraft };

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

/** Per-field error map for one draft line, from the canonical Zod schema. */
export function validateDraft(draft: LineDraft): Record<string, string[]> {
  const result = workloadLineSchema.safeParse(draft);
  if (result.success) return {};
  const errors: Record<string, string[]> = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? "");
    if (key) (errors[key] ??= []).push(issue.message);
  }
  return errors;
}

export function draftIsComplete(draft: LineDraft): boolean {
  return Object.keys(validateDraft(draft)).length === 0;
}
