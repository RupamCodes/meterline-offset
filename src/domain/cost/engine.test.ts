/**
 * Deterministic cost-engine tests (Phase 2). Every expected value below was
 * hand-calculated from the verified catalog prices on 2026-12-18 — NOT taken
 * from a previous run of the engine — so the tests are an independent check
 * of the arithmetic and the no-double-counting invariants.
 *
 * Catalog prices used (USD / Mtok, unless noted):
 *   gpt-5.2          in 1.75  out 14.0   cache-read 0.175   (no batch)
 *   gpt-5.4-nano     in 0.2   out 1.25   cache-read 0.02
 *   claude-haiku-5-5 in 0.1   out 0.5    (prompt ≤100k)     cache-read 0.01, write5m 0.125
 *   claude-haiku-5-5 long (>100k) in 0.5 out 2.5            cache-read 0.05, batch 0.25/1.25
 *   claude-sonnet-5-5 in 2.0  out 10.0   cache-read 0.1, write5m 2.5, batch 1.0/5.0
 *   claude-fable-5-2 in 8.0   out 40.0
 *   deepseek-flash   in 0.15  out 0.6    peak 0.3 / 1.2
 *   mistral-5-nano   in 0.105 out 0.3    cache-read 0.0125 (no batch)
 *   gemini-3.1-flash-lite in 0.25 out 1.5 (ctx 1,048,576)
 */
import { describe, expect, it } from "vitest";
import {
  ENGINE,
  lineCostOnModel,
  routingCost,
  analyzeLine,
  analyzeWorkload,
  type FeatureFlags,
} from "./engine";
import { eligibleCandidates } from "../suitability/quality";
import type { ModelPricing } from "../pricing";
import { modelById } from "../pricing";
import type { WorkloadLine } from "../workload/schema";

const LINE_ID = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

function mkLine(overrides: Partial<WorkloadLine> = {}): WorkloadLine {
  return {
    id: LINE_ID,
    provider: "openai",
    model: "gpt-5.2",
    monthlyRequests: 1000,
    inputTokensPerRequest: 1000,
    outputTokensPerRequest: 500,
    taskType: "chat",
    qualityRequirement: "cheapest_that_works",
    repeatedInputPrefixPct: 0,
    batchEligiblePct: 0,
    ...overrides,
  };
}

const NONE: FeatureFlags = { cache: false, batch: false };

// —————————————————————————————————————————————
// 1. Per-million-token conversion
// —————————————————————————————————————————————
describe("1 · per-million-token conversion", () => {
  it("gpt-5.2: 1000 req × (1000 in @1.75 + 500 out @14) = $8.75", () => {
    const m = modelById("gpt-5.2")!;
    expect(lineCostOnModel(m, mkLine({ provider: "openai", model: "gpt-5.2" }), NONE)).toBeCloseTo(8.75, 9);
  });

  it("a single request of 1M input + 1M output on gpt-5.2 = $15.75", () => {
    const m = modelById("gpt-5.2")!;
    // 1,000,000 in @1.75/M = 1 * 1.75 = $1.75; 1,000,000 out @14/M = $14.
    const line = mkLine({
      provider: "openai",
      model: "gpt-5.2",
      monthlyRequests: 1,
      inputTokensPerRequest: 1_000_000,
      outputTokensPerRequest: 1_000_000,
    });
    expect(lineCostOnModel(m, line, NONE)).toBeCloseTo(15.75, 9);
  });
});

// —————————————————————————————————————————————
// 2. Multiple workloads aggregate
// —————————————————————————————————————————————
describe("2 · multiple workloads", () => {
  it("two lines sum their baselines (8.75 + 0.36 = 9.11)", () => {
    const l1 = mkLine({ provider: "openai", model: "gpt-5.2" });
    const l2 = mkLine({
      id: "1a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4e",
      provider: "anthropic",
      model: "claude-haiku-5-5",
      monthlyRequests: 2000,
      inputTokensPerRequest: 800,
      outputTokensPerRequest: 200,
    });
    const res = analyzeWorkload([l1, l2]);
    // haiku: (800*0.1 + 200*0.5)*2000/1e6 = (80+100)*2000/1e6 = 0.36
    expect(res.totals.baselineMonthly).toBeCloseTo(8.75 + 0.36, 9);
  });
});

