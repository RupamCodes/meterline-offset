/**
 * Task-specific model suitability — Phase 2.
 *
 * Maps each workload line's task type + quality requirement to a minimum
 * tier of models that can plausibly carry it, then applies hard
 * compatibility checks (context window, output limit, feature support)
 * against the verified catalog. The tier placements are engineering
 * judgment informed by public benchmarks and model cards — every one is
 * documented in MODEL_TIERS.md with its evidence, and "price alone" is
 * explicitly NOT used as evidence of capability.
 */
import type { TaskType, QualityRequirement } from "../workload/schema";
import {
  TIER_LEVELS,
  isRecommendable,
  modelById,
  type ModelPricing,
  type ModelTier,
  CATALOG,
} from "../pricing";
import { inputPrice, outputPrice, standardRates } from "../cost/rates";

/** Ordinal strength: index 0 (frontier) is the strongest tier. */
const TIER_RANK: Record<ModelTier, number> = TIER_LEVELS.reduce(
  (acc, t, i) => {
    acc[t] = i;
    return acc;
  },
  {} as Record<ModelTier, number>,
);

/**
 * Minimum tier required per (task type, quality requirement).
 * Evidence for each placement: see MODEL_TIERS.md § "Task × quality matrix".
 * These are capability floors, not cost statements: a cheaper model in the
 * required tier is a valid candidate; an expensive model in a weaker tier
 * is not, even when price-per-token is low.
 */
export const TASK_TIER_MATRIX: Record<
  TaskType,
  Record<QualityRequirement, ModelTier>
> = {
  chat: {
    frontier_only: "frontier",
    good_enough: "standard",
    cheapest_that_works: "lightweight",
  },
  classification_extraction: {
    frontier_only: "frontier",
    good_enough: "standard",
    cheapest_that_works: "lightweight",
  },
  summarisation: {
    frontier_only: "frontier",
    good_enough: "high",
    cheapest_that_works: "standard",
  },
  code_generation: {
    frontier_only: "frontier",
    good_enough: "high",
    cheapest_that_works: "standard",
  },
  rag_qa: {
    frontier_only: "frontier",
    good_enough: "standard",
    cheapest_that_works: "lightweight",
  },
  agentic_multi_step: {
    frontier_only: "frontier",
    good_enough: "high",
    // Small models degrade sharply on multi-step tool use / planning;
    // "cheapest that works" for agentic work is the high tier, not lighter.
    cheapest_that_works: "high",
  },
};

export function requiredTier(taskType: TaskType, quality: QualityRequirement): ModelTier {
  return TASK_TIER_MATRIX[taskType][quality];
}

export interface CompatibilityCheck {
  ok: boolean;
  /** Which specific constraint failed, if any. */
  reason?: string;
}

/**
 * Hard compatibility of a candidate model for a workload line:
 * - context window must cover the average per-request input,
 * - published output limit (when one exists in the catalog) must cover the
 *   average per-request output — when no limit is published, no check is
 *   made and no limit is invented,
 * - candidate must be a verified, GA, non-legacy model (see isRecommendable),
 * - tier must meet the task/quality floor.
 */
export function isCompatible(
  candidate: ModelPricing,
  inputTokens: number,
  outputTokens: number,
  taskType: TaskType,
  quality: QualityRequirement,
): CompatibilityCheck {
  if (!isRecommendable(candidate)) {
    return {
      ok: false,
      reason:
        candidate.tier === "legacy"
          ? "legacy model — not a recommended default"
          : candidate.availability === "preview"
            ? "preview availability — not a stable recommendation"
            : "price not verified — cannot be recommended",
    };
  }
  const minTier = requiredTier(taskType, quality);
  if (TIER_RANK[candidate.tier] > TIER_RANK[minTier]) {
    return {
      ok: false,
      reason: `tier ${candidate.tier} is below the required ${minTier} for ${taskType.replace(/_/g, " ")} @ ${quality.replace(/_/g, " ")}`,
    };
  }
  const totalTokens = inputTokens + outputTokens;
  if (candidate.limits?.contextTokens !== undefined && totalTokens > candidate.limits.contextTokens) {
    return {
      ok: false,
      reason: `context limit ${candidate.limits.contextTokens.toLocaleString()} < input+output ${totalTokens.toLocaleString()}`,
    };
  }
  if (candidate.limits?.outputTokens !== undefined && outputTokens > candidate.limits.outputTokens) {
    return {
      ok: false,
      reason: `output limit ${candidate.limits.outputTokens.toLocaleString()} < average output ${outputTokens.toLocaleString()}`,
    };
  }
  return { ok: true };
}

export interface Candidate {
  model: ModelPricing;
  /** Standard-price (no cache, no batch) monthly cost for this line's volume. */
  standardMonthly: number | null;
}

/**
 * All catalog models eligible for this line, ranked cheapest-standard-cost
 * first, at the line's monthly volume. `standardMonthly` is the standard
 * (no-cache, no-batch) monthly cost; unknown-priced models yield null and
 * rank last — they never produce a fictional cost.
 */
export function eligibleCandidates(
  monthlyRequests: number,
  inputTokens: number,
  outputTokens: number,
  taskType: TaskType,
  quality: QualityRequirement,
): Candidate[] {
  const out: Candidate[] = [];
  for (const m of CATALOG.models) {
    const check = isCompatible(m, inputTokens, outputTokens, taskType, quality);
    if (!check.ok) continue;
    // Use standardRates with DeepSeek peak share for consistent pricing
    const peakShare = m.provider === "deepseek" ? (7 * 5) / (24 * 7) : 0;
    const rates = standardRates(m, inputTokens, peakShare);
    const standardMonthly =
      rates !== null
        ? ((inputTokens * rates.inP + outputTokens * rates.outP) * monthlyRequests) / 1_000_000
        : null;
    out.push({ model: m, standardMonthly });
  }
  out.sort((a, b) => {
    const av = a.standardMonthly ?? Number.MAX_SAFE_INTEGER;
    const bv = b.standardMonthly ?? Number.MAX_SAFE_INTEGER;
    return av - bv;
  });
  return out;
}

/** The cheapest compatible model strictly cheaper than `cheaperThan` monthly cost. */
export function cheapestCompatible(
  candidates: Candidate[],
  cheaperThanMonthly: number | null,
): Candidate | null {
  if (cheaperThanMonthly === null) return null;
  const eligible = candidates.filter(
    (c) => c.standardMonthly !== null && c.standardMonthly < cheaperThanMonthly,
  );
  return eligible[0] ?? null;
}

/** True when the catalog has any recommendable model for a given task+quality. */
export function hasAnyEligibleModel(
  monthlyRequests: number,
  inputTokens: number,
  outputTokens: number,
  taskType: TaskType,
  quality: QualityRequirement,
): boolean {
  return eligibleCandidates(monthlyRequests, inputTokens, outputTokens, taskType, quality).length > 0;
}

export { modelById, TIER_RANK };
