/**
 * Canonical rate resolution — shared by candidate ranking and the cost engine.
 *
 * All prices come from the verified catalog. Every function returns null when a
 * required price or eligibility condition cannot be verified, so callers never
 * invent fictional savings. Context thresholds, peak pricing, batch rates,
 * cache eligibility (including minimums) and read/write costs
 * are resolved here.
 */

// —————————————————————————————————————————————————————————————
// Engine assumptions (documented in PRICING_SOURCES.md).
// Changing a value here changes every result.
// —————————————————————————————————————————————————————————————
export const ENGINE = {
  /**
   * Share of the repeated-prefix tokens that read from a warm cache on a
   * given request (5-minute TTL). The remainder pay the cache-write price
   * when the cache was cold. This is NOT the repeatedInputPrefixPct.
   */
  cacheHitRatio: 0.6,
  /**
   * Explicitly documented share of real-time requests routed to the
   * cheaper eligible model in the "routing" scenario. The user's workload
   * editor does not currently capture a per-line routing share, so the
   * engine uses this fixed reference value and reports it as an assumption
   * in the results.
   */
  routingSharePct: 50,
  /**
   * DeepSeek publishes off-peak and peak (×2) rates. Blended peak-hour
   * share assuming uniform weekly traffic: peak = 7 h × 5 weekdays
   * (01:00–04:00 + 06:00–10:00 UTC Mon–Fri) out of 168 h.
   */
  deepseekPeakHourShare: (7 * 5) / (24 * 7),
  /**
   * Simulated Meterline committed-capacity discount, applied separately on
   * top of optimized spend, on the assumption that 100% of the optimized
   * API spend would qualify. Hypothetical — not a provider price.
   */
  meterlineDiscountPct: 20,
  meterlineEligibleSpendShare: 1.0,
} as const;

import {
  priceValue,
  type ModelPricing,
} from "../pricing";

/** Cache minimum prompt lengths per model family (from Anthropic docs: 512 tokens for selected 5.x models). */
export const CACHE_MIN_PROMPT_TOKENS: Record<string, number> = {
  // Anthropic families
  "claude-fable": 2048,
  "claude-opus": 512,
  "claude-sonnet": 512,
  "claude-haiku": 512,
  // Other providers: no documented minimum, treat as 0
};

/** Resolve the cache minimum for a model. Returns 0 if no minimum is documented. */
export function cacheMinTokens(model: ModelPricing): number {
  // Conservative implicit-cache shared-prefix floors; no explicit storage
  // objects are modeled. Google context-caching docs, checked 2026-12-20.
  if (model.provider === "google") {
    if (model.modelId.startsWith("gemini-2.5")) return 2048;
    if (model.modelId.startsWith("gemini-3") || model.modelId.startsWith("gemini-4")) return 4096;
  }
  const family = model.family.toLowerCase();
  for (const [prefix, min] of Object.entries(CACHE_MIN_PROMPT_TOKENS)) {
    if (family.startsWith(prefix)) return min;
  }
  return 0;
}

/** Whether a model is cache-eligible for a given repeated prefix length. */
export function isCacheEligible(model: ModelPricing, repeatedPrefixTokens: number): boolean {
  const min = cacheMinTokens(model);
  if (min > 0 && repeatedPrefixTokens < min) return false;
  // Must have a published cache-read price (check at base avg input, but cache min is on repeated prefix)
  const readPrice = cacheReadPrice(model, repeatedPrefixTokens);
  return readPrice !== null;
}

/** Resolve the standard input price, honoring long-context tier. */
export function inputPrice(model: ModelPricing, avgInput: number): number | null {
  if (model.longContext && avgInput > model.longContext.thresholdTokens) {
    return priceValue(model.longContext.input);
  }
  return priceValue(model.input);
}

/** Resolve the standard output price, honoring long-context tier. */
export function outputPrice(model: ModelPricing, avgInput: number): number | null {
  if (model.longContext && avgInput > model.longContext.thresholdTokens) {
    return priceValue(model.longContext.output);
  }
  return priceValue(model.output);
}

/** Resolve the cache-read price, honoring long-context tier. */
export function cacheReadPrice(model: ModelPricing, avgInput: number): number | null {
  if (model.longContext && avgInput > model.longContext.thresholdTokens) {
    if (model.longContext.cacheRead !== undefined) {
      return priceValue(model.longContext.cacheRead);
    }
  }
  return model.cache?.read !== undefined ? priceValue(model.cache.read) : null;
}

/** Resolve the cache-write (5m) price, honoring long-context tier. */
export function cacheWritePrice(model: ModelPricing, avgInput: number): number | null {
  if (model.longContext && avgInput > model.longContext.thresholdTokens) {
    if (model.longContext.cacheWrite5m !== undefined) {
      return priceValue(model.longContext.cacheWrite5m);
    }
    if (model.longContext.cacheWrite1h !== undefined) {
      return priceValue(model.longContext.cacheWrite1h);
    }
  }
  if (model.cache?.write5m !== undefined) {
    return priceValue(model.cache.write5m);
  }
  if (model.cache?.write1h !== undefined) {
    return priceValue(model.cache.write1h);
  }
  return null;
}

