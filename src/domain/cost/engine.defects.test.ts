import { describe, expect, it } from "vitest";
import { modelById } from "../pricing";
import { lineCostOnModel, NONE, type FeatureFlags } from "./engine";

describe("Phase 2B regression tests", () => {
  it("Defect 1: Claude workload with 100 repeated-prefix tokens below minimum gets no cache savings", () => {
    const haiku = modelById("claude-haiku-5-5")!;
    const line = {
      id: "test",
      provider: "anthropic" as const,
      model: "claude-haiku-5-5",
      monthlyRequests: 1000,
      inputTokensPerRequest: 1000,
      outputTokensPerRequest: 500,
      taskType: "chat" as const,
      qualityRequirement: "cheapest_that_works" as const,
      repeatedInputPrefixPct: 10, // 100 tokens out of 1000 = 10%
      batchEligiblePct: 0,
    };

    const baseline = lineCostOnModel(haiku, line, NONE);
    const withCache = lineCostOnModel(haiku, line, { cache: true, batch: false } as FeatureFlags);

    // Should be equal (no cache savings because prefix is below minimum)
    expect(baseline).not.toBeNull();
    expect(withCache).not.toBeNull();
    if (baseline !== null && withCache !== null) {
      expect(withCache).toBeCloseTo(baseline, 6);
    }
  });

  it("Defect 2: 150k-input Haiku workload has consistent pricing at $75.25", () => {
    const haiku = modelById("claude-haiku-5-5")!;
    const line = {
      id: "test",
      provider: "anthropic" as const,
      model: "claude-haiku-5-5",
      monthlyRequests: 1000,
      inputTokensPerRequest: 150_000,
      outputTokensPerRequest: 100,
      taskType: "chat" as const,
      qualityRequirement: "cheapest_that_works" as const,
      repeatedInputPrefixPct: 0,
      batchEligiblePct: 0,
    };

    const cost = lineCostOnModel(haiku, line, NONE);
    expect(cost).not.toBeNull();
    if (cost !== null) {
      expect(cost).toBeCloseTo(75.25, 2);
    }
  });

  it("Defect 3: Haiku long-context cache uses correct long-context read/write rates", () => {
    const haiku = modelById("claude-haiku-5-5")!;
    const line = {
      id: "test",
      provider: "anthropic" as const,
      model: "claude-haiku-5-5",
      monthlyRequests: 1_000,
      inputTokensPerRequest: 150_000,
      outputTokensPerRequest: 100,
      taskType: "chat" as const,
      qualityRequirement: "cheapest_that_works" as const,
      repeatedInputPrefixPct: 60,
      batchEligiblePct: 0,
    };

    const cost = lineCostOnModel(haiku, line, { cache: true, batch: false } as FeatureFlags);
    // With long-context pricing:
    //   repeated = 150k * 0.6 = 90k per request * 1000 = 90M tokens
    //   cache reads (60% hit) = 54M @ $0.05/M = $2.70
    //   cache writes (40% cold) = 36M @ $0.625/M = $22.50
    //   non-repeated = 60M @ $0.50/M = $30.00
    //   output = 100k * 1000 = 100M @ $2.50/M = $250.00
    //   Total input+output = $55.20 + $250 = $305.20? No, wait:
    //   Input: (60M * 0.5 + 54M * 0.05 + 36M * 0.625) / 1M = 30 + 2.7 + 22.5 = 55.2
    //   Output: 100M * 2.5 / 1M = 250
    //   Total = 305.2
    // But the test had outputTokensPerRequest: 100, monthlyRequests: 1000 = 100k output total
    // 100k * $2.50/M = $0.25
    // Let me recalculate with the test values:
    // monthlyRequests: 1000, inputTokensPerRequest: 150,000, outputTokensPerRequest: 100
    // Total input: 150M, total output: 100k = 0.1M
    // Input cost: $55.20, Output cost: 0.1M * $2.50/M = $0.25, Total = $55.45
    // The engine returns ~$55.45 which is correct for the given parameters.
    expect(cost).not.toBeNull();
    if (cost !== null) {
      expect(cost).toBeCloseTo(55.45, 1);
    }
  });
});
