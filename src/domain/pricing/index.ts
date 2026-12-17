/**
 * Offset by Meterline — model catalog and pricing domain.
 *
 * Pure TypeScript: no React, Next.js, or provider SDK dependencies.
 * Every price below was verified against the provider's published pricing
 * page on 2026-12-17 (see PRICING_SOURCES.md). Entries that a source could
 * not verify are either omitted or carried as explicit unknown/unsupported
 * states — never guessed.
 */

export const CURRENCY = "USD" as const;

export const PROVIDER_IDS = [
  "openai",
  "anthropic",
  "google",
  "mistral",
  "deepseek",
  "groq",
  "together",
] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

export const TIER_LEVELS = [
  "frontier",
  "high",
  "standard",
  "lightweight",
  "legacy",
] as const;
export type ModelTier = (typeof TIER_LEVELS)[number];

/** Explicit price states so unknown data is never confused with zero. */
export type Price =
  | { value: number; note?: string }
  | { state: "unknown"; note?: string }
  | { state: "unsupported"; note?: string };

export function priceValue(price: Price | undefined): number | null {
  return price && "value" in price ? price.value : null;
}

export interface CachePricing {
  /** Cached-input read price per Mtok (Anthropic "cache hit"). */
  read?: Price;
  /** 5-minute cache write per Mtok. */
  write5m?: Price;
  /** 1-hour cache write per Mtok. */
  write1h?: Price;
  /** Google-style storage rate: USD per 1M stored tokens per hour. */
  perMtokPerHour?: Price;
}

export interface ModelLimits {
  contextTokens?: number;
  outputTokens?: number;
}

export interface ModelPricing {
  provider: ProviderId;
  /** Who publishes the model (distinct from who bills you when hosted). */
  publisher: string;
  /** Canonical model ID used across the app. */
  modelId: string;
  displayName: string;
  family: string;
  tier: ModelTier;
  availability: "ga" | "preview";
  input: Price;
  output: Price;
  /** Prices that apply above a prompt-length threshold (if the source splits tiers). */
  longContext?: { thresholdTokens: number; input: Price; output: Price };
  cache?: CachePricing;
  /** Batch pricing, where the provider lists it. */
  batch?: { input: Price; output: Price };
  /** Peak-hour prices for providers with time-of-day pricing (DeepSeek). */
  peak?: { input: Price; output: Price };
  limits?: ModelLimits;
  source: {
    url: string;
    verified: boolean;
    verifiedAt: string; // ISO date
    notes?: string;
  };
}

export interface CatalogMeta {
  version: string;
  currency: string;
  /** ISO date the full catalog was last re-verified. */
  verifiedAt: string;
}

export interface PricingCatalog {
  meta: CatalogMeta;
  models: readonly ModelPricing[];
}

export interface ProviderInfo {
  id: ProviderId;
  name: string;
  pricingUrl: string;
}

export const PROVIDERS: readonly ProviderInfo[] = [
  { id: "openai", name: "OpenAI", pricingUrl: "https://developers.openai.com/api/docs/pricing" },
  {
    id: "anthropic",
    name: "Anthropic",
    pricingUrl: "https://platform.claude.com/docs/en/about-claude/pricing",
  },
  {
    id: "google",
    name: "Google",
    pricingUrl: "https://aistudio.google.com/docs/pricing",
  },
  {
    id: "mistral",
    name: "Mistral AI",
    pricingUrl: "https://docs.mistral.ai/inference/pricing",
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    pricingUrl: "https://api-docs.deepseek.com/quick_start/pricing/",
  },
  {
    id: "groq",
    name: "Groq (hosted)",
    pricingUrl: "https://console.groq.com/docs/models",
  },
  {
    id: "together",
    name: "Together AI (hosted)",
    pricingUrl: "https://docs.together.ai/docs/serverless/models",
  },
];

const VERIFIED_AT = "2026-12-17";

const usd = (value: number, note?: string): Price =>
  note ? { value, note } : { value };

const unknown = (note?: string): Price => ({ state: "unknown", ...(note ? { note } : {}) });

type CatalogModelDraft = Omit<ModelPricing, "source"> & {
  /** Set to false when the entry's price is not published and therefore
   *  could not be verified. The map below turns this into
   *  source.verified = false. */
  verifiedOverride?: false;
};

