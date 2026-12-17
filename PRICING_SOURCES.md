# Pricing Sources — Verified on 2026-12-17

All prices are USD per million tokens unless otherwise noted. Prices in this catalog were directly copied from the provider's published pricing page on the date above. Nothing was inferred, estimated, or extrapolated.

## Verification Method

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
| Groq | <https://console.groq.com/docs/models> | Partial |
| Together AI | <https://docs.together.ai/docs/serverless/models> | Partial |

## Notes on Partial Sources

### Groq
Groq's page lists models and context limits but **does not list USD pricing** — models show "Contact Sales" or no price column at all. Llama 3.3 70B is listed as "Contact Sales".

### Together AI
ToGPU's serverless model page shows pricing only for some models (DeepSeek V4 variants, Kimi K3, GLM-5.3, Qwen). No pricing column exists for models with "Contact Sales".

### DeepSeek
DeepSeek charges peak rates (01:00–04:00 and 06:00–10:00 UTC). The catalog stores both off-peak and peak values where applicable.

### Google Gemini
- Gemini 2.5 Pro pricing was not explicitly visible; Gemini 3.1 Pro and 3.8 Flash were extracted.
- Storage pricing is per-million-tokens-per-hour (different model from input/output).
- Long-context tier for Gemini Pro switches pricing after 200k tokens.

## What is NOT included

- Groq's `llama-3.3-70b` — pricing not published ("Contact Sales")
- Any model whose price was not directly listed on the pricing page
- Any provider other than the 7 groups listed above

## Next Steps (Phase 2)

When the full catalog is finalized, consider adding:
- Monthly usage-based discounts (if any)
- Regional pricing variations (if applicable)
- Enterprise discount tiers