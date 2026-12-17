# Unit Economics — Offset by Meterline

> **Phase 1 Status: Not implemented.** The cost engine arrives in Phase 2.

## Planned Model

### Per-Request Cost Calculation

```
Cost = (inputTokens × inputPrice + outputTokens × outputPrice) / 1,000,000
```

### Cache-Adjusted Cost

When `repeatedInputPrefixPct > 0`:
```
uncachedInputTokens = inputTokens × (1 - repeatedInputPrefixPct/100)
cost = (uncachedInputTokens × inputPrice + outputTokens × outputPrice) / 1,000,000
```

If cache read pricing exists:
```
cacheCostPerMtok = cache.read
cost = (uncachedInputTokens × inputPrice + cacheHitTokens × cacheCostPerMtok + outputTokens × outputPrice) / 1,000,000
```

### Batch Discount

Some providers (Anthropic, Google) offer 50% discount via Batch API:
```
batchInputPrice = normalInputPrice × 0.5
batchOutputPrice = normalOutputPrice × 0.5
```

Applicable when `batchEligiblePct` allows deferral.

## Example

A workload line:
- Provider: OpenAI
- Model: GPT-4o
- Monthly requests: 100,000
- Avg input: 2,000 tokens
- Avg output: 500 tokens
- Cacheable prefix: 30%
- Batch eligible: 20%

Unit cost (GPT-4o input: $2.50/Mtok, output: $10/Mtok)
- Uncached input: 2,000 × 0.7 = 1,400 tokens
- Cost per request = (1,400 × $2.50 + 500 × $10) / 1,000,000 = $0.01035
- Monthly cost = 100,000 × $0.01035 = $1,035

### After Batch Discount (for 20% batchable)
- Batch cost: 20,000 × 0.4 = 8,000 uncached, 12,000 cached
- Regular cost: 80,000 × $0.01035 = $828
- Total: $828 (batch discounted) + $387 = $1,215 ❌

(Actually: batch enables 50% reduction on batchable portion)

- Batchable portion cost at 50%: 10,000 × ($0.00825) = $82.50
- Regular cost: 90,000 × $0.01035 = $931.50
- Total with batch: $1,014 (saving: $21)