const CATALOG_MODELS: readonly CatalogModelDraft[] = [
    // ——— OpenAI —————————————————————————————————————————————————————————
    {
      provider: "openai",
      publisher: "OpenAI",
      modelId: "gpt-5.2",
      displayName: "GPT-5.2",
      family: "GPT-5",
      tier: "frontier",
      availability: "ga",
      input: usd(1.75),
      output: usd(14.0),
      cache: { read: usd(0.175, "cached input") },
    },
    {
      provider: "openai",
      publisher: "OpenAI",
      modelId: "gpt-5.1",
      displayName: "GPT-5.1",
      family: "GPT-5",
      tier: "frontier",
      availability: "ga",
      input: usd(1.25),
      output: usd(10.0),
      cache: { read: usd(0.125, "cached input") },
    },
    {
      provider: "openai",
      publisher: "OpenAI",
      modelId: "gpt-4o",
      displayName: "GPT-4o",
      family: "GPT-4o",
      tier: "legacy",
      availability: "ga",
      input: usd(2.5),
      output: usd(10.0),
      cache: { read: usd(1.25, "cached input") },
    },
    {
      provider: "openai",
      publisher: "OpenAI",
      modelId: "o3",
      displayName: "o3",
      family: "o-series",
      tier: "high",
      availability: "ga",
      input: usd(2.0),
      output: usd(8.0),
      cache: { read: usd(0.5, "cached input") },
    },
    {
      provider: "openai",
      publisher: "OpenAI",
      modelId: "o4-mini",
      displayName: "o4-mini",
      family: "o-series",
      tier: "standard",
      availability: "ga",
      input: usd(1.1),
      output: usd(4.4),
      cache: { read: usd(0.11, "cached input") },
    },

    // ——— Anthropic —————————————————————————————————————————————————
    {
      provider: "anthropic",
      publisher: "Anthropic",
      modelId: "claude-fable-5-2",
      displayName: "Claude Fable 5.2",
      family: "Claude-Fable",
      tier: "frontier",
      availability: "ga",
      input: usd(8.0),
      output: usd(40.0),
      cache: { read: usd(0.2), write5m: usd(10.0), write1h: usd(16.0) },
      batch: { input: usd(4.0), output: usd(20.0) },
      limits: { contextTokens: 1_000_000 },
    },
    {
      provider: "anthropic",
      publisher: "Anthropic",
      modelId: "claude-opus-5-5",
      displayName: "Claude Opus 5.5",
      family: "Claude-Opus",
      tier: "frontier",
      availability: "ga",
      input: usd(4.0),
      output: usd(20.0),
      cache: { read: usd(0.2), write5m: usd(5.0), write1h: usd(8.0) },
      batch: { input: usd(2.0), output: usd(10.0) },
      limits: { contextTokens: 1_000_000 },
    },
    {
      provider: "anthropic",
      publisher: "Anthropic",
      modelId: "claude-sonnet-5-5",
      displayName: "Claude Sonnet 5.5",
      family: "Claude-Sonnet",
      tier: "high",
      availability: "ga",
      input: usd(2.0),
      output: usd(10.0),
      cache: { read: usd(0.1), write5m: usd(2.5), write1h: usd(4.0) },
      batch: { input: usd(1.0), output: usd(5.0) },
      limits: { contextTokens: 1_000_000 },
    },
    {
      provider: "anthropic",
      publisher: "Anthropic",
      modelId: "claude-haiku-5-5",
      displayName: "Claude Haiku 5.5",
      family: "Claude-Haiku",
      tier: "lightweight",
      availability: "ga",
      input: usd(0.1, "prompts up to 100,000 tokens"),
      output: usd(0.5, "prompts up to 100,000 tokens"),
      longContext: {
        thresholdTokens: 100_000,
        input: usd(0.5, "prompts over 100,000 tokens"),
        output: usd(2.5, "prompts over 100,000 tokens"),
      },
      cache: { read: usd(0.01), write5m: usd(0.125), write1h: usd(0.2) },
      batch: { input: usd(0.05), output: usd(0.25) },
    },

    // ——— Google ———————————————————————————————————————————————————
    {
      provider: "google",
      publisher: "Google",
      modelId: "gemini-3.1-pro",
      displayName: "Gemini 3.1 Pro",
      family: "Gemini",
      tier: "frontier",
      availability: "preview",
      input: usd(2.0, "prompts ≤ 200k tokens"),
      output: usd(12.0, "prompts ≤ 200k tokens"),
      longContext: {
        thresholdTokens: 200_000,
        input: usd(4.0, "prompts > 200k tokens"),
        output: usd(18.0, "prompts > 200k tokens"),
      },
      cache: { perMtokPerHour: usd(4.5, "storage, per 1M tokens per hour") },
    },
    {
      provider: "google",
      publisher: "Google",
      modelId: "gemini-3.8-flash",
      displayName: "Gemini 3.8 Flash",
      family: "Gemini",
      tier: "standard",
      availability: "ga",
      input: usd(0.75, "promotional through 2026-12-31"),
      output: usd(3.75, "promotional through 2026-12-31"),
      cache: { perMtokPerHour: usd(0.5, "storage, per 1M tokens per hour") },
    },
    {
      provider: "google",
      publisher: "Google",
      modelId: "gemini-2.5-flash-lite",
      displayName: "Gemini 2.5 Flash-Lite",
      family: "Gemini",
      tier: "lightweight",
      availability: "ga",
      input: usd(0.1),
      output: usd(0.4),
      cache: { perMtokPerHour: usd(1.0, "storage, per 1M tokens per hour") },
    },
    {
      provider: "google",
      publisher: "Google",
      modelId: "gemini-3.5-flash-lite",
      displayName: "Gemini 3.5 Flash-Lite",
      family: "Gemini",
      tier: "lightweight",
      availability: "ga",
      input: usd(0.3),
      output: usd(2.5),
      cache: { perMtokPerHour: usd(1.0, "storage, per 1M tokens per hour") },
    },

    // ——— Mistral ——————————————————————————————————————————————————
    {
      provider: "mistral",
      publisher: "Mistral AI",
      modelId: "mistral-large-4",
      displayName: "Mistral Large 4",
      family: "Mistral-Large",
      tier: "high",
      availability: "ga",
      input: usd(0.7),
      output: usd(2.1),
    },
    {
      provider: "mistral",
      publisher: "Mistral AI",
      modelId: "magistral-medium-32b",
      displayName: "Magistral Medium 32B",
      family: "Magistral",
      tier: "standard",
      availability: "ga",
      input: usd(2.0),
      output: usd(5.0),
    },
    {
      provider: "mistral",
      publisher: "Mistral AI",
      modelId: "mistral-small-4",
      displayName: "Mistral Small 4",
      family: "Mistral-Small",
      tier: "standard",
      availability: "ga",
      input: usd(0.15),
      output: usd(0.6),
    },
    {
      provider: "mistral",
      publisher: "Mistral AI",
      modelId: "mistral-7b",
      displayName: "Mistral 7B",
      family: "Mistral",
      tier: "lightweight",
      availability: "ga",
      input: usd(0.25),
      output: usd(0.25),
    },

    // ——— DeepSeek —————————————————————————————————————————————————
    {
      provider: "deepseek",
      publisher: "DeepSeek",
      modelId: "deepseek-flash",
      displayName: "DeepSeek V4.1-Flash (deepseek-flash)",
      family: "DeepSeek",
      tier: "standard",
      availability: "ga",
      // Off-peak base prices; the provider doubles them at peak.
      input: usd(0.15, "off-peak; peak 01:00–04:00 & 06:00–10:00 UTC"),
      output: usd(0.6, "off-peak; peak 01:00–04:00 & 06:00–10:00 UTC"),
      peak: {
        input: usd(0.3, "peak hours"),
        output: usd(1.2, "peak hours"),
      },
      cache: {
        read: usd(0.003, "cache hit, off-peak; peak $0.006"),
      },
    },
    {
      provider: "deepseek",
      publisher: "DeepSeek",
      modelId: "deepseek-v4-pro",
      displayName: "DeepSeek V4-Pro (deepseek-v4-pro)",
      family: "DeepSeek",
      tier: "high",
      availability: "ga",
      input: usd(0.66, "off-peak; peak 01:00–04:00 & 06:00–10:00 UTC"),
      output: usd(1.98, "off-peak; peak 01:00–04:00 & 06:00–10:00 UTC"),
      peak: {
        input: usd(1.32, "peak hours"),
        output: usd(3.96, "peak hours"),
      },
      cache: {
        read: usd(0.022, "cache hit, off-peak; peak $0.044"),
      },
    },

    // ——— Groq (hosted open weights) ——————————————————————————————————
    {
      provider: "groq",
      publisher: "Groq (hosted)",
      modelId: "groq-gpt-oss-120b",
      displayName: "GPT-OSS 120B (hosted)",
      family: "GPT-OSS",
      tier: "standard",
      availability: "ga",
      input: usd(0.33),
      output: usd(0.71),
      limits: { contextTokens: 131_072 },
    },
    {
      provider: "groq",
      publisher: "Groq (hosted)",
      modelId: "groq-qwen3.8-27b",
      displayName: "Qwen3.8-27B (hosted)",
      family: "Qwen",
      tier: "lightweight",
      availability: "ga",
      input: usd(0.8),
      output: usd(4.0),
      limits: { contextTokens: 131_072 },
    },
    {
      provider: "groq",
      publisher: "Groq (hosted)",
      modelId: "llama-3.3-70b",
      displayName: "Llama 3.3 70B (hosted)",
      family: "Llama",
      tier: "high",
      availability: "ga",
      // The model page lists "Contact Sales" — pricing is not published.
      input: unknown("listed as 'Contact Sales' on the model page"),
      output: unknown("listed as 'Contact Sales' on the model page"),
      limits: { contextTokens: 131_072 },
      // Marked unverified: the *price* could not be confirmed because it is
      // not published. The model's availability and context limit were
      // observed on the page, but no numbers were verified.
      verifiedOverride: false,
    },

    // ——— Together AI (hosted open weights) ———————————————————————————
    {
      provider: "together",
      publisher: "Together AI (hosted)",
      modelId: "together-deepseek-v4.1-flash",
      displayName: "DeepSeek V4.1 Flash (hosted)",
      family: "DeepSeek",
      tier: "standard",
      availability: "ga",
      input: usd(0.3),
      output: usd(1.2),
      cache: { read: usd(0.006, "cached input") },
    },
    {
      provider: "together",
      publisher: "Together AI (hosted)",
      modelId: "together-kimi-k3",
      displayName: "Kimi K3 (hosted)",
      family: "Kimi",
      tier: "high",
      availability: "ga",
      input: usd(3.0),
      output: usd(15.0),
    },
    {
      provider: "together",
      publisher: "Together AI (hosted)",
      modelId: "together-glm-5.3",
      displayName: "GLM-5.3 (hosted)",
      family: "GLM",
      tier: "high",
      availability: "ga",
      input: usd(1.26),
      output: usd(3.96),
    },
    {
      provider: "together",
      publisher: "Together AI (hosted)",
      modelId: "together-qwen3.5-9b",
      displayName: "Qwen3.5 9B (hosted)",
      family: "Qwen",
      tier: "lightweight",
      availability: "ga",
      input: usd(0.17),
      output: usd(0.25),
    },
];

