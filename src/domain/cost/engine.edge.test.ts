/**
 * Phase 2B edge-case regression tests.
 * Each expected value was hand-calculated from verified catalog prices.
 */
import { describe, expect, it } from "vitest";
import { modelById } from "../pricing";
import { lineCostOnModel, lineCostRouting, NONE, type FeatureFlags } from "./engine";
import { eligibleCandidates } from "../suitability/quality";

describe("Phase 2B edge-case regressions", () => {
  // —————————————————————————————————————————————
  // 1. Sonnet 5.5: 100k req, 2k input, 0 output, 5% prefix (100 tokens)
  //    100 < 512 minimum → no cache savings. Baseline = $400.
  // —————————————————————————————————————————————
  it("Sonnet 5.5: 100-token repeated prefix (below 512 min) yields no cache savings", () => {
    const sonnet = modelById("claude-sonnet-5-5")!;
    const line = {
      id: "test",
      provider: "anthropic" as const,
      model: "claude-sonnet-5-5",
      monthlyRequests: 100_000,
      inputTokensPerRequest: 2_000,
      outputTokensPerRequest: 0,
      taskType: "chat" as const,
      qualityRequirement: "cheapest_that_works" as const,
      repeatedInputPrefixPct: 5, // 100 tokens out of 2000
      batchEligiblePct: 0,
    };

    const baseline = lineCostOnModel(sonnet, line, NONE)!;
    const withCache = lineCostOnModel(sonnet, line, { cache: true, batch: false } as FeatureFlags)!;

    expect(baseline).toBeCloseTo(400, 2);        // 100k * 2000 * $2.00 / 1M = $400
    expect(withCache).toBeCloseTo(baseline, 2); // No cache savings (prefix < 512)
  });

  // —————————————————————————————————————————————
  // 2. Sonnet 5.5: 100k req, 512 input, 0 output, 100% prefix.
  //    512 >= 512 minimum → cache eligible.
  //    512 input * 100k = 51.2M tokens.
  //    Repeated = 51.2M, Non-repeated = 0.
  //    Hit 60% @ $0.10 = 30.72M * 0.10/1M = $3.072
  //    Cold 40% @ $2.50 = 20.48M * 2.50/1M = $51.20
  //    Total = $54.272
  // —————————————————————————————————————————————
  it("Sonnet 5.5: 512-token repeated prefix (at 512 min) enables caching", () => {
    const sonnet = modelById("claude-sonnet-5-5")!;
    const line = {
      id: "test",
      provider: "anthropic" as const,
      model: "claude-sonnet-5-5",
      monthlyRequests: 100_000,
      inputTokensPerRequest: 512,
      outputTokensPerRequest: 0,
      taskType: "chat" as const,
      qualityRequirement: "cheapest_that_works" as const,
      repeatedInputPrefixPct: 100,
      batchEligiblePct: 0,
    };

    const baseline = lineCostOnModel(sonnet, line, NONE)!;
    const withCache = lineCostOnModel(sonnet, line, { cache: true, batch: false } as FeatureFlags)!;

    expect(baseline).toBeCloseTo(102.4, 2); // 100k * 512 * $2.00 / 1M = $102.40
    expect(withCache).toBeCloseTo(54.272, 2);
  });

  // —————————————————————————————————————————————
  // 3. DeepSeek V4 Pro: 100k req, 2k input, 100 output.
  //    DeepSeek peak blend: 35/168 = 20.833% peak hours.
  //    Off-peak: in $0.66, out $1.98
  //    Peak: in $1.32, out $3.96
  //    Blended in = 0.66 * (1 - 35/168) + 1.32 * 35/168 = 0.66 * 133/168 + 1.32 * 35/168
  //               = 87.78/168 + 46.2/168 = 133.98/168 = 0.7975
  //    Blended out = 1.98 * 133/168 + 3.96 * 35/168 = 263.34/168 + 138.6/168 = 401.94/168 = 2.3925
  //    Cost = 100k * (2000 * 0.7975 + 100 * 2.3925) / 1M
  //         = 100k * (1595 + 239.25) / 1M = 100k * 1834.25 / 1M = $183.425
  // —————————————————————————————————————————————
  it("DeepSeek V4 Pro: peak/off-peak blended pricing", () => {
    const deepseek = modelById("deepseek-v4-pro")!;
    const line = {
      id: "test",
      provider: "deepseek" as const,
      model: "deepseek-v4-pro",
      monthlyRequests: 100_000,
      inputTokensPerRequest: 2_000,
      outputTokensPerRequest: 100,
      taskType: "chat" as const,
      qualityRequirement: "cheapest_that_works" as const,
      repeatedInputPrefixPct: 0,
      batchEligiblePct: 0,
    };

    const cost = lineCostOnModel(deepseek, line, NONE)!;
    expect(cost).toBeCloseTo(183.425, 2);
  });

  // —————————————————————————————————————————————
  // 4. Haiku 5.5: 199k input + 2k output = 201k total > 200k context limit.
  //    Should be rejected as incompatible (unpriced).
  // —————————————————————————————————————————————
  it("Haiku 5.5: 199k input + 2k output exceeds 200k context limit", () => {
    const haiku = modelById("claude-haiku-5-5")!;
    const line = {
      id: "test",
      provider: "anthropic" as const,
      model: "claude-haiku-5-5",
      monthlyRequests: 1000,
      inputTokensPerRequest: 199_000,
      outputTokensPerRequest: 2_000,
      taskType: "chat" as const,
      qualityRequirement: "cheapest_that_works" as const,
      repeatedInputPrefixPct: 0,
      batchEligiblePct: 0,
    };

    const cost = lineCostOnModel(haiku, line, NONE);
    expect(cost).toBeNull(); // Exceeds 200k context limit
  });

  // —————————————————————————————————————————————
  // 5. DeepSeek V4 Pro: candidate standard pricing matches peak-blended baseline.
  // —————————————————————————————————————————————
  it("DeepSeek V4 Pro: candidate standard pricing matches peak-blended baseline ($183.425)", () => {
    const deepseek = modelById("deepseek-v4-pro")!;
    const line = {
      id: "test",
      provider: "deepseek" as const,
      model: "deepseek-v4-pro",
      monthlyRequests: 100_000,
      inputTokensPerRequest: 2_000,
      outputTokensPerRequest: 100,
      taskType: "chat" as const,
      qualityRequirement: "cheapest_that_works" as const,
      repeatedInputPrefixPct: 0,
      batchEligiblePct: 0,
    };

    const candidates = eligibleCandidates(
      line.monthlyRequests,
      line.inputTokensPerRequest,
      line.outputTokensPerRequest,
      line.taskType,
      line.qualityRequirement,
    );

    const cand = candidates.find((c) => c.model.modelId === "deepseek-v4-pro");
    expect(cand).not.toBeNull();
    expect(cand!.standardMonthly).not.toBeNull();
    if (cand!.standardMonthly !== null) {
      expect(cand!.standardMonthly).toBeCloseTo(183.425, 2);
    }
  });
});
