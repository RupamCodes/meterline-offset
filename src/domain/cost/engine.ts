/**
 * Offset by Meterline — deterministic cost optimization engine (Phase 2).
 *
 * Pure TypeScript. No React, no I/O, no AI: the same workload always yields
 * the same numbers. All prices come from the verified catalog; all
 * assumptions live here as named constants and are documented in
 * PRICING_SOURCES.md § "Engine assumptions". Rounding happens only in the
 * presentation layer — the engine returns unrounded USD values.
 *
 * Non-double-counting rules (spec §5):
 *  1. Every scenario is computed from its *actual final* model and
 *     non-overlapping request cohorts. The request set of a line is split
 *     once, into a batch cohort (batchEligiblePct) and a real-time cohort
 *     (the remainder), and every scenario prices those same two cohorts —
 *     no token is priced in two cohorts.
 *  2. Within the real-time input cohort, tokens are split once into
 *     repeated-prefix and non-repeated. The repeated portion is priced as
 *     cache-read OR cache-write per request, never both.
 *  3. Batch pricing (where published) applies only to the batch cohort, at
 *     the model's batch rates — which already embed the provider's 50%
 *     batch discount — and no cache discount is stacked on the batch
 *     cohort, so a token is never discounted twice.
 *  4. The repeatedInputPrefixPct is *not* treated as a cache hit rate.
 *     The hit rate on the repeated prefix is the separately documented
 *     ENGINE.cacheHitRatio assumption.
 *  5. The Meterline committed-capacity discount is a hypothetical, shown
 *     separately, and never feeds the baseline−optimized reconciliation.
 */
import {
  CATALOG,
  priceValue,
  type ModelPricing,
} from "../pricing";
import {
  eligibleCandidates,
  cheapestCompatible,
  modelById,
  type Candidate,
} from "../suitability/quality";
import type { WorkloadLine } from "../workload/schema";
import {
  priceRealtimeCohort,
  priceBatchCohort,
  hasBatchPrice,
  isCacheEligible,
  ENGINE,
} from "./rates";

// —————————————————————————————————————————————————————————————
// Cohort math. The line's requests are split ONCE:
//   batch cohort    = batchEligiblePct of requests (baked into the line)
//   real-time cohort = the remainder
// Real-time input splits once more: repeated-prefix vs non-repeated.
// No token belongs to two cohorts; that is the no-double-counting core.
// —————————————————————————————————————————————————————————————

export type FeatureFlags = { cache: boolean; batch: boolean };

export const NONE: FeatureFlags = { cache: false, batch: false };

/**
 * Total monthly cost of a line priced on `model` with a feature subset.
 * Cohorts are disjoint by construction; returns null when any required
 * price is unknown so an unknown can never become a fictional number.
 */
export function lineCostOnModel(
  model: ModelPricing,
  line: WorkloadLine,
  features: FeatureFlags,
): number | null {
  const { monthlyRequests, inputTokensPerRequest: avgIn, outputTokensPerRequest: avgOut } = line;
  const batchReq = Math.round((monthlyRequests * line.batchEligiblePct) / 100);
  const rtReq = monthlyRequests - batchReq;

  let rt: number | null;
  if (features.batch) {
    // Batch-eligible requests leave the real-time cohort entirely; the
    // real-time cohort prices only the non-batch requests.
    rt = priceRealtimeCohort(
      model,
      rtReq,
      avgIn,
      avgOut,
      line.repeatedInputPrefixPct,
      features.cache,
      ENGINE.cacheHitRatio,
      ENGINE.deepseekPeakHourShare,
    )?.cost ?? null;
  } else {
    // No batch feature: every request is real-time; the batch-eligible
    // share is simply not moved to batch pricing.
    rt = priceRealtimeCohort(
      model,
      monthlyRequests,
      avgIn,
      avgOut,
      line.repeatedInputPrefixPct,
      features.cache,
      ENGINE.cacheHitRatio,
      ENGINE.deepseekPeakHourShare,
    )?.cost ?? null;
  }
  if (rt === null) return null;

  if (!features.batch) return rt;

  const bc = priceBatchCohort(model, batchReq, avgIn, avgOut, ENGINE.deepseekPeakHourShare);
  if (bc === null) return null;
  return rt + bc;
}

