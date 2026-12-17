# Prompts — Offset by Meterline

> **Phase 1 Status: Not implemented.** Plain-English intake is reserved for Phase 3. No prompts are defined in this build.

## Future Use — Phase 3

When plain-English intake becomes available, the following prompts will be used to extract workload data from free-text:

### Prompt: Workload Extraction

```prompt
You are a structured data extraction assistant. Given the user's paragraph describing their LLM usage, extract the following fields and return only a JSON object.

Fields:
- provider: One of: openai, anthropic, google, mistral, deepseek, groq, together
- model: The specific model name (e.g., "gpt-5.2", "claude-opus-5-5")
- monthlyRequests: Number of API calls per month (integer)
- inputTokensPerRequest: Average input tokens per request (integer)
- outputTokensPerRequest: Average output tokens per request (integer)
- taskType: One of: chat, classification_extraction, summarisation, code_generation, rag_qa, agentic_multi_step
- qualityRequirement: One of: frontier_only, good_enough, cheapest_that_works
- repeatedInputPrefixPct: Percentage of each request's input that repeats across requests (0-100)
- batchEligiblePct: Percentage of requests that can wait up to 24 hours for batch processing (0-100)

If a value is unknown or cannot be inferred, set it to null and add the key to "unknowns" array.

Return only JSON, no explanation.
```

### Prompt: Confirmation

```prompt
I extracted the following workload parameters from your description. Confirm these are correct, or let me know what should change:

[rendered table with extracted values]

If any field is wrong, reply with the corrected value as JSON. Example: {"monthlyRequests": 250000}
```