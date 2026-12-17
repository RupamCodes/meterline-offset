# Architecture — Offset by Meterline

## Overview

Phase 1 establishes a clean separation between the domain layer (pure TypeScript) and the UI layer (React/Next.js). The domain layer can be tested in pure Node.js and reused by server-side AI intake in future phases.

## Directory Structure

```
src/
├── app/                    # Next.js App Router
│   ├── layout.tsx          # Root layout with shared nav/footer
│   ├── page.tsx            # Landing page with verified pricing table
│   └── workload/           # Workload editor route
│       ├── layout.tsx
│       └── page.tsx        # Client component
├── components/             # Reusable UI
│   └── workload/           # Workload-specific components
│       ├── drafts.ts       # Draft state type & helpers
│       ├── line-editor-card.tsx
│       └── field.tsx       # Input, Select, Card, Badge components
└── domain/                 # Pure TypeScript, no React deps
    ├── pricing/
    │   ├── index.ts        # Catalog, provider list, tier levels
    │   └── catalog.test.ts
    └── workload/
        ├── schema.ts       # Zod workload line/document schemas
        ├── persistence.ts  # Versioned localStorage envelope
        └── persistence.test.ts
```

## Key Files

| File | Purpose |
| --- | --- |
| `src/domain/pricing/index.ts` | Typed pricing catalog (26 models, 7 providers) |
| `src/domain/workload/schema.ts` | Zod schemas for workload lines |
| `src/domain/workload/persistence.ts` | Envelope: `{ app, storageVersion, document }` |
| `src/components/workload/field.tsx` | Design-token-based components |
| `.github/workflows/ci.yml` | Lint → typecheck → test on every push |
| `vitest.config.ts` | Test configuration |

## Data Boundaries

### Domain (React-free)

- **Types:** `ModelPricing`, `WorkloadLine`, `WorkloadDocument`, `Price`
- **Functions:** `modelById`, `modelsForProvider`, `isValidPair`, `priceValue`
- **Constants:** `CATALOG`, `PROVIDERS`, `PROVIDER_MODELS`, `TIER_LEVELS`

### UI Layer

- **Types:** `LineDraft` (string fields for form inputs)
- **Functions:** `draftFromLine`, `validateDraft`, `patchDraft`
- **Components:** Render domain types, convert to/from draft format

## State Management

- **Client side:** `useState`, `useCallback`, `useMemo`
- **Persistence:** Versioned JSON envelope in `localStorage` under key `offset-by-meterline:workload`
- **Schema validation:** Zod validates the persisted document on every load
- **Error handling:** Invalid/corrupt state produces a non-crashing banner; user gets fresh start

## Design System (Phase 1)

| Token | Value |
| --- | --- |
| Background | `#F5F6F2` (paper) |
| Text | `#152B30` (ink) |
| Primary | `#086B63` (teal) |
| Warning | `#9A5B0F` (amber) |
| Fonts | Fraunces (display), Inter (body), Geist Mono (tabular nums) |

## Future Boundaries (Phase 2+)

- Deterministic cost engine → new module `src/domain/cost/`
- Plain-English intake → new module `src/domain/extraction/`
- Report generation → new module `src/domain/report/`
- Server-side AI → API route in `src/app/api/`