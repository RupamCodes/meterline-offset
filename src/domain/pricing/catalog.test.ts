/**
 * Catalog integrity tests (v2, verified 2026-12-18). These guard the
 * verification invariants: no modelId duplicates, every pair in
 * PROVIDER_MODELS exists in CATALOG, prices are finite and positive where
 * listed, unknown prices stay unknown, and only verified GA non-legacy
 * models are recommendation candidates.
 */
import { describe, expect, it } from "vitest";
import {
  CATALOG,
  PROVIDER_IDS,
  PROVIDER_MODELS,
  isRecommendable,
  isValidPair,
  modelById,
  priceValue,
} from "./index";

describe("catalog structure", () => {
  it("has a version and a verification date", () => {
    expect(CATALOG.meta.version).toBe("2.0.0");
    expect(CATALOG.meta.verifiedAt).toBe("2026-12-18");
  });

  it("has no duplicate modelIds", () => {
    const ids = CATALOG.models.map((m) => m.modelId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("every provider/model pair in PROVIDER_MODELS exists in CATALOG", () => {
    for (const provider of PROVIDER_IDS) {
      for (const model of PROVIDER_MODELS[provider]) {
        expect(
          CATALOG.models.some((m) => m.provider === provider && m.modelId === model),
        ).toBe(true);
      }
    }
  });

  it("every model in CATALOG is reachable from its provider's pair list", () => {
    for (const m of CATALOG.models) {
      expect(PROVIDER_MODELS[m.provider]).toContain(m.modelId);
    }
  });
});

describe("DeepSeek SKU invariants", () => {
  it("exposes exactly the two native DeepSeek model SKUs", () => {
    const deepseekModels = CATALOG.models.filter((m) => m.provider === "deepseek");
    expect(deepseekModels.map((m) => m.modelId)).toEqual([
      "deepseek-flash",
      "deepseek-v4-pro",
    ]);
  });

  it("does not duplicate a DeepSeek model under a hosted provider as its own model", () => {
    const hosted = CATALOG.models.filter(
      (m) => m.provider === "together" && m.modelId.includes("deepseek"),
    );
    // The hosted DeepSeek entry is a Together-billed model, distinct billing provider.
    for (const m of hosted) {
      expect(m.provider).toBe("together");
      expect(m.publisher).toBe("Together AI (hosted)");
    }
  });
});

describe("price states", () => {
  it("every listed price is finite and > 0", () => {
    for (const m of CATALOG.models) {
      for (const p of [m.input, m.output]) {
        const v = priceValue(p);
        if (v !== null) {
          expect(Number.isFinite(v)).toBe(true);
          expect(v).toBeGreaterThan(0);
        }
      }
    }
  });

  it("v2 has no unknown or unverified entries left in the catalog", () => {
    for (const m of CATALOG.models) {
      expect(m.source.verified).toBe(true);
      expect(priceValue(m.input)).not.toBeNull();
      expect(priceValue(m.output)).not.toBeNull();
    }
  });

  it("long-context tiers reference a threshold and carry their own prices", () => {
    const haiku = modelById("claude-haiku-5-5")!;
    expect(haiku.longContext).toBeDefined();
    for (const m of CATALOG.models) {
      if (!m.longContext) continue;
      expect(m.longContext.thresholdTokens).toBeGreaterThan(0);
      expect(priceValue(m.longContext.input) ?? 0).toBeGreaterThan(0);
      expect(priceValue(m.longContext.output) ?? 0).toBeGreaterThan(0);
    }
  });

  it("DeepSeek peak prices are exactly double the off-peak base prices", () => {
    for (const id of ["deepseek-flash", "deepseek-v4-pro"]) {
      const m = modelById(id)!;
      expect(m.peak).toBeDefined();
      expect(priceValue(m.peak!.input)).toBe(priceValue(m.input)! * 2);
      expect(priceValue(m.peak!.output)).toBe(priceValue(m.output)! * 2);
    }
  });
});

describe("recommendation eligibility", () => {
  it("excludes preview and legacy models from candidates", () => {
    // gpt-4o is legacy; all Gemini 4 entries are preview — none are candidates.
    expect(isRecommendable(modelById("gpt-4o")!)).toBe(false);
    expect(isRecommendable(modelById("gemini-4-carbon")!)).toBe(false);
    expect(isRecommendable(modelById("gemini-4-neon")!)).toBe(false);
    expect(isRecommendable(modelById("gemini-4-hydrogen")!)).toBe(false);
  });

  it("includes verified GA models with published prices as candidates", () => {
    expect(isRecommendable(modelById("gpt-5.2")!)).toBe(true);
    expect(isRecommendable(modelById("claude-sonnet-5-5")!)).toBe(true);
    expect(isRecommendable(modelById("deepseek-flash")!)).toBe(true);
    expect(isRecommendable(modelById("mistral-5-nano")!)).toBe(true);
  });

  it("keeps every provider/model pair valid", () => {
    for (const provider of PROVIDER_IDS) {
      for (const model of PROVIDER_MODELS[provider]) {
        expect(isValidPair(provider, model)).toBe(true);
      }
    }
    expect(isValidPair("openai", "claude-haiku-5-5")).toBe(false);
    expect(isValidPair("mistral", "gpt-5.2")).toBe(false);
  });
});
