# Model Tiers — Offset by Meterline

> **Status: Provisional.** Tiers in Phase 1 reflect the provider's own
> positioning and the verified price point, and are recorded in
> `src/domain/pricing/index.ts`. The **task-specific quality-tier matrix**
> (which tier is the cheapest that still works for each task type) is
> **explicitly a Phase 2 deliverable** and is NOT defined here. Do not treat
> these tiers as a routing recommendation yet.

## Tier Definitions

| Tier | Description |
| --- | --- |
| **Frontier** | Highest capability; premium pricing. Suited to complex reasoning and high-stakes extraction. |
| **High** | Very capable, with some trade-off (context, quality, or cost) versus frontier. |
| **Standard** | Mid-range capability; cost-efficiency valued. |
| **Lightweight** | Fastest / cheapest; high-volume, lower-stakes work. |
| **Legacy** | Older model still available but not the recommended default. |

`ModelPricing.tier` is one of `frontier | high | standard | lightweight | legacy`
(see `TIER_LEVELS`). `availability` is `ga | preview` and is tracked separately.

## Tiers as recorded in the catalog (verified 2026-12-17)

### Frontier
| Provider | Model | Notes |
| --- | --- | --- |
| OpenAI | GPT-5.2, GPT-5.1 | |
| Anthropic | Claude Fable 5.2, Claude Opus 5.5 | |
| Google | Gemini 3.1 Pro | `availability: preview` |

### High
| Provider | Model | Notes |
| --- | --- | --- |
| OpenAI | o3 | |
| Anthropic | Claude Sonnet 5.5 | |
| Mistral AI | Mistral Large 4 | |
| DeepSeek | DeepSeek V4-Pro | peak-hour pricing (×2) |
| Groq (hosted) | Llama 3.3 70B | **price not published (unverified)** |
| Together (hosted) | Kimi K3, GLM-5.3 | |

### Standard
| Provider | Model | Notes |
| --- | --- | --- |
| OpenAI | o4-mini | |
| Google | Gemini 3.8 Flash | promotional through 2026-12-31 |
| Mistral AI | Magistral Medium 32B, Mistral Small 4 | |
| DeepSeek | DeepSeek V4.1 Flash | peak-hour pricing (×2) |
| Groq (hosted) | GPT-OSS 120B | |
| Together (hosted) | DeepSeek V4.1 Flash | |

### Lightweight
| Provider | Model | Notes |
| --- | --- | --- |
| Anthropic | Claude Haiku 5.5 | prompt-length price tiers |
| Google | Gemini 2.5 Flash-Lite, Gemini 3.5 Flash-Lite | |
| Mistral AI | Mistral 7B | |
| Groq (hosted) | Qwen3.8-27B | |
| Together (hosted) | Qwen3.5 9B | |

### Legacy
| Provider | Model | Notes |
| --- | --- | --- |
| OpenAI | GPT-4o | |

## What is deliberately NOT decided here

- Per-task-type "cheapest that works" recommendations → **Phase 2**
- A numeric quality score or headroom between tiers → **Phase 2**
- Any pricing for Llama 3.3 70B → remains **unverified** until a published rate exists