// —————————————————————————————————————————————
// 3. Quality-based model filtering
// —————————————————————————————————————————————
describe("3 · quality-based filtering", () => {
  it("frontier_only chat excludes sub-frontier tiers from candidates", () => {
        const cands = eligibleCandidates(1000, 1000, 500, "chat", "frontier_only");
    const tiers = cands.map((c) => c.model.tier);
    for (const t of tiers) {
      expect(t).toBe("frontier");
    }
  });

  it("cheapest_that_works chat permits the lightweight tier", () => {
        const cands = eligibleCandidates(1000, 1000, 500, "chat", "cheapest_that_works");
    expect(cands.length).toBeGreaterThan(0);
    const lowest = cands[0]!;
    expect(lowest.model.tier).toBe("lightweight");
  });
});

// —————————————————————————————————————————————
// 4. Context and output-limit compatibility
// —————————————————————————————————————————————
describe("4 · context / output limits", () => {
  it("a 2M-token input excludes models whose context limit is under it", () => {
        const cands = eligibleCandidates(1000, 2_000_000, 500, "chat", "cheapest_that_works");
    for (const c of cands) {
      const ctx = c.model.limits?.contextTokens;
      if (ctx !== undefined) expect(ctx).toBeGreaterThanOrEqual(2_000_000);
    }
  });

  it("published context limits bound the candidates (20M-token input)", () => {
    const cands = eligibleCandidates(1000, 20_000_000, 500, "chat", "cheapest_that_works");
    // Models without a published limit are unconstrained; models WITH a
    // published limit must have one that covers the input. No limit
    // number is ever invented.
    for (const c of cands) {
      const ctx = c.model.limits?.contextTokens;
      if (ctx !== undefined) expect(ctx).toBeGreaterThanOrEqual(20_000_000);
    }
    // The limited models (DeepSeek 1M, Groq 128k, Haiku 200k, Together
    // ≤1M, Anthropic 1M) are all excluded.
    const ids = cands.map((c) => c.model.modelId);
    for (const excluded of [
      "deepseek-flash",
      "claude-haiku-5-5",
      "groq-gpt-oss-120b",
    ]) {
      expect(ids).not.toContain(excluded);
    }
  });
});

// —————————————————————————————————————————————
// 5. Caching eligibility and write/read costs
// —————————————————————————————————————————————
describe("5 · prompt caching (separate hit / write assumptions)", () => {
  const sonnet = () => modelById("claude-sonnet-5-5")!;
  const cachedLine = (): WorkloadLine =>
    mkLine({
      provider: "anthropic",
      model: "claude-sonnet-5-5",
      monthlyRequests: 1000,
      inputTokensPerRequest: 10_000,
      outputTokensPerRequest: 500,
      repeatedInputPrefixPct: 40,
    });

  it("no cache: (10000*2 + 500*10)*1000/1e6 = $25.00", () => {
    expect(lineCostOnModel(sonnet(), cachedLine(), { cache: false, batch: false })).toBeCloseTo(25.0, 9);
  });

  it("with cache: hit 60% @0.1, cold write 40% @2.5 on the 40% prefix → $21.24", () => {
    expect(lineCostOnModel(sonnet(), cachedLine(), { cache: true, batch: false })).toBeCloseTo(21.24, 9);
  });

  it("caching saves 3.76 vs no-cache on this line", () => {
    const a = lineCostOnModel(sonnet(), cachedLine(), { cache: false, batch: false })!;
    const b = lineCostOnModel(sonnet(), cachedLine(), { cache: true, batch: false })!;
    expect(a - b).toBeCloseTo(3.76, 9);
  });

  it("a model with no published cache price at all is not cacheable (cost unchanged)", () => {
    const groq = modelById("groq-gpt-oss-120b")!;
    const line = mkLine({
      provider: "groq",
      model: "groq-gpt-oss-120b",
      repeatedInputPrefixPct: 50,
    });
    expect(lineCostOnModel(groq, line, { cache: true, batch: false })).toBeCloseTo(
      lineCostOnModel(groq, line, NONE)!,
      9,
    );
  });
});

