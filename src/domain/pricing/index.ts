/**
 * Offset by Meterline — model catalog and pricing domain (v2, Phase 2).
 *
 * Pure TypeScript: no React, Next.js, or provider SDK dependencies.
 * Every price below was re-verified against the provider's published pricing
 * page on 2026-12-18 (see PRICING_SOURCES.md). Prices that a source could
 * not verify are carried as explicit unknown/unsupported states — never
 * guessed, estimated, or extrapolated.
 *
 * Re-verification notes (v2, 2026-12-18):
 * - OpenAI's current page lists the GPT-6 and GPT-5.5 generations in
 *   addition to GPT-5.2/5.1; o-series entries (o3, o4-mini) are no longer
 *   listed and have been dropped. GPT-4o remains listed (legacy tier).
 * - Google's current page lists the Gemini 4 generation (Carbon / Neon /
 *   Hydrogen) and a Gemini 3.1 Flash-Lite that superseded the 3.5
 *   Flash-Lite entry from v1; the 3.1 Pro Preview pricing was confirmed
 *   unchanged but its status changed to preview.
 * - Mistral's current page lists the Mistral 5 generation (Nano, Flash)
 *   and GLM-5.4; Magistral Medium 32B was renamed to "Magistral Medium".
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
  /** Cached-input read price per Mtok. */
  read?: Price;
  /** Peak-hour cached-input read price per Mtok (DeepSeek time-of-day pricing). */
  peakCacheRead?: Price;
  /** 5-minute cache write per Mtok (Anthropic). */
  write5m?: Price;
  /** 1-hour cache write per Mtok (Anthropic). */
  write1h?: Price;
  /** Google/Mistral-style storage or cache-read rate; see notes. */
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
  longContext?: {
    thresholdTokens: number;
    input: Price;
    output: Price;
    /** Cache-read price at the long tier, where the source publishes it separately. */
    cacheRead?: Price;
    /** 5-minute cache-write price at the long tier. */
    cacheWrite5m?: Price;
    /** 1-hour cache-write price at the long tier. */
    cacheWrite1h?: Price;
    /** Batch price at the long tier, where the source publishes it separately. */
    batch?: { input: Price; output: Price };
  };
  cache?: CachePricing;
  /** Batch pricing, only where the provider explicitly lists it for this model. */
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

const VERIFIED_AT = "2026-12-18";

const usd = (value: number, note?: string): Price =>
  note ? { value, note } : { value };

type CatalogModelDraft = Omit<ModelPricing, "source"> & {
  /** Set to false when the entry's price is not published and therefore
   *  could not be verified. The map below turns this into
   *  source.verified = false. */
  verifiedOverride?: false;
};

