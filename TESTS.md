# Tests — Offset by Meterline

## Test Suite Summary

| File | Tests | Status |
| --- | --- | --- |
| `src/domain/workload/schema.test.ts` | 17 | ✓ passed |
| `src/domain/pricing/catalog.test.ts` | 10 | ✓ passed |
| `src/domain/workload/persistence.test.ts` | 16 | ✓ passed |

Total: 43 tests passing

## Test Categories

### Workload Schema Tests (`schema.test.ts`)

**Valid data:**
- Accepts a fully valid line
- Accepts numeric strings from input elements (coercion)
- Accepts zero for volume fields
- Accepts boundary percentages (0 and 100)

**Invalid numeric ranges:**
- Rejects negative monthly requests
- Rejects negative token counts
- Rejects percentages above 100 (including negative)
- Rejects non-finite numbers (NaN, Infinity)
- Rejects non-integer request and token counts (whole numbers required)
- Rejects non-numeric garbage strings

**Required fields:**
- Rejects an empty model
- Rejects a missing UUID line id
- Rejects an unknown provider
- Rejects an unknown task type
- Rejects a missing quality requirement

**Provider/model combinations:**
- Accepts valid provider/model pair
- Rejects a model that the provider does not bill for
- Rejects an unknown model under a valid provider

### Catalog Tests (`catalog.test.ts`)

**Catalog structure:**
- Has version "1.0.0" and verification date "2026-12-17"
- No duplicate modelIds
- Every provider/model combination in `PROVIDER_MODELS` exists in CATALOG
- Every model in CATALOG is reachable from its provider's pair list

**DeepSeek SKU invariants:**
- Exposes exactly two native DeepSeek model SKUs
- Hosted DeepSeek models are distinct entries under `together` provider

**Price states:**
- Every listed price is finite and > 0
- Unknown prices are explicit (state: "unknown")
- Long-context tiers reference a threshold and carry their own prices

**Pair validation:**
- `isValidPair()` accepts real pairs, rejects invented ones

### Persistence Tests (`persistence.test.ts`)

- Reports empty when nothing is stored
- Round-trips a saved document
- The stored envelope is self-describing and versioned
- Rejects corrupt JSON without throwing
- Rejects a non-object stored value
- Rejects a value from another app
- Rejects an unsupported storage version (reports found version)
- Rejects a document with an invalid provider/model pair
- Rejects a document with out-of-range percentages
- `clearWorkload` makes the next load report empty

## Running Tests

```bash
pnpm test        # Run all tests
pnpm test:watch  # Watch mode
```