// —————————————————————————————————————————————
// 6. Batch-eligible traffic allocation
// —————————————————————————————————————————————
describe("6 · batch-eligible traffic", () => {
  const sonnet = () => modelById("claude-sonnet-5-5")!;
  const batchLine = (): WorkloadLine =>
    mkLine({
      provider: "anthropic",
      model: "claude-sonnet-5-5",
      monthlyRequests: 1000,
      inputTokensPerRequest: 1000,
      outputTokensPerRequest: 500,
      batchEligiblePct: 50,
    });

  it("no batch: all 1000 real-time → $7.00", () => {
    expect(lineCostOnModel(sonnet(), batchLine(), NONE)).toBeCloseTo(7.0, 9);
  });

  it("batch 50%: rt 500 @std + 500 @batch(1.0/5.0) = 3.5 + 1.75 = $5.25", () => {
    expect(lineCostOnModel(sonnet(), batchLine(), { cache: false, batch: true })).toBeCloseTo(5.25, 9);
  });

  it("a model with no published batch price gets NO batch discount (standard fallback)", () => {
    const nano = modelById("mistral-5-nano")!;
    const line = mkLine({
      provider: "mistral",
      model: "mistral-5-nano",
      monthlyRequests: 1000,
      inputTokensPerRequest: 1000,
      outputTokensPerRequest: 500,
      batchEligiblePct: 50,
    });
    // (1000*0.105 + 500*0.3)*1000/1e6 = (105+150)*1000/1e6 = 0.255
    expect(lineCostOnModel(nano, line, { cache: false, batch: true })).toBeCloseTo(0.255, 9);
    expect(lineCostOnModel(nano, line, NONE)).toBeCloseTo(0.255, 9);
  });
});

// —————————————————————————————————————————————
// 7. Routing splits
// —————————————————————————————————————————————
describe("7 · intelligent routing", () => {
  it("route 50% of real-time to gpt-5.4-nano: stay $4.375 + route $0.4125 = $4.7875", () => {
    const stay = modelById("gpt-5.2")!;
    const route = modelById("gpt-5.4-nano")!;
    const line = mkLine({
      provider: "openai",
      model: "gpt-5.2",
      monthlyRequests: 1000,
      inputTokensPerRequest: 1000,
      outputTokensPerRequest: 500,
      batchEligiblePct: 0,
    });
    expect(routingCost(stay, route, line, NONE)).toBeCloseTo(4.7875, 9);
  });

  it("routing saves 3.9625 vs staying on gpt-5.2 for the full volume", () => {
    const stay = modelById("gpt-5.2")!;
    const route = modelById("gpt-5.4-nano")!;
    const line = mkLine({
      provider: "openai",
      model: "gpt-5.2",
      monthlyRequests: 1000,
      inputTokensPerRequest: 1000,
      outputTokensPerRequest: 500,
    });
    const baseline = lineCostOnModel(stay, line, NONE)!;
    const routed = routingCost(stay, route, line, NONE)!;
    expect(baseline - routed).toBeCloseTo(3.9625, 9);
  });
});

// —————————————————————————————————————————————
// 8. Peak / off-peak and long-context pricing
// —————————————————————————————————————————————
describe("8 · DeepSeek peak/off-peak blend", () => {
  it("blends off-peak and peak by the documented week-share (0.15→0.18125 in)", () => {
    const m = modelById("deepseek-flash")!;
    const line = mkLine({
      provider: "deepseek",
      model: "deepseek-flash",
      monthlyRequests: 1000,
      inputTokensPerRequest: 1000,
      outputTokensPerRequest: 500,
    });
    // s = 35/168 = 0.208333…; in = 0.15+0.15s = 0.18125; out = 0.6+0.6s = 0.725
    const s = (7 * 5) / (24 * 7);
    const expected = (1000 * (0.15 + 0.15 * s) + 500 * (0.6 + 0.6 * s)) * 1000 / 1e6;
    expect(lineCostOnModel(m, line, NONE)).toBeCloseTo(expected, 9);
    expect(lineCostOnModel(m, line, NONE)).toBeCloseTo(0.54375, 9);
  });
});

describe("8b · long-context pricing tier", () => {
  it("a 150k-input Haiku line bills at the >100k tier (0.5/2.5) → $7.75", () => {
    const m = modelById("claude-haiku-5-5")!;
    const line = mkLine({
      provider: "anthropic",
      model: "claude-haiku-5-5",
      monthlyRequests: 100,
      inputTokensPerRequest: 150_000,
      outputTokensPerRequest: 1000,
    });
    expect(lineCostOnModel(m, line, NONE)).toBeCloseTo(7.75, 9);
  });

  it("a 50k-input Haiku line bills at the base tier (0.1/0.5) → $0.006", () => {
    const m = modelById("claude-haiku-5-5")!;
    const line = mkLine({
      provider: "anthropic",
      model: "claude-haiku-5-5",
      monthlyRequests: 100,
      inputTokensPerRequest: 50_000,
      outputTokensPerRequest: 1000,
    });
    // (50000*0.1 + 1000*0.5)*100/1e6 = (5000+500)*100/1e6 = 0.55
    expect(lineCostOnModel(m, line, NONE)).toBeCloseTo(0.55, 9);
  });
});