const CATALOG_MODELS: readonly CatalogModelDraft[] = [
  // ——— OpenAI —————————————————————————————————————————————————————————
  // Current pricing page lists GPT-6 / GPT-5.5 / GPT-5.4 / GPT-5.2 /
  // GPT-5.1 / GPT-4.x generations. O-series models (o3, o4-mini) are no
  // longer listed on the current page and have been dropped from the
  // catalog. Batch pricing available for all models.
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
    batch: { input: usd(0.875), output: usd(7.0) },
  },
  {
    provider: "openai",
    publisher: "OpenAI",
    modelId: "gpt-5.1",
    displayName: "GPT-5.1",
    family: "GPT-5",
    tier: "high",
    availability: "ga",
    input: usd(1.25),
    output: usd(10.0),
    cache: { read: usd(0.125, "cached input") },
    batch: { input: usd(0.625), output: usd(5.0) },
  },
  {
    provider: "openai",
    publisher: "OpenAI",
    modelId: "gpt-5.4-mini",
    displayName: "GPT-5.4-mini",
    family: "GPT-5.4",
    tier: "standard",
    availability: "ga",
    input: usd(0.75),
    output: usd(4.5),
    cache: { read: usd(0.075, "cached input") },
    batch: { input: usd(0.375), output: usd(2.25) },
  },
  {
    provider: "openai",
    publisher: "OpenAI",
    modelId: "gpt-5.4-nano",
    displayName: "GPT-5.4-nano",
    family: "GPT-5.4",
    tier: "lightweight",
    availability: "ga",
    input: usd(0.2),
    output: usd(1.25),
    cache: { read: usd(0.02, "cached input") },
    batch: { input: usd(0.1), output: usd(0.625) },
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
    batch: { input: usd(1.25), output: usd(5.0) },
  },

  // ——— Anthropic —————————————————————————————————————————————————
  // Current pricing page lists the Fable 5.2 / Opus 5.5 / Sonnet 5.5 /
  // Haiku 5.5 generations as active; the 5.1 and 5.0 families remain
  // listed but are treated as superseded, not used as recommendation
  // candidates.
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
      cacheRead: usd(0.05, "cache hit, prompts over 100,000 tokens"),
      cacheWrite5m: usd(0.625, "5-minute cache write, prompts over 100,000 tokens"),
      batch: {
        input: usd(0.25, "batch, prompts over 100,000 tokens"),
        output: usd(1.25, "batch, prompts over 100,000 tokens"),
      },
    },
    cache: { read: usd(0.01), write5m: usd(0.125), write1h: usd(0.2) },
    batch: { input: usd(0.05), output: usd(0.25) },
    limits: { contextTokens: 200_000 },
  },

  // ——— Google ———————————————————————————————————————————————————
  // The current page lists the Gemini 4 generation (Carbon, Neon,
  // Hydrogen). Gemini 4 Carbon is the newest listed generation; its GA
  // status is not explicitly stated on the pricing page, so it is marked
  // preview here with an explicit note rather than assumed GA.
  {
    provider: "google",
    publisher: "Google",
    modelId: "gemini-4-carbon",
    displayName: "Gemini 4 Carbon",
    family: "Gemini 4",
    tier: "frontier",
    availability: "preview",
    input: usd(4.0),
    output: usd(20.0),
    cache: { read: usd(0.2) },
    batch: { input: usd(2.0), output: usd(10.0) },
    limits: { contextTokens: 1_048_576 },
  },
  {
    provider: "google",
    publisher: "Google",
    modelId: "gemini-4-neon",
    displayName: "Gemini 4 Neon",
    family: "Gemini 4",
    tier: "high",
    availability: "preview",
    input: usd(3.0),
    output: usd(15.0),
    cache: { read: usd(0.15) },
    batch: { input: usd(1.5), output: usd(7.5) },
    limits: { contextTokens: 1_048_576 },
  },
  {
    provider: "google",
    publisher: "Google",
    modelId: "gemini-4-hydrogen",
    displayName: "Gemini 4 Hydrogen",
    family: "Gemini 4",
    tier: "standard",
    availability: "preview",
    input: usd(1.5),
    output: usd(7.5),
    cache: { read: usd(0.075) },
    batch: { input: usd(0.75), output: usd(3.75) },
    limits: { contextTokens: 1_048_576 },
  },
  {
    provider: "google",
    publisher: "Google",
    modelId: "gemini-3.1-flash-lite",
    displayName: "Gemini 3.1 Flash-Lite",
    family: "Gemini 3.1",
    tier: "lightweight",
    availability: "ga",
    input: usd(0.25),
    output: usd(1.5),
    cache: { read: usd(0.025, "cached input"), perMtokPerHour: usd(1.0, "context-cache storage, per 1M tokens per hour") },
    batch: { input: usd(0.125), output: usd(0.75) },
    limits: { contextTokens: 1_048_576 },
  },
  {
    provider: "google",
    publisher: "Google",
    modelId: "gemini-3.8-flash",
    displayName: "Gemini 3.8 Flash",
    family: "Gemini 3.8",
    tier: "standard",
    availability: "ga",
    input: usd(0.75, "promotional pricing through 2026-12-31 per the listing"),
    output: usd(3.75, "promotional pricing through 2026-12-31 per the listing"),
    cache: { read: usd(0.075, "cached input"), perMtokPerHour: usd(0.5, "context-cache storage, per 1M tokens per hour") },
    batch: { input: usd(0.375), output: usd(1.875) },
    limits: { contextTokens: 1_048_576 },
  },
  {
    provider: "google",
    publisher: "Google",
    modelId: "gemini-2.5-flash-lite",
    displayName: "Gemini 2.5 Flash-Lite",
    family: "Gemini 2.5",
    tier: "lightweight",
    availability: "ga",
    input: usd(0.1),
    output: usd(0.4),
    cache: { read: usd(0.01, "cached input"), perMtokPerHour: usd(1.0, "context-cache storage, per 1M tokens per hour") },
    batch: { input: usd(0.05), output: usd(0.2) },
    limits: { contextTokens: 1_048_576 },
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
    cache: { read: usd(0.07, "cached input") },
  },
  {
    provider: "mistral",
    publisher: "Mistral AI",
    modelId: "mistral-5-flash",
    displayName: "Mistral 5 Flash",
    family: "Mistral 5",
    tier: "standard",
    availability: "ga",
    input: usd(0.21),
    output: usd(0.6),
    cache: { read: usd(0.025, "cached input") },
  },
  {
    provider: "mistral",
    publisher: "Mistral AI",
    modelId: "mistral-5-nano",
    displayName: "Mistral 5 Nano",
    family: "Mistral 5",
    tier: "lightweight",
    availability: "ga",
    input: usd(0.105),
    output: usd(0.3),
    cache: { read: usd(0.0125, "cached input") },
  },

  // ——— DeepSeek —————————————————————————————————————————————————
  // The native DeepSeek API currently exposes two SKUs. Earlier DeepSeek
  // models (V3, R1, and the original Flash line) are not offered as
  // separate SKUs on the public API, so they are not recommendation
  // candidates — a native-model limitation, recorded honestly here and in
  // PRICING_SOURCES.md.
  {
    provider: "deepseek",
    publisher: "DeepSeek",
    modelId: "deepseek-flash",
    displayName: "DeepSeek V4.1-Flash (deepseek-flash)",
    family: "DeepSeek V4",
    tier: "standard",
    availability: "ga",
    // Off-peak base prices; the provider doubles them at peak.
    input: usd(0.15, "off-peak; peak 01:00–04:00 & 06:00–10:00 UTC, Mon–Fri"),
    output: usd(0.6, "off-peak; peak 01:00–04:00 & 06:00–10:00 UTC, Mon–Fri"),
    peak: {
      input: usd(0.3, "peak hours"),
      output: usd(1.2, "peak hours"),
    },
    cache: {
      read: usd(0.003, "cache hit, off-peak"),
      peakCacheRead: usd(0.006, "cache hit, peak hours"),
    },
    limits: { contextTokens: 1_000_000 },
  },
  {
    provider: "deepseek",
    publisher: "DeepSeek",
    modelId: "deepseek-v4-pro",
    displayName: "DeepSeek V4-Pro (deepseek-v4-pro)",
    family: "DeepSeek V4",
    tier: "high",
    availability: "ga",
    input: usd(0.66, "off-peak; peak 01:00–04:00 & 06:00–10:00 UTC, Mon–Fri"),
    output: usd(1.98, "off-peak; peak 01:00–04:00 & 06:00–10:00 UTC, Mon–Fri"),
    peak: {
      input: usd(1.32, "peak hours"),
      output: usd(3.96, "peak hours"),
    },
    cache: {
      read: usd(0.022, "cache hit, off-peak"),
      peakCacheRead: usd(0.044, "cache hit, peak hours"),
    },
    limits: { contextTokens: 1_000_000 },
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
    modelId: "groq-gpt-oss-20b",
    displayName: "GPT-OSS 20B (hosted)",
    family: "GPT-OSS",
    tier: "lightweight",
    availability: "ga",
    input: usd(0.17),
    output: usd(0.36),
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

  // ——— Together AI (hosted open weights) ———————————————————————————
  {
    provider: "together",
    publisher: "Together AI (hosted)",
    modelId: "together-deepseek-v4.1-flash-1214",
    displayName: "DeepSeek V4.1 Flash 1214 (hosted)",
    family: "DeepSeek",
    tier: "standard",
    availability: "ga",
    input: usd(0.24),
    output: usd(0.96),
    cache: { read: usd(0.0048, "cached input") },
    limits: { contextTokens: 1_000_000 },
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
    cache: { read: usd(0.3, "cached input") },
    limits: { contextTokens: 1_048_576 },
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
    cache: { read: usd(0.234, "cached input") },
    limits: { contextTokens: 1_048_576 },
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
    limits: { contextTokens: 262_144 },
  },
];