/**
 * Routing scenario: an explicitly stated share of the real-time requests
 * moves to a cheaper eligible model. Cohorts:
 *  - when the batch feature is ON: the batch-eligible cohort stays on the
 *    stay-model at batch (or standard-fallback) rates; only the remaining
 *    real-time cohort is split stay/route — disjoint.
 *  - when the batch feature is OFF: every request is real-time and the
 *    full real-time cohort is split stay/route.
 * Nothing is ever priced in two cohorts.
 */
export function lineCostRouting(
  stayModel: ModelPricing,
  routeModel: ModelPricing,
  line: WorkloadLine,
  features: FeatureFlags,
): number | null {
  const share = ENGINE.routingSharePct / 100;
  const { monthlyRequests, inputTokensPerRequest: avgIn, outputTokensPerRequest: avgOut } = line;
  const batchReq = Math.round((monthlyRequests * line.batchEligiblePct) / 100);
  const rtReq = features.batch ? monthlyRequests - batchReq : monthlyRequests;
  const stayRTReq = Math.floor(rtReq * (1 - share));
  const routeRTReq = rtReq - stayRTReq;

  const stayRT = priceRealtimeCohort(
    stayModel,
    stayRTReq,
    avgIn,
    avgOut,
    line.repeatedInputPrefixPct,
    features.cache,
    ENGINE.cacheHitRatio,
    ENGINE.deepseekPeakHourShare,
  )?.cost ?? null;
  const routeRT = priceRealtimeCohort(
    routeModel,
    routeRTReq,
    avgIn,
    avgOut,
    0, // routed share has no repeated prefix by construction
    false, // no cache on routed share
    ENGINE.cacheHitRatio,
    ENGINE.deepseekPeakHourShare,
  )?.cost ?? null;
  if (stayRT === null || routeRT === null) return null;
  let bc: number | null = 0;
  if (features.batch) {
    bc = priceBatchCohort(stayModel, batchReq, avgIn, avgOut, ENGINE.deepseekPeakHourShare);
    if (bc === null) return null;
  }
  return stayRT + routeRT + bc;
}

// —————————————————————————————————————————————————————————————
// Line analysis.
// —————————————————————————————————————————————————————————————

export type ScenarioKind = "stay" | "swap" | "routing" | "cache" | "batch" | "optimized";

export interface Scenario {
  kind: ScenarioKind;
  label: string;
  monthlyCost: number | null;
  /** Monthly savings vs the stay baseline (null when baseline is unknown). */
  savingsVsStay: number | null;
  notes: string[];
}

export interface MeterlineSim {
  /** Optimized spend after the simulated committed-capacity discount. */
  meterlineOptimizedMonthly: number | null;
  meterlineIncrementalSavingsMonthly: number | null;
  assumption: string;
}

export interface LineAnalysis {
  line: WorkloadLine;
  /** The catalog entry for the line's current model; null when unknown. */
  currentModel: ModelPricing | null;
  /** Baseline = "stay" scenario cost, no features (unrounded USD). */
  baselineMonthly: number | null;
  /** Cheapest compatible model strictly cheaper than the current one. */
  cheaperCandidate: Candidate | null;
  /** Top three eligible models by standard cost (includes the current one). */
  topOptions: Candidate[];
  scenarios: Scenario[];
  /** The engine-selected best combination of model assignment + features. */
  optimizedMonthly: number | null;
  optimizedCombo: string | null;
  monthlySavings: number | null;
  annualSavings: number | null;
  /**
   * Telescoping contributions along a fixed path on the optimized model
   * assignment: no-features → +cache → ++batch. They always sum to
   * baseline − optimized (residual is the floating-point gap, ~0).
   */
  savingsBreakdown: {
    model: number;
    cache: number;
    batch: number;
    residual: number;
  };
  meterline: MeterlineSim;
  /** Why this recommendation was (or was not) made, in plain language. */
  reasons: string[];
  /** True when no allowed move can reduce this line's cost. */
  alreadyOptimal: boolean;
  /** True when the current model has no verified price and nothing can be computed. */
  unpriced: boolean;
}