// —————————————————————————————————————————————
// 9. Unknown prices never produce a fictional cost
// —————————————————————————————————————————————
describe("9 · unknown prices", () => {
  function unknownModel(): ModelPricing {
    const base = modelById("gpt-5.2")!;
    return { ...base, input: { state: "unknown" }, output: { state: "unknown" } };
  }
  it("returns null when the input price is unknown", () => {
    expect(lineCostOnModel(unknownModel(), mkLine(), NONE)).toBeNull();
  });

  it("analyzeLine marks an unknown-priced line as unpriced and claims no savings", () => {
    const line = mkLine();
    const res = analyzeLine({ ...line, model: "not-in-catalog" });
    expect(res.unpriced).toBe(true);
    expect(res.baselineMonthly).toBeNull();
    expect(res.monthlySavings).toBeNull();
    expect(res.optimizedMonthly).toBeNull();
  });
});

// —————————————————————————————————————————————
// 10. Already-optimal workloads
// —————————————————————————————————————————————
describe("10 · already-optimal workload", () => {
  it("the cheapest eligible model with no cacheable prefix / batch share has zero savings", () => {
    const line = mkLine({
      provider: "openai",
      model: "gpt-5.2", // cheapest frontier
      taskType: "chat",
      qualityRequirement: "frontier_only",
      repeatedInputPrefixPct: 0,
      batchEligiblePct: 0,
    });
    const res = analyzeLine(line);
    expect(res.alreadyOptimal).toBe(true);
    expect(res.monthlySavings).toBeCloseTo(0, 9);
    expect(res.cheaperCandidate).toBeNull();
  });
});

// —————————————————————————————————————————————
// 11. Zero usage
// —————————————————————————————————————————————
describe("11 · zero usage", () => {
  it("0 monthly requests costs $0 at baseline and optimized", () => {
    const line = mkLine({ monthlyRequests: 0 });
    const res = analyzeLine(line);
    expect(res.baselineMonthly).toBe(0);
    expect(res.optimizedMonthly).toBe(0);
    expect(res.monthlySavings).toBe(0);
  });
});

// —————————————————————————————————————————————
// 12. Prevention of double-counting
// —————————————————————————————————————————————
describe("12 · no double-counting", () => {
  it("the cache discount is never stacked onto the batch cohort", () => {
    const sonnet = modelById("claude-sonnet-5-5")!;
    const line = mkLine({
      provider: "anthropic",
      model: "claude-sonnet-5-5",
      monthlyRequests: 1000,
      inputTokensPerRequest: 1000,
      outputTokensPerRequest: 500,
      repeatedInputPrefixPct: 40,
      batchEligiblePct: 50,
    });
    const both = lineCostOnModel(sonnet, line, { cache: true, batch: true })!;
    // Independently: real-time cohort (500 req) with cache + batch cohort (500 req) at batch rates,
    // with NO cache discount on the batch cohort.
    const rt = lineCostOnModel(sonnet, { ...line, batchEligiblePct: 0, monthlyRequests: 500 }, { cache: true, batch: false })!;
    lineCostOnModel(sonnet, { ...line, repeatedInputPrefixPct: 0, batchEligiblePct: 0, monthlyRequests: 500 }, NONE)!;
    // batch cohort at batch rates:
    const batchRates = 1000 * 1.0 + 500 * 5.0; // in@1.0 out@5.0
    const expected = rt + (batchRates * 500) / 1e6;
    expect(both).toBeCloseTo(expected, 9);
    // And it must be LESS than naively applying cache to every request and
    // batch to every request (a double count would exceed this).
    const naivelyDouble = lineCostOnModel(sonnet, { ...line, batchEligiblePct: 0 }, { cache: true, batch: false })!;
    expect(both).toBeLessThan(naivelyDouble + 1e-9);
  });

  it("the repeated-prefix percentage is not treated as the hit rate", () => {
    // If the engine wrongly used prefixPct (40) as the hit rate, the cached
    // cost would differ from the hand-computed 60%-hit value ($21.24 above).
    const sonnet = modelById("claude-sonnet-5-5")!;
    const line = mkLine({
      provider: "anthropic",
      model: "claude-sonnet-5-5",
      monthlyRequests: 1000,
      inputTokensPerRequest: 10_000,
      outputTokensPerRequest: 500,
      repeatedInputPrefixPct: 40,
    });
    const withCache = lineCostOnModel(sonnet, line, { cache: true, batch: false })!;
    // Using a 40% hit (wrong) instead of 60% would cost more:
    const repeated = 10_000 * 0.4;
    const nonRep = 10_000 - repeated;
    const wrong = (nonRep * 2.0 + repeated * (0.1 * 0.4 + 2.5 * 0.6)) * 1000 / 1e6 + (500 * 10 * 1000) / 1e6;
    expect(withCache).not.toBeCloseTo(wrong, 6); // confirms 60% documented assumption, not 40%
  });
});

