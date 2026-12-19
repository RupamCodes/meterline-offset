# Architecture — Offset by Meterline

## Overview

Phase 1 establishes a clean separation between the domain layer (pure TypeScript) and the UI layer (React/Next.js). Phase 2 adds a deterministic cost optimization engine, a task-specific quality matrix, a re-verified pricing catalog v2, and a functional results view. Phase 3B adds AI-powered workload intake with strict validation, atomic server-side rate limiting with token budgeting, and durable report persistence. The domain layer remains testable in pure Node.js and reusable by server-side AI intake.

## Directory Structure

```
src/
├── app/                    # Next.js App Router
│   ├── layout.tsx          # Root layout with shared nav/footer
│   ├── page.tsx            # Landing page with verified pricing table
│   ├── api/                # Server-side API routes (Phase 3B)
│   │   ├── intake/route.ts # AI workload extraction (Groq)
│   │   └── reports/route.ts # Report creation & persistence (Supabase)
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
│   │   ├── field.tsx       # Input, Select, Card, Badge components
│   │   └── ai-intake.tsx   # AI-powered workload extraction UI (Phase 3B)
│   └── results/            # Results-specific components (Phase 2)
│       ├── summary-tiles.tsx
│       ├── line-card.tsx
│       ├── breakdown-bar.tsx
│       ├── assumptions.tsx
│       ├── format.ts
│       └── types.ts
├── lib/                    # Server-side utilities (Phase 3B)
│   ├── ai/
│   │   ├── groq.ts         # Groq AI adapter with strict validation
│   │   ├── validation.ts   # Zod schemas for AI extraction with provenance
│   │   └── validation.test.ts
│   ├── rate-limit.ts       # Atomic rate limiting & budget enforcement (Supabase RPC)
│   └── rate-limit.test.ts
└── domain/                 # Pure TypeScript, no React deps
    ├── pricing/
    │   ├── index.ts        # Catalog v2, providers, tiers, isRecommendable
    │   └── catalog.test.ts
    ├── suitability/        # Task-specific quality matrix (Phase 2)
    │   └── quality.ts
    ├── cost/               # Deterministic cost engine (Phase 2)
    │   ├── engine.ts
    │   ├── engine.test.ts
    │   ├── engine.edge.test.ts
    │   └── engine.defects.test.ts
    └── workload/
        ├── schema.ts       # Zod workload line/document schemas
        ├── persistence.ts  # Versioned localStorage envelope
        ├── persistence.test.ts
        ├── drafts-schema.ts
        ├── drafts.test.ts
        └── ids.ts
supabase/
└── migrations/
    ├── 001_rate_limits.sql # Rate limit tables, atomic RPC functions
    └── 002_reports.sql     # Reports & leads tables, RPC functions
```

## Key Files

| File | Purpose |
| --- | --- |
| `src/domain/pricing/index.ts` | Typed pricing catalog v2 (26 models, 7 providers), verified 2026-12-18 |
| `src/domain/suitability/quality.ts` | Task × quality → minimum tier, hard compatibility checks, candidates ranked by standard monthly cost |
| `src/domain/cost/engine.ts` | Deterministic optimization: cohorts, cache, batch, routing, Meterline sim |
| `src/domain/workload/persistence.ts` | Versioned envelope + loadPriority (newer autosave beats older save) |
| `src/lib/ai/validation.ts` | Strict Zod validation for AI extraction with per-field provenance |
| `src/lib/ai/groq.ts` | Groq API adapter with structured output and provenance |
| `src/lib/rate-limit.ts` | Atomic rate limiting (IP/global), token budget ($5/day ceiling) via Supabase RPC |
| `src/app/api/intake/route.ts` | POST /api/intake — AI extraction endpoint with rate limiting & budget |
| `src/app/api/reports/route.ts` | POST /api/reports — Server-recalculated report creation with validation |
| `supabase/migrations/001_rate_limits.sql` | Atomic rate limit & budget tables/functions with service-role only access |
| `supabase/migrations/002_reports.sql` | Reports & leads with allowlisted fields, service-role only access |
| `src/app/results/page.tsx` | Results view: reads storage → runs engine → renders breakdown |
| `src/components/results/breakdown-bar.tsx` | Accessible stacked bar + data-table mirror |
| `.github/workflows/ci.yml` | Lint → typecheck → test on every push |
| `vitest.config.ts` | Test configuration with path aliases |

## Data Boundaries

### Domain (React-free)

- **Pricing:** `ModelPricing`, `PricingCatalog`, `PROVIDERS`, `PROVIDER_MODELS`, `TIER_LEVELS`, `isRecommendable`
- **Suitability:** `eligibleCandidates`, `cheapestCompatible`, `isCompatible`, `requiredTier`, `TASK_TIER_MATRIX`
- **Cost:** `analyzeWorkload`, `analyzeLine`, `lineCostOnModel`, `lineCostRouting`, `ENGINE` assumptions
- **Workload:** `WorkloadLine`, `WorkloadDocument`, `loadPriority`, `saveDrafts`, `saveDocument`

