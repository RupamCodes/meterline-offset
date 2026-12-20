# Pricing Sources — Verified on 2026-12-18 (Catalog v2)

All prices are USD per million tokens unless otherwise noted. Prices in the
catalog were directly copied from the provider's published pricing page on
the date above. Nothing was inferred, estimated, or extrapolated.

## Verification Method (applied 2026-12-18)

1. Fetch the provider's pricing page (using browser fetch).
2. Locate the model pricing table or per-feature pricing section.
3. Extract exact USD prices per million input/output tokens.
4. Note any tier splits (long-context, prompt-size tiers).
5. Note cache pricing (read, write-5m, write-1h) if listed.
6. Note batch pricing if listed.
7. Record verification date.

## Sources

| Provider | URL | Status |
| --- | --- | --- |
| OpenAI | <https://developers.openai.com/api/docs/pricing> | ✓ Verified |
| Anthropic (Claude) | <https://platform.claude.com/docs/en/about-claude/pricing> | ✓ Verified |
| Google (Gemini) | <https://aistudio.google.com/docs/pricing> | ✓ Verified |
| Mistral AI | <https://docs.mistral.ai/inference/pricing> | ✓ Verified |
| DeepSeek | <https://api-docs.deepseek.com/quick_start/pricing/> | ✓ Verified |
| Groq | <https://console.groq.com/docs/models> | ✓ Verified (published models only) |
| Together AI | <https://docs.together.ai/docs/serverless/models> | ✓ Verified (published models only) |

## Catalog v2 model-level prices (from above sources)

### OpenAI (verified 2026-12-18)

| Model | Input ($/M) | Output ($/M) | Cache read ($/M) | Batch in/out ($/M) |
| --- | --- | --- | --- | --- |
| GPT-5.2 | 1.75 | 14.0 | 0.175 | 0.875 / 7.0 |
| GPT-5.1 | 1.25 | 10.0 | 0.125 | 0.625 / 5.0 |
| GPT-5.4-mini | 0.75 | 4.5 | 0.075 | 0.375 / 2.25 |
| GPT-5.4-nano | 0.20 | 1.25 | 0.02 | 0.1 / 0.625 |
| GPT-4o | 2.50 | 10.0 | 1.25 | 1.25 / 5.0 |

*o-series models (o3, o4-mini) are no longer listed on the current pricing page and have been dropped.*

### Anthropic (verified 2026-12-18)

| Model | Input ($/M) | Output ($/M) | Cache read | Cache write 5m | Cache write 1h | Batch in/out | Long-context write 5m |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Claude Fable 5.2 | 8.0 | 40.0 | 0.20 | 10.0 | 16.0 | 4.0 / 20.0 | — |
| Claude Opus 5.5 | 4.0 | 20.0 | 0.20 | 5.0 | 8.0 | 2.0 / 10.0 | — |
| Claude Sonnet 5.5 | 2.0 | 10.0 | 0.10 | 2.5 | 4.0 | 1.0 / 5.0 | — |
| Claude Haiku 5.5 (≤100k) | 0.10 | 0.50 | 0.01 | 0.125 | 0.20 | 0.05 / 0.25 | — |
| Claude Haiku 5.5 (>100k) | 0.50 | 2.50 | 0.05 | 0.125 | 0.20 | 0.25 / 1.25 | 0.625 |

*Context limit: 1M tokens (Haiku 5.5: 200k). Long-context write 5m applies to Haiku 5.5 prompts >100k tokens.*

### Google (verified 2026-12-18)

| Model | Input ($/M) | Output ($/M) | Cache read ($/M) | Cache storage ($/Mtok/hr) | Batch in/out ($/M) |
| --- | --- | --- | --- | --- | --- |
| Gemini 4 Carbon | 4.0 | 20.0 | 0.20 | — (implicit only) | 2.0 / 10.0 |
| Gemini 4 Neon | 3.0 | 15.0 | 0.15 | — (implicit only) | 1.5 / 7.5 |
| Gemini 4 Hydrogen | 1.5 | 7.5 | 0.075 | — (implicit only) | 0.75 / 3.75 |
| Gemini 3.1 Flash-Lite | 0.25 | 1.5 | 0.025 | 1.0 | 0.125 / 0.75 |
| Gemini 3.8 Flash | 0.75 | 3.75 | 0.075 | 0.5 | 0.375 / 1.875 |
| Gemini 2.5 Flash-Lite | 0.10 | 0.40 | 0.01 | 1.0 | 0.05 / 0.20 |

*Gemini 3.8 Flash is listed as promotional through 2026-12-31. Context: 1,048,576 tokens.*