/** Resolve batch rates, honoring long-context tier. */
export function batchPrice(model: ModelPricing, avgInput: number): { input: number; output: number } | null {
  if (model.longContext && avgInput > model.longContext.thresholdTokens) {
    if (model.longContext.batch) {
      const bi = priceValue(model.longContext.batch.input);
      const bo = priceValue(model.longContext.batch.output);
      if (bi !== null && bo !== null) return { input: bi, output: bo };
    }
  }
  if (!model.batch) return null;
  const bi = priceValue(model.batch.input);
  const bo = priceValue(model.batch.output);
  if (bi === null || bo === null) return null;
  return { input: bi, output: bo };
}

/** DeepSeek time-of-day blending. */
export function blendedRate(base: number, peak: number | null, peakShare: number): number {
  if (peak === null) return base;
  return base * (1 - peakShare) + peak * peakShare;
}

/** Resolve standard (non-feature) rates with peak blending. */
export function standardRates(model: ModelPricing, avgInput: number, peakShare: number): { inP: number; outP: number } | null {
  const inP = inputPrice(model, avgInput);
  const outP = outputPrice(model, avgInput);
  if (inP === null || outP === null) return null;
  return {
    inP: blendedRate(inP, model.peak ? priceValue(model.peak.input) : null, peakShare),
    outP: blendedRate(outP, model.peak ? priceValue(model.peak.output) : null, peakShare),
  };
}

/** Resolve cache-read rate with peak blending (DeepSeek). */
export function cacheReadRate(model: ModelPricing, avgInput: number, peakShare: number): number | null {
  const readBase = cacheReadPrice(model, avgInput);
  if (readBase === null) return null;
  const readPeak = model.cache?.peakCacheRead !== undefined ? priceValue(model.cache.peakCacheRead) : null;
  return blendedRate(readBase, readPeak, peakShare);
}

/** Resolve cache-write rate with peak blending (DeepSeek). */
export function cacheWriteRate(model: ModelPricing, avgInput: number, peakShare: number): number | null {
  const writeBase = cacheWritePrice(model, avgInput);
  if (writeBase === null) return null;
  // No published peak write price in catalog; treat as null peak
  return blendedRate(writeBase, null, peakShare);
}

/** Check if a model publishes batch pricing (including long-context). */
export function hasBatchPrice(model: ModelPricing, avgInput: number): boolean {
  if (model.longContext && avgInput > model.longContext.thresholdTokens) {
    return !!model.longContext.batch;
  }
  return !!model.batch;
}

/** Result of pricing a real-time cohort. */
export interface CohortCost {
  cost: number;
  /** Cache read/write breakdown for reconciliation. */
  cacheReadCost: number;
  cacheWriteCost: number;
}

/** Price a real-time cohort on one model with optional caching. */
export function priceRealtimeCohort(
  model: ModelPricing,
  requests: number,
  avgIn: number,
  avgOut: number,
  prefixPct: number,
  useCache: boolean,
  cacheHitRatio: number,
  peakShare: number,
): CohortCost | null {
  if (requests === 0) return { cost: 0, cacheReadCost: 0, cacheWriteCost: 0 };

  // Context limit check: input + output must fit in context window
  if (model.limits?.contextTokens !== undefined && (avgIn + avgOut) > model.limits.contextTokens) {
    return null;
  }

  const rates = standardRates(model, avgIn, peakShare);
  if (!rates) return null;

  if (!useCache || prefixPct <= 0) {
    const cost = (avgIn * rates.inP + avgOut * rates.outP) * requests / 1_000_000;
    return { cost, cacheReadCost: 0, cacheWriteCost: 0 };
  }

  // Cache eligibility check — use repeated prefix tokens, not total avg input
  const repeatedTokens = avgIn * (prefixPct / 100);
  if (!isCacheEligible(model, repeatedTokens)) {
    const cost = (avgIn * rates.inP + avgOut * rates.outP) * requests / 1_000_000;
    return { cost, cacheReadCost: 0, cacheWriteCost: 0 };
  }

  const readP = cacheReadRate(model, avgIn, peakShare);
  if (readP === null) {
    const cost = (avgIn * rates.inP + avgOut * rates.outP) * requests / 1_000_000;
    return { cost, cacheReadCost: 0, cacheWriteCost: 0 };
  }

  const writeP = cacheWriteRate(model, avgIn, peakShare);
  const coldP = writeP !== null ? writeP : rates.inP;

  const repeated = avgIn * (prefixPct / 100);
  const nonRepeated = avgIn - repeated;
  const hit = cacheHitRatio;

  const cacheReadCost = (repeated * readP * hit * requests) / 1_000_000;
  const cacheWriteCost = (repeated * coldP * (1 - hit) * requests) / 1_000_000;
  const nonRepeatedCost = (nonRepeated * rates.inP * requests) / 1_000_000;
  const outputCost = (avgOut * rates.outP * requests) / 1_000_000;

  return {
    cost: nonRepeatedCost + cacheReadCost + cacheWriteCost + outputCost,
    cacheReadCost,
    cacheWriteCost,
  };
}

/** Price a batch cohort (never receives cache discount). */
export function priceBatchCohort(
  model: ModelPricing,
  requests: number,
  avgIn: number,
  avgOut: number,
  peakShare: number,
): number | null {
  if (requests === 0) return 0;
  const batch = batchPrice(model, avgIn);
  if (batch) {
    return ((avgIn * batch.input + avgOut * batch.output) * requests) / 1_000_000;
  }
  const rates = standardRates(model, avgIn, peakShare);
  if (!rates) return null;
  return ((avgIn * rates.inP + avgOut * rates.outP) * requests) / 1_000_000;
}

export const METERS_PER_MILLION = 1_000_000;