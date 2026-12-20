# Model Tiers — Offset by Meterline

> **Last cross-checked against code:** 2026-12-20 (`src/domain/pricing/index.ts` catalog v2.0.0 and `src/domain/suitability/quality.ts` `TASK_TIER_MATRIX`).  
> Tiers are ordinal capability floors, not numeric quality scores. **No benchmark scores or model rankings are invented here** — see § *Published Benchmark References vs. Engineering Judgment* below.

## Tier Definitions

| Tier | Description |
| --- | --- |
| **Frontier** | Highest capability; premium pricing. Suited to complex reasoning and high-stakes work. |
| **High** | Very capable, with modest trade-offs versus frontier. |
| **Standard** | Mid-range capability; cost-efficiency valued. |
| **Lightweight** | Fastest / lowest-cost tier; high-volume, lower-stakes work. |
| **Legacy** | Older model retained for baseline comparison; excluded from recommendations (`isRecommendable()` returns `false`). |

`ModelPricing.tier` is one of `frontier | high | standard | lightweight | legacy` (`TIER_LEVELS`). `availability` (`ga | preview`) is tracked separately; preview models are excluded from recommendations.

## Provider Documentation & Pricing Sources

All 27 catalog entries in `src/domain/pricing/index.ts` link to these official provider pages (verified `2026-12-18`):

- **OpenAI:** <https://developers.openai.com/api/docs/pricing>
- **Anthropic:** <https://platform.claude.com/docs/en/about-claude/pricing>
- **Google:** <https://aistudio.google.com/docs/pricing>
- **Mistral AI:** <https://docs.mistral.ai/inference/pricing>
- **DeepSeek:** <https://api-docs.deepseek.com/quick_start/pricing/>
- **Groq (hosted):** <https://console.groq.com/docs/models>
- **Together AI (hosted):** <https://docs.together.ai/docs/serverless/models>

## Tiers as Recorded in the Catalog (Cross-Checked Against `src/domain/pricing/index.ts`)

Every model appears in **exactly one** tier below, matching `CATALOG.models` verbatim.

### Frontier (4 models)
| Provider | Model (`modelId`) | Availability | Notes |
| --- | --- | --- | --- |
| OpenAI | GPT-5.2 (`gpt-5.2`) | `ga` | Recommendable |
| Anthropic | Claude Fable 5.2 (`claude-fable-5-2`) | `ga` | Recommendable; 1M context |
| Anthropic | Claude Opus 5.5 (`claude-opus-5-5`) | `ga` | Recommendable; 1M context |
| Google | Gemini 4 Carbon (`gemini-4-carbon`) | `preview` | Excluded from recommendations until GA confirmed |

### High (7 models)
| Provider | Model (`modelId`) | Availability | Notes |
| --- | --- | --- | --- |
| OpenAI | GPT-5.1 (`gpt-5.1`) | `ga` | Recommendable |
| Anthropic | Claude Sonnet 5.5 (`claude-sonnet-5-5`) | `ga` | Recommendable; 1M context |
| Google | Gemini 4 Neon (`gemini-4-neon`) | `preview` | Excluded from recommendations until GA confirmed |
| Mistral AI | Mistral Large 4 (`mistral-large-4`) | `ga` | Recommendable |
| DeepSeek | DeepSeek V4-Pro (`deepseek-v4-pro`) | `ga` | Peak-hour pricing (×2); 1M context |
| Together (hosted) | Kimi K3 (`together-kimi-k3`), GLM-5.3 (`together-glm-5.3`) | `ga` | Recommendable; hosted open weights |

### Standard (7 models)
| Provider | Model (`modelId`) | Availability | Notes |
| --- | --- | --- | --- |
| OpenAI | GPT-5.4-mini (`gpt-5.4-mini`) | `ga` | Recommendable |
| Google | Gemini 4 Hydrogen (`gemini-4-hydrogen`) | `preview` | Excluded from recommendations until GA confirmed |
| Google | Gemini 3.8 Flash (`gemini-3.8-flash`) | `ga` | Promotional pricing through `2026-12-31` |
| Mistral AI | Mistral 5 Flash (`mistral-5-flash`) | `ga` | Recommendable |
| DeepSeek | DeepSeek V4.1-Flash (`deepseek-flash`) | `ga` | Peak-hour pricing (×2); 1M context |
| Groq (hosted) | GPT-OSS 120B (`groq-gpt-oss-120b`) | `ga` | Recommendable; 131,072 context |
| Together (hosted) | DeepSeek V4.1 Flash 1214 (`together-deepseek-v4.1-flash-1214`) | `ga` | Recommendable; 1M context |

### Lightweight (8 models)
| Provider | Model (`modelId`) | Availability | Notes |
| --- | --- | --- | --- |
| OpenAI | GPT-5.4-nano (`gpt-5.4-nano`) | `ga` | Recommendable |
| Anthropic | Claude Haiku 5.5 (`claude-haiku-5-5`) | `ga` | Prompt-length price split at 100k; 200k total context |
| Google | Gemini 3.1 Flash-Lite (`gemini-3.1-flash-lite`), Gemini 2.5 Flash-Lite (`gemini-2.5-flash-lite`) | `ga` | Recommendable; 1,048,576 context |
| Mistral AI | Mistral 5 Nano (`mistral-5-nano`) | `ga` | Recommendable |
| Groq (hosted) | GPT-OSS 20B (`groq-gpt-oss-20b`), Qwen3.8-27B (`groq-qwen3.8-27b`) | `ga` | Recommendable; 131,072 context |
| Together (hosted) | Qwen3.5 9B (`together-qwen3.5-9b`) | `ga` | Recommendable; 262,144 context |