interface Combo {
  key: string;
  /** Whether the combo routes a share of real-time requests to the cheaper model. */
  routing: boolean;
  /** The final model assignment of the combo (current model when not swapped). */
  model: ModelPricing;
  features: FeatureFlags;
  cost: number | null;
}

function usableFeatures(model: ModelPricing, line: WorkloadLine, want: FeatureFlags): FeatureFlags {
  // Cache is usable only when the model publishes a cache-read price AND the
  // line has a repeated prefix AND the model is cache-eligible at this prompt length.
  // Batch is usable only when the line has a batch-eligible share AND the model
  // publishes batch prices.
  const cacheUsable = want.cache && isCacheEligible(model, line.inputTokensPerRequest) && line.repeatedInputPrefixPct > 0;
  const batchUsable = want.batch && line.batchEligiblePct > 0 && hasBatchPrice(model, line.inputTokensPerRequest);
  return { cache: cacheUsable, batch: batchUsable };
}

export function analyzeLine(line: WorkloadLine): LineAnalysis {
  const current = modelById(line.model) ?? null;
  const unpriced =
    current === null || priceValue(current.input) === null || priceValue(current.output) === null;

  const candidates = eligibleCandidates(
    line.monthlyRequests,
    line.inputTokensPerRequest,
    line.outputTokensPerRequest,
    line.taskType,
    line.qualityRequirement,
  );

  const baseline = current && !unpriced
    ? lineCostOnModel(current, line, { cache: false, batch: false })
    : null;

  const swap =
    current && !unpriced
      ? (() => {
          const c = cheapestCompatible(candidates, baseline);
          // Only a move to a *different, cheaper* model counts as a swap.
          return c && c.model.modelId !== line.model ? c : null;
        })()
      : null;

  const comboFeatures = (m: ModelPricing, routing: boolean): FeatureFlags =>
    // Caching is applied to the stay cohort only, so its usability is
    // decided by the stay model's published cache price; batch usability
    // is decided by the line's batch-eligible share and the stay model's batch price.
    usableFeatures(routing ? current! : m, line, { cache: true, batch: true });

  const combos: Combo[] = [];
  if (current && !unpriced) {
    const cf = usableFeatures(current, line, { cache: true, batch: true });
    combos.push({ key: "stay", routing: false, model: current, features: { cache: false, batch: false }, cost: baseline });
    combos.push({ key: "stay-cache", routing: false, model: current, features: { cache: cf.cache, batch: false }, cost: current ? lineCostOnModel(current, line, { cache: cf.cache, batch: false }) : null });
    combos.push({ key: "stay-batch", routing: false, model: current, features: { cache: false, batch: cf.batch }, cost: lineCostOnModel(current, line, { cache: false, batch: cf.batch }) });
    combos.push({ key: "stay-both", routing: false, model: current, features: cf, cost: lineCostOnModel(current, line, cf) });
  }
  if (swap && current && !unpriced) {
    const sf = comboFeatures(swap.model, false);
    combos.push({ key: "swap", routing: false, model: swap.model, features: { cache: false, batch: false }, cost: lineCostOnModel(swap.model, line, { cache: false, batch: false }) });
    combos.push({ key: "swap-both", routing: false, model: swap.model, features: sf, cost: lineCostOnModel(swap.model, line, sf) });
    const rf = comboFeatures(swap.model, true);
    combos.push({ key: "route", routing: true, model: swap.model, features: { cache: false, batch: false }, cost: lineCostRouting(current, swap.model, line, { cache: false, batch: false }) });
    combos.push({ key: "route-both", routing: true, model: swap.model, features: rf, cost: lineCostRouting(current, swap.model, line, rf) });
  }

  const priced = combos.filter((c) => c.cost !== null);
  const best = priced.length
    ? priced.reduce((a, b) => ((b.cost! < a.cost! ? b : a)), priced[0]!)
    : null;

  // — Telescoping breakdown on the best combo's final model assignment.
  // Path: P0 no-features → P1 +cache → P2 +batch, on that assignment.
  const finalModel = best ? best.model : current ?? undefined;
  let modelS = 0, cacheS = 0, batchS = 0, residual = 0;
  if (baseline !== null && best && best.cost !== null) {
    const p0 = best.routing
      ? lineCostRouting(current!, swap!.model, line, { cache: false, batch: false })
      : lineCostOnModel(best.model, line, { cache: false, batch: false });
    const p1 = best.routing
      ? lineCostRouting(current!, swap!.model, line, { cache: best.features.cache, batch: false })
      : lineCostOnModel(best.model, line, { cache: best.features.cache, batch: false });
    const p2 = best.cost;
    if (p0 !== null) modelS = baseline - p0;
    if (p1 !== null) cacheS = (p0 ?? baseline) - p1;
    batchS = (p1 ?? p0 ?? baseline) - p2;
    const total = baseline - p2;
    residual = total - (modelS + cacheS + batchS);
    if (Math.abs(residual) < 1e-9) residual = 0;
  }

  const optimized = best ? best.cost : null;
  const savings = baseline !== null && optimized !== null ? baseline - optimized : null;

  // — Display scenarios (each independently priced; not the best combo).
  const scenarios: Scenario[] = [];
  const pushScenario = (kind: ScenarioKind, label: string, cost: number | null, notes: string[] = []) => {
    scenarios.push({ kind, label, monthlyCost: cost, savingsVsStay: baseline !== null && cost !== null ? baseline - cost : null, notes });
  };
  pushScenario(
    "stay",
    `Stay on ${current?.displayName ?? line.model}`,
    baseline,
    ["Baseline at the current model with no features applied."],
  );
  if (swap) {
    pushScenario(
      "swap",
      `Swap to ${swap.model.displayName}`,
      lineCostOnModel(swap.model, line, { cache: false, batch: false }),
      ["Cheapest eligible model that still meets the task's quality floor and limits, no features."],
    );
  }
  if (swap && current) {
    pushScenario(
      "routing",
      `Route ${ENGINE.routingSharePct}% of real-time requests to ${swap.model.displayName}`,
      lineCostRouting(current, swap.model, line, { cache: false, batch: false }),
      [
        `The routing share of ${ENGINE.routingSharePct}% is an explicit documented engine assumption — it is not inferred from this workload's data.`,
        "The batch-eligible cohort stays on the current model; only the real-time cohort is split.",
      ],
    );
  }
  if (current && usableFeatures(current, line, { cache: true, batch: false }).cache) {
    pushScenario(
      "cache",
      `Prompt caching on ${current.displayName}`,
      lineCostOnModel(current, line, { cache: true, batch: false }),
      [
        `Cache hit ratio on the repeated prefix: ${(ENGINE.cacheHitRatio * 100).toFixed(0)}% (documented assumption).`,
        `The repeated prefix is ${line.repeatedInputPrefixPct}% of the average input — it is the cacheable share, not a hit rate.`,
      ],
    );
  }
  if (current && line.batchEligiblePct > 0) {
    pushScenario(
      "batch",
      `Batch ${line.batchEligiblePct}% of requests on ${current.displayName}`,
      lineCostOnModel(current, line, { cache: false, batch: true }),
      [
        hasBatchPrice(current, line.inputTokensPerRequest)
          ? "Published batch rates apply to the batch-eligible cohort only; no cache discount is stacked on that cohort."
          : "This model has no published batch price — its batch-eligible cohort falls back to standard rates, so no batch discount is claimed.",
      ],
    );
  }
  pushScenario(
    "optimized",
    "Optimized (engine-selected)",
    optimized,
    ["Best non-double-counted combination of model move, caching and batching."],
  );

  const meterlineSim: MeterlineSim = {
    meterlineOptimizedMonthly:
      optimized !== null
        ? optimized * (1 - (ENGINE.meterlineDiscountPct / 100) * ENGINE.meterlineEligibleSpendShare)
        : null,
    meterlineIncrementalSavingsMonthly:
      optimized !== null
        ? optimized * (ENGINE.meterlineDiscountPct / 100) * ENGINE.meterlineEligibleSpendShare
        : null,
    assumption: `Simulated Meterline committed-capacity discount: ${ENGINE.meterlineDiscountPct}% off ${ENGINE.meterlineEligibleSpendShare * 100}% of optimized spend (hypothetical; excluded from the provider-price reconciliation).`,
  };

  const alreadyOptimal =
    !unpriced && savings !== null && savings <= 1e-9 && swap === null;

  const reasons: string[] = [];
  if (unpriced) {
    reasons.push(
      "The current model has no verified published price in the catalog, so this line cannot be priced or optimized. No savings are claimed.",
    );
  } else if (alreadyOptimal) {
    reasons.push(
      "No cheaper eligible model exists for this task and quality floor, and no caching or batching move reduces the cost — the current setup is already the cheapest available option.",
    );
  } else if (savings !== null && savings > 0 && best) {
    if (best.routing) {
      reasons.push(
        `The largest single move is routing ${ENGINE.routingSharePct}% of real-time requests to ${swap?.model.displayName} (documented reference share, not inferred).`,
      );
    } else if (best.key.startsWith("swap")) {
      reasons.push(`Swapping to ${swap?.model.displayName} captures the bulk of the savings.`);
    }
    if (best.features.cache) {
      reasons.push(
        `Caching the ${line.repeatedInputPrefixPct}% repeated prefix (${(ENGINE.cacheHitRatio * 100).toFixed(0)}% assumed hit rate) applies only to the real-time cohort.`,
      );
    }
    if (best.features.batch) {
      reasons.push(
        `${line.batchEligiblePct}% batch-eligible requests are priced at ${hasBatchPrice(finalModel!, line.inputTokensPerRequest) ? "the published batch rates" : "standard rates (no published batch price — no discount invented)"} and never also get a cache discount.`,
      );
    }
    if (Math.abs(residual) > 1e-9) {
      reasons.push(`Note: the per-feature contributions do not fully telescope (${residual.toFixed(4)} gap); the totals are the source of truth.`);
    }
  } else {
    reasons.push("No allowed move lowers this line's cost; the stay scenario is retained as the optimized one.");
  }

  return {
    line,
    currentModel: current,
    baselineMonthly: baseline,
    cheaperCandidate: swap,
    topOptions: candidates.slice(0, 3),
    scenarios,
    optimizedMonthly: optimized,
    optimizedCombo: best ? best.key : null,
    monthlySavings: savings,
    annualSavings: savings !== null ? savings * 12 : null,
    savingsBreakdown: { model: modelS, cache: cacheS, batch: batchS, residual },
    meterline: meterlineSim,
    reasons,
    alreadyOptimal,
    unpriced,
  };
}

