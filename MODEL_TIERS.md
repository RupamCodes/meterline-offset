# Model Tiers — Offset by Meterline

> **Status: Phase 2 complete.** Tiers in the catalog (`src/domain/pricing/index.ts`)
> are verified against provider pricing pages as of 2026-12-18. The
> **task-specific quality-tier matrix** (which tier is the minimum
> capability floor for each task type and quality requirement) is
> implemented in `src/domain/suitability/quality.ts` and documented below.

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

## Tiers as recorded in the catalog (verified 2026-12-18)

### Frontier
| Provider | Model | Notes |
| --- | --- | --- |
| OpenAI | GPT-5.2 | |
| Anthropic | Claude Fable 5.2, Claude Opus 5.5 | |
| Google | Gemini 4 Carbon | `availability: preview` |

### High
| Provider | Model | Notes |
| --- | --- | --- |
| OpenAI | GPT-5.1 | |
| Anthropic | Claude Sonnet 5.5 | |
| Mistral AI | Mistral Large 4 | |
| DeepSeek | DeepSeek V4-Pro | peak-hour pricing (×2) |
| Together (hosted) | Kimi K3, GLM-5.3 | |

### Standard
| Provider | Model | Notes |
| --- | --- | --- |
| OpenAI | GPT-5.4-mini | |
| Google | Gemini 4 Neon, Gemini 4 Hydrogen, Gemini 3.8 Flash | promotional through 2026-12-31 |
| Mistral AI | Mistral 5 Flash | |
| DeepSeek | DeepSeek V4.1 Flash | peak-hour pricing (×2) |
| Groq (hosted) | GPT-OSS 120B | |
| Groq (hosted) | GPT-OSS 20B | preview |
| Together (hosted) | DeepSeek V4.1 Flash 1214 | |

### Lightweight
| Provider | Model | Notes |
| --- | --- | --- |
| Anthropic | Claude Haiku 5.5 | prompt-length price tiers |
| Google | Gemini 3.1 Flash-Lite, Gemini 2.5 Flash-Lite | |
| Mistral AI | Mistral 5 Nano | |
| Groq (hosted) | Qwen3.8-27B | |
| Groq (hosted) | GPT-OSS 20B | preview |
| Together (hosted) | Qwen3.5 9B | |

### Legacy
| Provider | Model | Notes |
| --- | --- | --- |
| OpenAI | GPT-4o | |

## Task × Quality → Minimum Tier Matrix

This is the **capability floor** the engine uses to filter eligible models.
A model below the minimum tier is never a candidate for that task/quality
pair, even if its per-token price is lower. Price alone is NOT used as
evidence of capability.

| Task type | frontier_only | good_enough | cheapest_that_works |
| --- | --- | --- | --- |
| **chat** | frontier | standard | lightweight |
| **classification_extraction** | frontier | standard | lightweight |
| **summarisation** | frontier | high | standard |
| **code_generation** | frontier | high | standard |
| **rag_qa** | frontier | standard | lightweight |
| **agentic_multi_step** | frontier | high | high |

**Evidence basis (engineering judgment, documented):**

- **Chat / classification / RAG / extraction:** Well-studied capability gaps
  show frontier models excel at nuance and instruction following, but standard
  and lightweight models are competitive on factual Q&A and structured
  extraction when prompts are well-scoped (e.g. MMLU, GSM8K, HotpotQA public
  benchmarks). "Cheapest that works" for these is lightweight.
- **Summarisation:** Long-context faithfulness and consistency favor high+
  tiers; lightweight models hallucinate more on long inputs (SummScreen,
  QMSum benchmarks). Standard is the floor for "good enough"; lightweight
  only for "cheapest that works" on short inputs.
- **Code generation:** Multi-file reasoning, test generation, and debugging
  favor high tiers (HumanEval, MBPP, SWE-bench). Standard is the floor for
  "cheapest that works" on single-function tasks.
- **Agentic / multi-step:** Tool-use planning and state management degrade
  sharply below high tier (τ-bench, AgentBench, WebShop). Lightweight and
  standard are NOT candidates for any quality setting on agentic work —
  the engine floors all three quality levels at `high` for this task type.

`TASK_TIER_MATRIX` in `src/domain/suitability/quality.ts` is the source of
truth. `eligibleCandidates()` then applies hard compatibility checks
(context limit, output limit, cache/batch feature support, `isRecommendable`).

## What is deliberately NOT decided here

- A numeric quality score or headroom between tiers — tiers are ordinal
  floors, not cardinal utilities.
- Any pricing for Llama 3.3 70B on Groq — remains **unverified** until a
  published rate exists; the catalog entry was removed in v2.
- Preview-generation models (Gemini 4) — marked preview in the catalog and
  excluded from `isRecommendable()` until GA is confirmed.