### Legacy (1 model)
| Provider | Model (`modelId`) | Availability | Notes |
| --- | --- | --- | --- |
| OpenAI | GPT-4o (`gpt-4o`) | `ga` | Baseline-only; excluded from recommendations |

*Corrections made on 2026-12-20 vs. earlier revision:*
- Removed duplicate `GPT-OSS 20B` entry from **Standard** and corrected its status to `availability: ga` in **Lightweight** (matches `src/domain/pricing/index.ts`).
- Moved `Gemini 4 Neon` from **Standard** to **High** with `availability: preview`, and marked `Gemini 4 Hydrogen` as `availability: preview` (matches `src/domain/pricing/index.ts`).
- Added `GPT-5.4-nano` explicitly to **Lightweight** and aligned DeepSeek display name (`DeepSeek V4.1-Flash`).

## Task × Quality → Minimum Tier Matrix

`TASK_TIER_MATRIX` in `src/domain/suitability/quality.ts` is the source of truth. A model below the minimum tier is never recommended for that `(taskType, qualityRequirement)` pair, regardless of price.

| Task type | `frontier_only` | `good_enough` | `cheapest_that_works` |
| --- | --- | --- | --- |
| **`chat`** | `frontier` | `standard` | `lightweight` |
| **`classification_extraction`** | `frontier` | `standard` | `lightweight` |
| **`summarisation`** | `frontier` | `high` | `standard` |
| **`code_generation`** | `frontier` | `high` | `standard` |
| **`rag_qa`** | `frontier` | `standard` | `lightweight` |
| **`agentic_multi_step`** | `frontier` | `high` | `high` |

## Published Benchmark References vs. Engineering Judgment

This document intentionally **does not** report invented per-model numeric scores. Instead, it separates (a) **public benchmark task definitions** (what failure modes exist in each task category) from (b) **engineering judgment** (setting conservative ordinal tier floors in `TASK_TIER_MATRIX`):

| Task category | Public benchmark references (task definitions) | Engineering judgment applied in `TASK_TIER_MATRIX` |
| --- | --- | --- |
| **Chat / classification & extraction / RAG Q&A** | [MMLU (Hendrycks et al.)](https://huggingface.co/papers/2009.03300), [MMLU-Pro](https://github.com/TIGER-AI-Lab/MMLU-Pro), [GSM8K](https://github.com/openai/grade-school-math), [HotpotQA](https://hotpotqa.github.io/) ([repo](https://github.com/hotpotqa/hotpot)) | Well-scoped factual Q&A, chat, and structured extraction are commonly workable on smaller models; accordingly, `good_enough` floors at `standard` and `cheapest_that_works` floors at `lightweight` (`frontier_only` remains `frontier`). |
| **Summarisation** | [SummScreen](https://arxiv.org/html/2104.07091), [QMSum (referenced in multi-stage summarization paper)](https://arxiv.org/html/2110.10150v2) | Long-input faithfulness and omission errors matter more for summarisation than for short classification; accordingly, `good_enough` floors at **`high`**, `cheapest_that_works` floors at **`standard`**, and **`lightweight` is excluded** (`frontier_only` remains `frontier`). |
| **Code generation** | [HumanEval](https://github.com/openai/human-eval), [MBPP](https://github.com/google-research/google-research/blob/master/mbpp/README.md), [SWE-bench](https://www.swebench.com/SWE-bench/) ([repo](https://github.com/swe-bench/SWE-bench)) | Multi-file reasoning, debugging, and patch synthesis degrade on smaller tiers; accordingly, `good_enough` floors at **`high`**, `cheapest_that_works` floors at **`standard`**, and **`lightweight` is excluded** (`frontier_only` remains `frontier`). |
| **Agentic / multi-step** | [τ-bench](https://github.com/sierra-research/tau-bench), [AgentBench](https://github.com/THUDM/AgentBench), [WebShop](https://arxiv.org/abs/2207.01206) | Multi-turn tool calling and state tracking are brittle on smaller tiers; accordingly, `frontier_only` floors at **`frontier`**, while **both** `good_enough` and `cheapest_that_works` floor at **`high`** (`standard` and `lightweight` are excluded). |

**Additional judgment note:** Grouping newly released or renamed provider SKUs (such as `GPT-5.x`, `Claude 5.5`, `Gemini 3.8/4`, `Mistral 5`, and hosted open-weight models on Groq/Together) into `frontier`, `high`, `standard`, and `lightweight` reflects **engineering judgment** based on each provider's published model-tier positioning and documentation, not an automated cross-provider leaderboard run. Teams considering a swap in production should evaluate candidate models on their own task-specific prompts and golden test set before migrating traffic.

## What Is Deliberately Not Decided Here

- Numeric quality scores or percentage headroom between tiers.
- Unpublished/unverified pricing (e.g., Llama 3.3 70B on Groq, which shows "Contact Sales" and is omitted from catalog v2).
- GA eligibility for preview models (`gemini-4-carbon`, `gemini-4-neon`, `gemini-4-hydrogen`), which remain excluded by `isRecommendable()` until GA is confirmed.