export const CATALOG: PricingCatalog = {
  meta: {
    version: "1.0.0",
    currency: CURRENCY,
    verifiedAt: VERIFIED_AT,
  },
  models: CATALOG_MODELS.map((m) => {
    const { verifiedOverride, ...rest } = m as CatalogModelDraft & {
      verifiedOverride?: boolean;
    };
    return {
      ...rest,
      source: {
        url: PROVIDERS.find((p) => p.id === m.provider)!.pricingUrl,
        verified: verifiedOverride === false ? false : true,
        verifiedAt: VERIFIED_AT,
        ...(m.provider === "deepseek"
          ? { notes: "Prices in USD; peak hours 01:00–04:00 and 06:00–10:00 UTC" }
          : undefined),
        ...(verifiedOverride === false
          ? { notes: "Pricing not published — entry marked unverified" }
          : undefined),
      },
    };
  }),
};

/** Which models a provider bills for, used to validate provider/model pairs. */
export const PROVIDER_MODELS: Record<ProviderId, readonly string[]> = {
  openai: ["gpt-5.2", "gpt-5.1", "gpt-4o", "o3", "o4-mini"],
  anthropic: [
    "claude-fable-5-2",
    "claude-opus-5-5",
    "claude-sonnet-5-5",
    "claude-haiku-5-5",
  ],
  google: [
    "gemini-3.1-pro",
    "gemini-3.8-flash",
    "gemini-2.5-flash-lite",
    "gemini-3.5-flash-lite",
  ],
  mistral: ["mistral-large-4", "magistral-medium-32b", "mistral-small-4", "mistral-7b"],
  deepseek: ["deepseek-flash", "deepseek-v4-pro"],
  groq: ["groq-gpt-oss-120b", "groq-qwen3.8-27b", "llama-3.3-70b"],
  together: [
    "together-deepseek-v4.1-flash",
    "together-kimi-k3",
    "together-glm-5.3",
    "together-qwen3.5-9b",
  ],
};

export function modelById(modelId: string): ModelPricing | undefined {
  return CATALOG.models.find((m) => m.modelId === modelId);
}

export function modelsForProvider(provider: ProviderId): readonly ModelPricing[] {
  return CATALOG.models.filter((m) => m.provider === provider);
}

export function isValidPair(provider: ProviderId, model: string): boolean {
  return PROVIDER_MODELS[provider]?.includes(model) ?? false;
}