/** Aggregate a full workload. Deterministic: same input → same output. */
export function analyzeWorkload(lines: readonly WorkloadLine[]): {
  lines: LineAnalysis[];
  totals: {
    baselineMonthly: number | null;
    optimizedMonthly: number | null;
    monthlySavings: number | null;
    annualSavings: number | null;
    meterlineMonthly: number | null;
    meterlineSavingsMonthly: number | null;
  };
} {
  const analyzed = lines.map(analyzeLine);
  const allPriced = analyzed.every((l) => l.baselineMonthly !== null);
  const allOptimized = analyzed.every((l) => l.optimizedMonthly !== null);
  const baseline = allPriced ? analyzed.reduce((s, l) => s + (l.baselineMonthly ?? 0), 0) : null;
  const optimized = allOptimized ? analyzed.reduce((s, l) => s + (l.optimizedMonthly ?? 0), 0) : null;
  const monthlySavings = baseline !== null && optimized !== null ? baseline - optimized : null;
  const meterlineMonthly =
    optimized !== null
      ? optimized * (1 - (ENGINE.meterlineDiscountPct / 100) * ENGINE.meterlineEligibleSpendShare)
      : null;
  return {
    lines: analyzed,
    totals: {
      baselineMonthly: baseline,
      optimizedMonthly: optimized,
      monthlySavings,
      annualSavings: monthlySavings !== null ? monthlySavings * 12 : null,
      meterlineMonthly,
      meterlineSavingsMonthly:
        optimized !== null && meterlineMonthly !== null ? optimized - meterlineMonthly : null,
    },
  };
}

// Re-exported for tests and the UI layer.
export { lineCostOnModel as lineCost, lineCostRouting as routingCost };
export { CATALOG };
export { ENGINE };