### UI Layer

- **Workload:** `LineDraft`, `draftFromLine`, `validateDraft`, `patchDraft`, `AiExtractedLine` (with provenance)
- **Results:** `LineAnalysis`, `WorkloadTotals`, `ResultsPayload`, `SummaryTiles`, `LineCard`, `BreakdownBar`, `AssumptionsPanel`

### Server/Infra (Phase 3B)

- **Rate Limiting:** IP hourly (5/hr), global minute (5/min), global daily (40/day) — atomic via Supabase RPC
- **Budget:** Daily ceiling $5.00, per-request max $0.10 — atomic reservation via Supabase RPC
- **Reports:** Immutable snapshots under UUID, server-side recalculation, allowlisted fields only
- **AI Validation:** Zod schemas reject invented providers/models, blank numbers, out-of-range values; tracks per-field provenance (explicit/inferred/unknown)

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

## Phase 3B Deliverables

### AI Workload Intake (Groq)
- **Model:** `openai/gpt-oss-20b` (free tier, structured JSON output)
- **Validation:** Strict Zod schema with canonical provider/model catalog
- **Provenance:** Per-field tracking (explicit/inferred/unknown) — no silent defaults
- **Frontend:** Cards show source badges, unknown fields highlighted for user completion
- **Error handling:** Invalid extractions returned for review, not discarded

### Atomic Rate Limiting & Budget (Supabase)
- **IP hourly:** 5 requests/hour per hashed IP
- **Global minute:** 5 requests/minute
- **Global daily:** 40 requests/day
- **Budget:** $5.00 daily ceiling, $0.10 max/request
- **Atomicity:** Single-transaction check-and-increment via conditional UPDATE
- **Security:** Service-role only table access; RPC execute granted to service_role only
- **Fail-closed:** Any Supabase error → deny request

### Report Persistence (Supabase)
- **Immutable snapshots:** UUID, catalog version, workload, analysis, totals
- **Server-side recalculation:** Cost engine runs on API layer, results stored
- **Allowlisting:** Only canonical fields stored — no unknown properties or PII
- **RLS:** Service-role only; no public read policies
- **Rate limited:** 10 report creations/hour per IP

### SQL Migrations
- `001_rate_limits.sql`: Tables (rate_limit_ip_hour, rate_limit_global_minute, rate_limit_global_day, budget_daily) + atomic RPC functions + cleanup
- `002_reports.sql`: Tables (reports, leads) + RPC functions (report_create, report_get, lead_create, rate_limit_report_create) + RLS + grants

## Test Coverage (138 tests)

| Category | Tests |
| --- | --- |
| Workload schema | 17 |
| Pricing catalog integrity | 10 |
| Persistence | 16 |
| Drafts (UUIDs, blank/zero, reload, storage failure) | 25 |
| Cost engine (15+ hand-calculated) | 35 |
| AI validation (strict, provenance, regression) | 13 |
| Rate limiting & budget (atomic, fail-closed) | 14 |

## CI / Build

```bash
pnpm lint       # ESLint
pnpm typecheck  # tsc --noEmit
pnpm test       # Vitest (138 tests)
pnpm build      # Next.js production build (6 routes)
```


---

## Phase 4A / 4B Backend & Conversion Updates (2026-12-19)

- **Single typed RPC transport (`src/lib/supabase-rpc.ts`):** All Supabase RPC calls use native `fetch` + `AbortController` with a 5s bounded timeout and real cancellation, typed against `Database["public"]["Functions"]`. No credentials, emails, or full payloads are logged.
- **Independent rate-limit buckets (`005_independent_rate_limits_and_lead_dedup.sql`):** Dedicated `rate_limit_report_ip_hour` (10/hr) and `rate_limit_lead_ip_hour` (5/hr) tables isolated from AI intake (`5/hr` IP, `5/min` global, `40/day` global, `$5/day` ceiling).
- **Rolling 24h concurrency-safe lead deduplication (`006_leads_fields_and_email_delivery.sql`):** `lead_create_v2` acquires a transaction-scoped advisory lock (`pg_advisory_xact_lock`) keyed by normalized email + `report_id`, preventing duplicates across UTC midnight and concurrent submissions. Stores `company`, `role`, `monthly_spend_band`, `conversion_intent`, and `email_status`.
- **Transactional email (`src/lib/email/resend.ts`):** Uses Resend REST API with `Idempotency-Key: lead:<leadId>`, HTML + plain-text templates, fictional-Meterline disclaimers, and durable quotas (`email_quota_reserve`: 50/day global, 3/hr per IP). Distinguishes `provider_accepted` from confirmed inbox delivery and preserves captured leads + report links on failure or missing configuration.
- **Shareable reports & social preview:** `src/app/report/[id]/opengraph-image.tsx` renders a dynamic `1200×630` PNG via `next/og` containing only non-PII savings figures.
- **Conversion thresholds (`src/lib/conversion.ts`):** `> $1,000/mo` (`committed_capacity`), `< $50/mo` (`price_alerts`), `$50–$1,000/mo` (`report_email`).
