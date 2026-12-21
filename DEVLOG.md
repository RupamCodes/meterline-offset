# DEVLOG — Offset by Meterline

Day-by-day development log. Every entry below is derived from the actual git history of this repository (`git log` with commit hashes); no dates or commits are invented. This log complements `BUILD_LOG.md` (which records hours, decisions and defects) with a purely commit-driven view.

## 2026-12-17 (Day 1)

| Commit | Message |
| --- | --- |
| `9ba6d01` | Initial commit from Create Next App |
| `ca1e596` | Phase 1: foundation, pricing catalog, workload editor |
| `3535676` | Phase 1B: corrective pass — workload IDs, save handler, persistence, docs |

- Project foundation: Next.js App Router, TypeScript (strict), Tailwind, Zod, Vitest, pnpm, CI workflow.
- Domain layer: versioned multi-provider model pricing catalog, strongly typed workload schema, versioned `localStorage` persistence.
- Manual workload editor (`/workload`) and landing page with original visual system.
- Phase 1B corrective pass: SSR-safe UUID line IDs, single canonical Zod coercion on save, two versioned storage keys (drafts vs. saved document), storage-failure surfacing, initial automated test suite.

## 2026-12-18 (Day 2)

| Commit | Message |
| --- | --- |
| `000f4c9` | Preflight: draft-timestamped storage, newer-autosave priority, honest save failures |
| `6b813a5` | BUILD_LOG: one entry per calendar day, honest hours, corrected browser claim |
| `b158429` | Phase 2 domain: reverified catalog v2, quality matrix, deterministic cost engine |
| `e510ddb` | Phase 2 results: functional analysis view with verified data flow |
| `f9dc434` | Phase 2 docs: updated ARCHITECTURE, MODEL_TIERS, PRICING_SOURCES, TESTS, BUILD_LOG |
| `64b0927` | Phase 2B: corrective pass — pricing regressions, optimization, catalog/docs, results UX |
| `5903c59` | Phase 2B final: edge-case fixes, full scenario enumeration, docs consolidation |
| `8270cf4` | Phase 3: AI workload intake, Supabase backend, durable abuse protection |
| `567feae` | Phase 3B: AI intake, Supabase backend, atomic rate limiting, report persistence |
| `e8292d8` | Phase 3 preflight: quality.ts peak-share fix, build-log consolidation |

- Pricing catalog v2: all 7 providers re-verified against live pricing pages; 26 models; batch rates, peak/off-peak, and cache read/write charges added.
- Task-specific quality matrix (`MODEL_TIERS.md`): 6 task types × 3 quality levels → minimum tier floor.
- Deterministic cost engine (`src/domain/cost/engine.ts` + `rates.ts`): shared rate resolution, disjoint cohorts (batch vs. real-time), cache/batch never stacked, full scenario enumeration in `analyzeLine()`.
- Results experience (`/results`): summary tiles, per-line cards, accessible breakdown bar, assumptions panel.
- Phase 2B edge-case fixes: 512-token Anthropic cache minimum, DeepSeek peak blend, Haiku 200k context limit, long-context cache write price.
- AI intake foundation with Groq `openai/gpt-oss-20b`, strict Zod validation, per-field provenance; Supabase RPCs for atomic rate limiting and report persistence.

## 2026-12-19 (Day 3)

| Commit | Message |
| --- | --- |
| `a0ce2d8` | Phase 4A: backend recovery, security cleanup, typed RPC helper, independent rate limits |
| `5b95523` | Phase 4B: conversion UX, full lead capture, Resend email, dynamic OG, docs |
| `15dadcc` | Phase 4C: separate routing savings, add model trade-offs, label illustrative notes |
| `c86d07e` | Phase 4D: email verification, Groq key rotation, docs update with Lighthouse evidence |
| `5995957` | docs: record truthful final security and email verification status |
| `6521138` | docs: complete Phase 5 Credex Round 1 assessment prep and evidence index |

- Phase 4A backend recovery: fixed a parse-blocking missing brace, removed unsafe debug routes, consolidated Supabase RPC onto a typed fetch helper, added forward-only migrations `005` (independent rate limits + lead dedup via advisory lock) and status/409 semantics.
- Phase 4B launch experience: migration `006` (lead fields, rolling 24h advisory-lock dedup, email quota caps), Resend transactional email with Idempotency-Key, shareable public `/report/[id]` links, dynamic `1200×630` OG image, conversion CTA thresholds.
- Phase 4C/4D: routing savings separated from model swaps, Lighthouse evidence (Perf 100 / A11y 93 / BP 100 / SEO 90, desktop & mobile), Groq key rotation and Resend DNS verification, truthful security/email status recording.
- Phase 5: assessment prep — evidence index (`docs/EVIDENCE.md`) and submission checklist.

## 2026-12-20 (Day 4)

| Commit | Message |
| --- | --- |
| `8d348fd` | docs: record Phase 6 Dec 20 verification audit and fix word-count labels |
| `6134937` | docs: align MODEL_TIERS with catalog and matrix, add benchmark URLs, fix deadline note |
| `d67e776` | fix: validate simulated intake findings and clarify cache assumptions |

- Phase 6 audit: re-verified all 13 root Markdown files against the brief; fixed two off-by-one word-count labels in `LANDING_COPY.md`; re-ran `pnpm test` (163/163), `pnpm typecheck`, `pnpm lint` on checkpoint `6521138`.
- `MODEL_TIERS.md` cross-checked against catalog v2.0.0 and `TASK_TIER_MATRIX`; benchmark definitions separated from engineering judgment; verified provider & benchmark URLs added.
- AI-assisted simulated validation (recorded in `AI_CUSTOMER_VALIDATION.md` — these are simulations, not human customer interviews): constrained the intake prompt to catalog model IDs, exact provider-scoped alias normalization, preserved valid rows when another row fails, corrected Google implicit-cache token floors; added 5 regression tests. At `d67e776` the tracked suite totals **168 tests across 11 files** (earlier docs citing 163 predate this commit).
- Demo video recorded (synthetic macOS `say` narration, disclosed) and uploaded: `https://youtu.be/BVFNXixrd5c`.
- **2026-12-21 (submission finalization):** added demo URL + narration disclosure to `README.md`; created `DEVLOG.md`; completed Day-4 `BUILD_LOG.md` entry; updated `docs/SUBMISSION_CHECKLIST.md`; re-ran quality gates and live smoke checks.

## Standing facts

- No hardcoded secrets in tracked files or git history; `.env*` gitignored (`.env.example` holds placeholders only).
- CI (`.github/workflows/ci.yml`) runs `pnpm lint`, `pnpm typecheck`, `pnpm test` on every push to `main` (Node 22, pnpm 12.26.0).
- Meterline is fictional; the 20% committed-capacity discount is hypothetical and labeled as such everywhere it appears.