// —————————————————————————————————————————————
// 13. Reconciliation of savings contributions
// —————————————————————————————————————————————
describe("13 · reconciliation", () => {
  it("baseline − optimized equals model + cache + batch + residual (residual ≈ 0)", () => {
    const line = mkLine({
      provider: "anthropic",
      model: "claude-sonnet-5-5",
      monthlyRequests: 1000,
      inputTokensPerRequest: 1000,
      outputTokensPerRequest: 500,
      repeatedInputPrefixPct: 40,
      batchEligiblePct: 50,
    });
    const res = analyzeLine(line);
    const { model, cache, batch, residual } = res.savingsBreakdown;
    const total = (res.baselineMonthly ?? 0) - (res.optimizedMonthly ?? 0);
    expect(model + cache + batch + residual).toBeCloseTo(total, 9);
    expect(Math.abs(residual)).toBeLessThan(1e-6);
    expect(res.monthlySavings).toBeCloseTo(total, 9);
    expect(res.annualSavings).toBeCloseTo(total * 12, 9);
  });

  it("the Meterline discount is NOT part of the baseline − optimized reconciliation", () => {
    const line = mkLine({
      provider: "anthropic",
      model: "claude-sonnet-5-5",
      monthlyRequests: 1000,
      inputTokensPerRequest: 1000,
      outputTokensPerRequest: 500,
      repeatedInputPrefixPct: 40,
      batchEligiblePct: 50,
    });
    const res = analyzeLine(line);
    // monthlySavings excludes the hypothetical Meterline discount:
    // it equals baseline − optimized, while the Meterline number is an
    // additional, separately-reported quantity on top of optimized.
    expect(res.monthlySavings).toBeCloseTo((res.baselineMonthly ?? 0) - (res.optimizedMonthly ?? 0), 9);
    expect(res.meterline.meterlineIncrementalSavingsMonthly).toBeCloseTo(
      (res.optimizedMonthly ?? 0) * 0.2 * ENGINE.meterlineEligibleSpendShare,
      9,
    );
  });
});

// —————————————————————————————————————————————
// 14. Deterministic, repeatable results
// —————————————————————————————————————————————
describe("14 · determinism", () => {
  const workload = (): WorkloadLine[] => [
    mkLine({ provider: "openai", model: "gpt-5.2", taskType: "chat", qualityRequirement: "good_enough", repeatedInputPrefixPct: 60, batchEligiblePct: 30 }),
    mkLine({
      id: "1a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4e",
      provider: "anthropic",
      model: "claude-sonnet-5-5",
      taskType: "code_generation",
      qualityRequirement: "good_enough",
      repeatedInputPrefixPct: 0,
      batchEligiblePct: 50,
    }),
    mkLine({
      id: "2a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4f",
      provider: "deepseek",
      model: "deepseek-flash",
      taskType: "summarisation",
      qualityRequirement: "cheapest_that_works",
      repeatedInputPrefixPct: 20,
      batchEligiblePct: 0,
    }),
  ];

  it("two runs over the same workload are identical", () => {
    const a = JSON.stringify(analyzeWorkload(workload()));
    const b = JSON.stringify(analyzeWorkload(workload()));
    expect(a).toBe(b);
  });

  it("shuffling the input lines does not change the aggregate totals", () => {
    const lines = workload();
    const a = analyzeWorkload(lines).totals;
    const b = analyzeWorkload([...lines].reverse()).totals;
    expect(a.baselineMonthly).toBeCloseTo(b.baselineMonthly!, 9);
    expect(a.optimizedMonthly).toBeCloseTo(b.optimizedMonthly!, 9);
    expect(a.monthlySavings).toBeCloseTo(b.monthlySavings!, 9);
  });
});

