/**
 * Strict Zod validation for AI-extracted workloads.
 * Rejects invalid provider/model combinations, blank numbers, out-of-range values.
 * Tracks provenance for each field. Preserves unknowns as null.
 */

import { z } from "zod";
import { PROVIDER_IDS, PROVIDER_MODELS, modelsForProvider, type ProviderId } from "@/domain/pricing";
import { TASK_TYPES, QUALITY_REQUIREMENTS } from "@/domain/workload/schema";

// Canonical valid values from the catalog
const VALID_PROVIDERS = PROVIDER_IDS;
const VALID_TASK_TYPES = TASK_TYPES;
const VALID_QUALITY_REQUIREMENTS = QUALITY_REQUIREMENTS;

// Source provenance for each field
export const fieldSourceSchema = z.enum(["explicit", "inferred", "unknown"]);

// Strict numeric validation - no blank strings, no NaN, no Infinity
const strictNumber = z
  .number()
  .refine(Number.isFinite, "Must be a finite number")
  .refine((n) => n >= 0, "Must be non-negative");

// Strict percentage validation (0-100)
const strictPercent = strictNumber.refine((n) => n <= 100, "Must be at most 100");

// Strict integer validation
const strictInt = strictNumber.refine(Number.isInteger, "Must be a whole number");

// Strict positive integer (for monthlyRequests)
const strictPositiveInt = strictInt.refine((n) => n > 0, "Must be positive");

// AI-extracted line schema with provenance tracking
export const aiExtractedLineSchema = z.object({
  provider: z.enum(VALID_PROVIDERS).nullable(),
  model: z.string().nullable(),
  monthlyRequests: strictPositiveInt.nullable(),
  inputTokensPerRequest: strictInt.nullable(),
  outputTokensPerRequest: strictInt.nullable(),
  taskType: z.enum(VALID_TASK_TYPES).nullable(),
  qualityRequirement: z.enum(VALID_QUALITY_REQUIREMENTS).nullable(),
  repeatedInputPrefixPct: strictPercent.nullable(),
  batchEligiblePct: strictPercent.nullable(),
  // Provenance for each field
  provenance: z.object({
    provider: fieldSourceSchema,
    model: fieldSourceSchema,
    monthlyRequests: fieldSourceSchema,
    inputTokensPerRequest: fieldSourceSchema,
    outputTokensPerRequest: fieldSourceSchema,
    taskType: fieldSourceSchema,
    qualityRequirement: fieldSourceSchema,
    repeatedInputPrefixPct: fieldSourceSchema,
    batchEligiblePct: fieldSourceSchema,
  }),
}).superRefine((line, ctx) => {
  // Cross-field validation: if provider and model are both present, validate combination
  if (line.provider && line.model) {
    const validModels = PROVIDER_MODELS[line.provider as ProviderId];
    if (!validModels.includes(line.model)) {
      ctx.addIssue({
        code: "custom",
        path: ["model"],
        message: `"${line.model}" is not a model billed by ${line.provider}`,
      });
    }
  }
});

export type AiExtractedLine = z.infer<typeof aiExtractedLineSchema>;

// Full AI response schema
export const aiExtractionResponseSchema = z.object({
  workloads: z.array(aiExtractedLineSchema).max(20, "Too many workloads"),
});

export type AiExtractionResponse = z.infer<typeof aiExtractionResponseSchema>;

// Validation result with errors separated from valid extractions
export interface ValidationResult {
  validLines: AiExtractedLine[];
  errors: string[];
  warnings: string[];
}

/** Resolve only exact, provider-scoped catalog names; never fuzzy-match a model. */
function normalizeCatalogModel(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  const row = raw as Record<string, unknown>;
  const provider = z.enum(VALID_PROVIDERS).safeParse(row.provider);
  if (!provider.success || typeof row.model !== "string") return raw;
  const name = row.model.trim().toLowerCase();
  const matches = modelsForProvider(provider.data).filter((m) => {
    const names = [m.modelId, m.displayName];
    // Common provider-qualified and unqualified display names.
    if (provider.data === "anthropic") names.push(m.displayName.replace(/^Claude /, ""));
    return names.some((alias) => alias.toLowerCase() === name);
  });
  return matches.length === 1 ? { ...row, model: matches[0]!.modelId } : raw;
}

/**
 * Validate AI extraction response with strict rules.
 * Returns valid lines (with null for unknown fields) and errors.
 * Does NOT silently default unknown values.
 */