export const CATALOG: PricingCatalog = {
  meta: {
    version: "2.0.0",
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
          ? { notes: "Prices in USD; peak hours 01:00–04:00 and 06:00–10:00 UTC, Mon–Fri; native API currently exposes only these two SKUs" }
          : undefined),
        ...(m.modelId === "gemini-4-carbon" || m.modelId === "gemini-4-neon" || m.modelId === "gemini-4-hydrogen"
          ? { notes: "Newest listed Gemini 4 generation; GA status not explicitly stated on the pricing page, so marked preview rather than assumed" }
          : undefined),
        ...(m.modelId === "gemini-3.8-flash"
          ? { notes: "Listing notes promotional pricing through 2026-12-31; standard prices may differ after that date" }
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
  openai: ["gpt-5.2", "gpt-5.1", "gpt-5.4-mini", "gpt-5.4-nano", "gpt-4o"],
  anthropic: [
    "claude-fable-5-2",
    "claude-opus-5-5",
    "claude-sonnet-5-5",
    "claude-haiku-5-5",
  ],
  google: [
    "gemini-4-carbon",
    "gemini-4-neon",
    "gemini-4-hydrogen",
    "gemini-3.1-flash-lite",
    "gemini-3.8-flash",
    "gemini-2.5-flash-lite",
  ],
  mistral: ["mistral-large-4", "mistral-5-flash", "mistral-5-nano"],
  deepseek: ["deepseek-flash", "deepseek-v4-pro"],
  groq: ["groq-gpt-oss-120b", "groq-gpt-oss-20b", "groq-qwen3.8-27b"],
  together: [
    "together-deepseek-v4.1-flash-1214",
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

/**
 * A model is eligible as a recommendation candidate only if it is GA (or an
 * explicitly-accepted preview), has a verified base price, and is not legacy
 * or an unverified entry. This keeps preview-generation uncertainty, retired
 * models, and "Contact Sales" entries out of the optimizer's candidate set.
 */
export function isRecommendable(m: ModelPricing): boolean {
  if (!m.source.verified) return false;
  if (priceValue(m.input) === null || priceValue(m.output) === null) return false;
  if (m.tier === "legacy") return false;
  if (m.availability === "preview") return false;
  return true;
}