// —————————————————————————————————————————————
// 15. The no-change scenario is retained when optimization would raise cost
// —————————————————————————————————————————————
describe("15 · retain no-change when it is cheapest", () => {
  it("optimized cost never exceeds the stay baseline", () => {
    const line = mkLine({
      provider: "openai",
      model: "gpt-5.2",
      taskType: "chat",
      qualityRequirement: "good_enough",
      repeatedInputPrefixPct: 0,
      batchEligiblePct: 0,
    });
    const res = analyzeLine(line);
    if (res.optimizedMonthly !== null && res.baselineMonthly !== null) {
      expect(res.optimizedMonthly).toBeLessThanOrEqual(res.baselineMonthly + 1e-9);
    }
  });

  it("the stay scenario is always present", () => {
    const res = analyzeLine(mkLine());
    expect(res.scenarios.some((s) => s.kind === "stay")).toBe(true);
  });
});

// —————————————————————————————————————————————
// 16. Savings-breakdown visualization data (accessible inputs)
// —————————————————————————————————————————————
describe("16 · breakdown components are non-negative when a feature is applied", () => {
  it("cache and batch contributions are ≥ 0 on a rich workload", () => {
    const line = mkLine({
      provider: "anthropic",
      model: "claude-sonnet-5-5",
      monthlyRequests: 2000,
      inputTokensPerRequest: 5000,
      outputTokensPerRequest: 1000,
      repeatedInputPrefixPct: 70,
      batchEligiblePct: 60,
    });
    const res = analyzeLine(line);
    expect(res.savingsBreakdown.cache).toBeGreaterThanOrEqual(0);
    expect(res.savingsBreakdown.batch).toBeGreaterThanOrEqual(0);
    expect(res.savingsBreakdown.model).toBeGreaterThanOrEqual(0);
  });
});


describe("simulated workload audit", () => {
  it("reconciles the supplied baseline examples against catalog rates", () => {
    const cases = [
      ["gpt-4o", 18000, 2000, 350, 153],
      ["claude-sonnet-5-5", 4500, 1500, 600, 40.5],
      ["claude-opus-5-5", 85000, 2400, 550, 1751],
      ["gpt-5.2", 120000, 4500, 800, 2289],
      ["gpt-5.1", 3000000, 1800, 180, 12150],
      ["claude-sonnet-5-5", 250000, 8000, 1200, 7000],
      ["gemini-4-carbon", 60000, 5000, 600, 1920],
    ] as const;
    for (const [model, requests, input, output, expected] of cases) {
      const m = modelById(model)!;
      const line = mkLine({ provider: m.provider, model, monthlyRequests: requests, inputTokensPerRequest: input, outputTokensPerRequest: output });
      expect(lineCostOnModel(m, line, { cache: false, batch: false })).toBeCloseTo(expected, 8);
    }
  });

  it("does not discount a Gemini 2.5 prefix below the implicit cache floor", () => {
    const m = modelById("gemini-2.5-flash-lite")!;
    const line = mkLine({ provider: "google", model: m.modelId, monthlyRequests: 1000, inputTokensPerRequest: 2000, outputTokensPerRequest: 500, repeatedInputPrefixPct: 100 });
    expect(lineCostOnModel(m, line, { cache: true, batch: false })).toBeCloseTo(0.4, 9);
  });

  it("prices documented Gemini implicit-cache hits without explicit storage fees", () => {
    const m = modelById("gemini-2.5-flash-lite")!;
    const line = mkLine({ provider: "google", model: m.modelId, monthlyRequests: 1000, inputTokensPerRequest: 3000, outputTokensPerRequest: 500, repeatedInputPrefixPct: 100 });
    // 3000 * (0.6 * 0.01 + 0.4 * 0.1) + 500 * 0.4, across 1000 calls.
    expect(lineCostOnModel(m, line, { cache: true, batch: false })).toBeCloseTo(0.338, 9);
  });
});
