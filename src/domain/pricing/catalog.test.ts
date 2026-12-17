/**
 * Catalog integrity tests. These guard the verification invariants:
 * no modelId duplicates, every pair in PROVIDER_MODELS exists in CATALOG,
 * prices are finite and positive where listed, unknown prices stay unknown.
 */
import { describe, expect, it } from "vitest";
import {
  CATALOG,
  PROVIDER_IDS,
  PROVIDER_MODELS,
  isValidPair,
  modelById,
  priceValue,
} from "./index";

describe("catalog structure", () => {
  it("has a version and a verification date", () => {
    expect(CATALOG.meta.version).toBe("1.0.0");
    expect(CATALOG.meta.verifiedAt).toBe("2026-12-17");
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

  it("unknown prices are explicit, not zero", () => {
    const llama = modelById("llama-3.3-70b")!;
    expect(priceValue(llama.input)).toBeNull();
    expect(llama.input).toMatchObject({ state: "unknown" });
    expect(llama.output).toMatchObject({ state: "unknown" });
  });

  it("long-context tiers reference a threshold and carry their own prices", () => {
    for (const m of CATALOG.models) {
      if (!m.longContext) continue;
      expect(m.longContext.thresholdTokens).toBeGreaterThan(0);
      expect(priceValue(m.longContext.input) ?? 0).toBeGreaterThan(0);
      expect(priceValue(m.longContext.output) ?? 0).toBeGreaterThan(0);
    }
  });
});

describe("pair validation", () => {
  it("accepts real pairs and rejects invented ones", () => {
    expect(isValidPair("openai", "gpt-5.2")).toBe(true);
    expect(isValidPair("openai", "claude-haiku-5-5")).toBe(false);
    expect(isValidPair("google", "gemini-3.1-pro")).toBe(true);
    expect(isValidPair("mistral", "gpt-5.2")).toBe(false);
  });
});
