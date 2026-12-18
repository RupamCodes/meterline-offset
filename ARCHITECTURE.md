# Architecture — Offset by Meterline

## Overview

Phase 1 establishes a clean separation between the domain layer (pure TypeScript) and the UI layer (React/Next.js). Phase 2 adds a deterministic cost optimization engine, a task-specific quality matrix, a re-verified pricing catalog v2, and a functional results view. The domain layer remains testable in pure Node.js and reusable by server-side AI intake in future phases.

## Directory Structure

```
src/
├── app/                    # Next.js App Router
│   ├── layout.tsx          # Root layout with shared nav/footer
│   ├── page.tsx            # Landing page with verified pricing table
│   ├── workload/           # Workload editor route
│   │   ├── layout.tsx
│   │   └── page.tsx        # Client component
│   └── results/            # Results/analysis route (Phase 2)
│       ├── layout.tsx
│       └── page.tsx        # Client component
├── components/             # Reusable UI
│   ├── workload/           # Workload-specific components
│   │   ├── drafts.ts       # Draft state type & helpers
│   │   ├── line-editor-card.tsx
│   │   └── field.tsx       # Input, Select, Card, Badge components
│   └── results/            # Results-specific components (Phase 2)
│       ├── summary-tiles.tsx
│       ├── line-card.tsx
│       ├── breakdown-bar.tsx
│       ├── assumptions.tsx
│       ├── format.ts
│       └── types.ts
└── domain/                 # Pure TypeScript, no React deps
    ├── pricing/
    │   ├── index.ts        # Catalog v2, providers, tiers, isRecommendable
    │   └── catalog.test.ts
    ├── suitability/        # Task-specific quality matrix (Phase 2)
    │   └── quality.ts
    ├── cost/               # Deterministic cost engine (Phase 2)
    │   ├── engine.ts
    │   └── engine.test.ts
    └── workload/
        ├── schema.ts       # Zod workload line/document schemas
        ├── persistence.ts  # Versioned localStorage envelope
        ├── persistence.test.ts
        ├── drafts-schema.ts
        ├── drafts.test.ts
        └── ids.ts
```

## Key Files

| File | Purpose |
| --- | --- |
| `src/domain/pricing/index.ts` | Typed pricing catalog v2 (26 models, 7 providers), verified 2026-12-18 |
| `src/domain/suitability/quality.ts` | Task × quality → minimum tier, hard compatibility checks, candidates ranked by standard monthly cost |
| `src/domain/cost/engine.ts` | Deterministic optimization: cohorts, cache, batch, routing, Meterline sim |
| `src/domain/workload/persistence.ts` | Versioned envelope + loadPriority (newer autosave beats older save) |
| `src/app/results/page.tsx` | Results view: reads storage → runs engine → renders breakdown |
| `src/components/results/breakdown-bar.tsx` | Accessible stacked bar + data-table mirror |
| `.github/workflows/ci.yml` | Lint → typecheck → test on every push |
| `vitest.config.ts` | Test configuration |

## Data Boundaries

### Domain (React-free)

- **Pricing:** `ModelPricing`, `PricingCatalog`, `PROVIDERS`, `PROVIDER_MODELS`, `TIER_LEVELS`, `isRecommendable`
- **Suitability:** `eligibleCandidates`, `cheapestCompatible`, `isCompatible`, `requiredTier`, `TASK_TIER_MATRIX`
- **Cost:** `analyzeWorkload`, `analyzeLine`, `lineCostOnModel`, `lineCostRouting`, `ENGINE` assumptions
- **Workload:** `WorkloadLine`, `WorkloadDocument`, `loadPriority`, `saveDrafts`, `saveDocument`

### UI Layer

- **Workload:** `LineDraft`, `draftFromLine`, `validateDraft`, `patchDraft`
- **Results:** `LineAnalysis`, `WorkloadTotals`, `ResultsPayload`, `SummaryTiles`, `LineCard`, `BreakdownBar`, `AssumptionsPanel`

## State Management

- **Client side:** `useState`, `useCallback`, `useMemo`
- **Persistence:** Two versioned keys (`:workload-drafts` + `:workload-document`); `loadPriority` picks the freshest state; `saveDrafts`/`saveDocument` confirm by read-back
- **Schema validation:** Zod validates on every load; corrupt/invalid state produces a non-crashing banner
- **Error handling:** Storage refusal is reported honestly — UI never claims success on failure

## Design System

| Token | Value |
| --- | --- |
| Background | `#F5F6F2` (paper) |
| Text | `#152B30` (ink) |
| Primary | `#086B63` (teal) |
| Warning | `#9A5B0F` (amber) |
| Fonts | Fraunces (display), Inter (body), Geist Mono (tabular nums) |

## Phase 2 Deliverables

### Verified pricing catalog v2 (2026-12-18)
- OpenAI: GPT-6/5.5/5.4/5.2/5.1/4o generations (o-series dropped)
- Anthropic: Fable 5.2, Opus 5.5, Sonnet 5.5, Haiku 5.5 (long-context tiers)
- Google: Gemini 4 Carbon/Neon/Hydrogen + 3.1/3.8/2.5 Flash-Lite (cache storage rates)
- Mistral: Large 4, 5 Flash, 5 Nano (cache read)
- DeepSeek: Flash + V4-Pro (peak/off-peak ×2, cache read with peak)
- Groq: GPT-OSS 120B, Qwen3.8-27B
- Together: DeepSeek V4.1 Flash 1214, Kimi K3, GLM-5.3, Qwen3.5 9B

### Task-specific quality matrix
- `TASK_TIER_MATRIX[taskType][quality]` → minimum tier floor (engineering judgment, documented in MODEL_TIERS.md)
- Hard compatibility: context limit, output limit, feature support (cache/batch)
- `isRecommendable` excludes preview, legacy, unverified entries

### Deterministic cost engine
- **Cohorts (no double-counting):**
  - Requests split once: batch-eligible vs real-time
  - Real-time input split once: repeated-prefix (cacheable) vs non-repeated
  - Cache read vs cold write priced separately; hit ratio = documented 60% assumption
  - Batch cohort priced at published batch rates; no cache discount stacked
- **Routing:** Fixed reference share (50%) of real-time cohort to cheaper eligible model
- **DeepSeek:** Off/peak blended by uniform-week assumption (35 h/168 h peak)
- **Meterline discount:** 20% committed-capacity, simulated on 100% optimized spend, shown separately
- **Unknown prices:** Return null, never invent fictional savings

### Results experience
- Summary tiles (current / optimized / monthly savings / Meterline)
- Per-line cards with reasons, top-3 options, scenario compare
- Breakdown bar: visual + accessible data table; segments telescope to baseline − optimized
- Assumptions panel with explicit engine parameters and source URLs

## Test Coverage (103 tests)

| Category | Tests |
| --- | --- |
| Workload schema | 17 |
| Pricing catalog integrity | 10 |
| Persistence | 16 |
| Drafts (UUIDs, blank/zero, reload, storage failure) | 25 |
| Cost engine (15+ hand-calculated) | 35 |

## CI / Build

```bash
pnpm lint       # ESLint
pnpm typecheck  # tsc --noEmit
pnpm test       # Vitest (103 tests)
pnpm build      # Next.js production build (4 routes)
```