export function validateAiExtraction(raw: unknown): ValidationResult {
  // Validate the envelope and limit before looking at individual rows.
  // One malformed row must not discard unrelated, independently valid rows.
  const result = z.object({ workloads: z.array(z.unknown()).max(20, "Too many workloads") }).safeParse(raw);
  const errors: string[] = [];
  const warnings: string[] = [];
  const validLines: AiExtractedLine[] = [];

  if (!result.success) {
    for (const issue of result.error.issues) {
      errors.push(`${issue.path.join(".")}: ${issue.message}`);
    }
    return { validLines: [], errors, warnings };
  }

  const workloads = result.data.workloads;
  for (let i = 0; i < workloads.length; i++) {
    const row = normalizeCatalogModel(workloads[i]);
    const parsed = aiExtractedLineSchema.safeParse(row);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push(`workloads.${i}.${issue.path.join(".")}: ${issue.message}`);
      }
      continue;
    }
    const line = parsed.data;

    const lineErrors: string[] = [];
    const lineWarnings: string[] = [];

    // Check for required fields that are missing
    if (line.provider === null) {
      lineErrors.push(`Workload ${i}: missing provider`);
    }
    if (line.model === null) {
      lineErrors.push(`Workload ${i}: missing model`);
    }
    if (line.monthlyRequests === null) {
      lineErrors.push(`Workload ${i}: missing monthlyRequests`);
    }
    if (line.inputTokensPerRequest === null) {
      lineErrors.push(`Workload ${i}: missing inputTokensPerRequest`);
    }
    if (line.outputTokensPerRequest === null) {
      lineErrors.push(`Workload ${i}: missing outputTokensPerRequest`);
    }
    if (line.taskType === null) {
      lineErrors.push(`Workload ${i}: missing taskType`);
    }
    if (line.qualityRequirement === null) {
      lineErrors.push(`Workload ${i}: missing qualityRequirement`);
    }

    // Validate provider/model combination if both present
    if (line.provider && line.model) {
      const validModels = PROVIDER_MODELS[line.provider];
      if (!validModels.includes(line.model)) {
        lineErrors.push(`Workload ${i}: "${line.model}" is not a model billed by ${line.provider}`);
      }
    }

    // Warn about unknown provenance on required fields
    const requiredFields: (keyof typeof line.provenance)[] = [
      "provider", "model", "monthlyRequests", "inputTokensPerRequest",
      "outputTokensPerRequest", "taskType", "qualityRequirement"
    ];
    for (const field of requiredFields) {
      if (line.provenance[field] === "unknown") {
        lineWarnings.push(`Workload ${i}: ${field} has unknown provenance`);
      }
    }

    // Warn about inferred provenance on critical numeric fields
    const numericFields: (keyof typeof line.provenance)[] = [
      "monthlyRequests", "inputTokensPerRequest", "outputTokensPerRequest"
    ];
    for (const field of numericFields) {
      if (line.provenance[field] === "inferred") {
        lineWarnings.push(`Workload ${i}: ${field} was inferred, please verify`);
      }
    }

    if (lineErrors.length === 0) {
      validLines.push(line);
      warnings.push(...lineWarnings);
    } else {
      errors.push(...lineErrors);
      // Incomplete required fields stay out of the accepted rows.
      // The user can supply them manually without guessing values.
    }
  }

  return { validLines, errors, warnings };
}

/**
 * Convert validated AI line to workload line input (for cost engine).
 * Unknown fields remain null - caller must handle.
 */
export function aiLineToWorkloadInput(line: AiExtractedLine) {
  return {
    id: crypto.randomUUID(),
    provider: line.provider,
    model: line.model,
    monthlyRequests: line.monthlyRequests,
    inputTokensPerRequest: line.inputTokensPerRequest,
    outputTokensPerRequest: line.outputTokensPerRequest,
    taskType: line.taskType,
    qualityRequirement: line.qualityRequirement,
    repeatedInputPrefixPct: line.repeatedInputPrefixPct ?? 0,
    batchEligiblePct: line.batchEligiblePct ?? 0,
  };
}

/**
 * Check if an AI-extracted line is complete (all required fields present).
 */
export function isLineComplete(line: AiExtractedLine): boolean {
  return line.provider !== null &&
         line.model !== null &&
         line.monthlyRequests !== null &&
         line.inputTokensPerRequest !== null &&
         line.outputTokensPerRequest !== null &&
         line.taskType !== null &&
         line.qualityRequirement !== null;
}

/**
 * Get list of unknown fields for a line.
 */
export function getUnknownFields(line: AiExtractedLine): string[] {
  const unknowns: string[] = [];
  if (line.provider === null) unknowns.push("provider");
  if (line.model === null) unknowns.push("model");
  if (line.monthlyRequests === null) unknowns.push("monthlyRequests");
  if (line.inputTokensPerRequest === null) unknowns.push("inputTokensPerRequest");
  if (line.outputTokensPerRequest === null) unknowns.push("outputTokensPerRequest");
  if (line.taskType === null) unknowns.push("taskType");
  if (line.qualityRequirement === null) unknowns.push("qualityRequirement");
  if (line.repeatedInputPrefixPct === null) unknowns.push("repeatedInputPrefixPct");
  if (line.batchEligiblePct === null) unknowns.push("batchEligiblePct");
  return unknowns;
}