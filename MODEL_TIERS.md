# Model Tiers — Offset by Meterline

Tiers indicate the balance between capability and cost. In Phase 1, these are determined by the provider's own positioning and/or price point.

## Tier Definitions

| Tier | Description |
| --- | --- |
| **Frontier** | Highest-capability models, suitable for complex reasoning, agentic tasks, and RAG with nuanced extraction. Often priced at a premium. |
| **High** | Very capable, but may have trade-offs (context limits, output quality, or cost) compared to frontier. Good for most production workloads where quality is important. |
| **Standard** | Mid-range capability. Suitable for a wide variety of tasks where cost efficiency is valued but quality matters more than minimum latency. |
| **Lightweight** | Fastest, cheapest options. Ideal for high-volume, low-stakes tasks where quality requirements are moderate. |
| **Legacy** | Older models that remain available but are no longer the recommended default. |
| **Preview** | Models or features that may change before general availability. |

## Tier Assignment Rules (Phase 1)

1. **Provider-defined tier** — Where the provider explicitly labels models by tier (e.g., "Large", "Medium", "Small"), map to the closest tier.
2. **Price relative to peers** — Models priced significantly below similar peers are considered "lightweight"; above is "high" or "frontier".
3. **Capability signals** — Context window, output limit, and published benchmarks inform tier assignment when price is ambiguous.

## Models by Tier

### Frontier (14 models)

| Provider | Model |
| --- | --- |
| OpenAI | GPT-5.1, GPT-5.2 |
| Anthropic | Claude Fable 5.2, Claude Opus 5.5 |
| Google | Gemini 3.1 Pro (preview) |
| Mistral | Mistral Large 4 |
| DeepSeek | (native DeepSeek has no frontier tier) |
| Groq | (hosted LLM 3.3 70B: Contact Sales — no verified price) |
| Together | (hosted Gemini 3.1 Pro: DeepSeek-hosted, not DeepSeek-native) |

### High (4 models)

| Provider | Model |
| --- | --- |
| OpenAI | o3, o4-mini |
| Anthropic | Claude Sonnet 5.5 |
| Mistral | Magistral Medium 32B |
| Google | Gemini 2.5 Pro (unverified price, not listed) |

### Standard (4 models)

| Provider | Model |
| --- | --- |
| OpenAI | GPT-4o |
| DeepSeek | DeepSeek V4 Flash |
| Groq | GPT-OSS 120B |
| Together | DeepSeek V4 Flash (hosted) |

### Lightweight (6 models)

| Provider | Model |
| --- | --- |
| Anthropic | Claude Haiku 5.5 |
| Google | Gemini 3.8 Flash, Gemini 2.5 Flash-Lite, Gemini 3.5 Flash-Lite |
| Mistral | Mistral Small 4, Mistral 7B |
| Together | Qwen3.5 9B, Kimi K3 |

### Legacy (1 model)

| Provider | Model |
| --- | --- |
| OpenAI | GPT-4o |

## Notes

- **Gemini 2.5 Flash**: The pricing page shows Gemini 3.x primarily. 2.5 Flash was added for comparison but may have different pricing tiers not captured here.
- **DeepSeek V4 Pro vs Flash**: Flash is standard; Pro is "high" tier at 4.3x the cost.
- **Groq LLaMA 3.3 70B**: Listed but pricing is "Contact Sales" — tier cannot be determined until verified.