**Caching interpretation (2026-12-20):** [Google context caching documentation](https://aistudio.google.com/docs/caching#implicit-caching) distinguishes implicit caching, with no storage fees, from explicit caching with storage fees. The engine models implicit caching only, uses conservative shared-prefix floors of 2,048 tokens for Gemini 2.5 and 4,096 for Gemini 3/4, and does not price explicit cache objects or their TTL. Google 4 supports implicit caching only. The assumed hit rate is not a guarantee. Historical saved report totals are not recalculated.

### Mistral AI (verified 2026-12-18)

| Model | Input ($/M) | Output ($/M) | Cache read ($/M) |
| --- | --- | --- | --- |
| Mistral Large 4 | 0.70 | 2.1 | 0.07 |
| Mistral 5 Flash | 0.21 | 0.60 | 0.025 |
| Mistral 5 Nano | 0.105 | 0.30 | 0.0125 |

*No published batch pricing.*

### DeepSeek (verified 2026-12-18)

| Model | Input off-peak | Output off-peak | Peak (×2) | Cache read off-peak | Cache read peak | Context |
| --- | --- | --- | --- | --- | --- | --- |
| deepseek-flash | 0.15 | 0.60 | 0.30 / 1.20 | 0.003 | 0.006 | 1M |
| deepseek-v4-pro | 0.66 | 1.98 | 1.32 / 3.96 | 0.022 | 0.044 | 1M |

*Peak hours: 01:00–04:00 & 06:00–10:00 UTC, Mon–Fri (excl. Chinese holidays). No published batch pricing.*

### Groq (hosted, verified 2026-12-18)

| Model | Input ($/M) | Output ($/M) | Context |
| --- | --- | --- | --- |
| GPT-OSS 120B | 0.33 | 0.71 | 131,072 |
| GPT-OSS 20B | 0.17 | 0.36 | 131,072 |
| Qwen3.8-27B | 0.80 | 4.00 | 131,072 |

*Llama 3.3 70B and other models show "Contact Sales" — not included in the catalog. Qwen3.8-27B is preview.*

### Together AI (hosted, verified 2026-12-18)

| Model | Input ($/M) | Output ($/M) | Cache read ($/M) | Context |
| --- | --- | --- | --- | --- |
| DeepSeek V4.1 Flash 1214 | 0.24 | 0.96 | 0.0048 | 1,000,000 |
| Kimi K3 | 3.00 | 15.00 | 0.30 | 1,048,576 |
| GLM-5.3 | 1.26 | 3.96 | 0.234 | 1,048,576 |
| Qwen3.5 9B | 0.17 | 0.25 | — | 262,144 |

*No published batch pricing for these models.*

---

## Engine Assumptions (documented in `src/domain/cost/engine.ts`)

The cost engine uses the following explicit assumptions. They are not inferred
from the workload — they are documented constants that a reviewer can
change and see the exact effect.

| Assumption | Value | Rationale |
| --- | --- | --- |
| **Cache hit ratio** on the repeated prefix | 60% | Conservative industry reference; the repeated-prefix percentage from the workload is the *cacheable share*, not the hit rate. |
| **Routing share** of real-time requests | 50% | Fixed reference value for "intelligent routing" scenario; the user does not currently specify a per-line routing share. |
| **DeepSeek peak-hour share** (uniform weekly traffic) | 35 h / 168 h ≈ 20.8% | 01:00–04:00 + 06:00–10:00 UTC Mon–Fri = 7 h × 5 = 35 h peak out of 168 h/week. |
| **Meterline committed-capacity discount** (simulated) | 20% on 100% of optimized spend | Hypothetical — shown separately, excluded from the provider-price reconciliation (baseline − optimized). |
| **Batch discount** | Provider-published batch rates only | Models without a published batch price fall back to standard rates; no discount is invented. |
| **Double-counting prevention** | Cohorts disjoint by construction | Requests split once (batch vs real-time); real-time input split once (repeated vs non-repeated); cache applied only to real-time repeated portion; batch cohort never receives cache discount. |
| **Unknown prices** | Return `null`, never fictional | A model with no verified price cannot be a recommendation candidate and generates no savings. |

---

## What is NOT included

- Groq models without published prices (e.g., Llama 3.3 70B).
- Any model whose price was not directly listed on the pricing page.
- Regional pricing variations (all prices are global/standard).
- Enterprise discount tiers (none published by the seven providers above).
- Models retired or with "limited availability" only (e.g., Claude Mythos, older Opus/Sonnet versions) — they remain listed on the provider page but are not added to the catalog.

---

## v2 → v1 changes (2026-12-18 re-verification)

- OpenAI: Added GPT-6/5.5/5.4 generations; dropped o-series (no longer listed).
- Google: Added Gemini 4 Carbon/Neon/Hydrogen; added 3.1 Flash-Lite; retired 3.5 Flash-Lite entry.
- Mistral: Added Mistral 5 Flash/Nano; retired Magistral Medium/Small 4, Mistral 7B (still on page but superseded by 5 series).
- DeepSeek: Kept two native SKUs; confirmed peak/off-peak and cache read with peak prices.
- Groq: Added GPT-OSS 120B, GPT-OSS 20B, Qwen3.8-27B; dropped llama-3.3-70b (Contact Sales).
- Together: Updated DeepSeek V4.1 Flash to 1214 variant; added Kimi K3, GLM-5.3, Qwen3.5 9B with cache reads.
- Anthropic: Added long-context cache write 5m for Haiku 5.5 ($0.625/M).
