# Evidence Index — Offset by Meterline

Organized index of screenshots, performance evidence, and automated test results collected through **2026-12-19**.

## 1. Screenshots (`docs/screenshots/`)

### Latest Desktop & Mobile Captures (Phase 2B — 2026-12-18)

| File | View | Viewport | Size |
| --- | --- | --- | --- |
| `docs/screenshots/landing-desktop-2b.png` | Landing page (`/`) | Desktop | 489 KB |
| `docs/screenshots/landing-mobile-2b.png` | Landing page (`/`) | Mobile | 375 KB |
| `docs/screenshots/workload-desktop-2b.png` | Workload editor (`/workload`) | Desktop | 133 KB |
| `docs/screenshots/workload-mobile-2b.png` | Workload editor (`/workload`) | Mobile | 132 KB |
| `docs/screenshots/results-desktop-2b.png` | Results & breakdown (`/results`) | Desktop | 372 KB |
| `docs/screenshots/results-mobile-2b.png` | Results & breakdown (`/results`) | Mobile | 357 KB |

### Earlier Phase 1 / Phase 2 Captures

- Phase 1B (2026-12-17): `01-desktop-valid-line.png`, `02-mobile-initial.png`, `03-mobile-valid-line.png`
- Phase 2 (2026-12-18): `landing-desktop.png`, `landing-mobile.png`, `workload-desktop.png`, `workload-mobile.png`, `results-desktop.png`, `results-mobile.png`

## 2. Lighthouse Evidence (Recorded in Phase 4D, 2026-12-19)

> **Requirement:** Credex PDF requires Lighthouse mobile scores on deployed URL: Performance ≥ 85, Accessibility ≥ 90, Best Practices ≥ 90.

| Profile | Performance | Accessibility | Best Practices | SEO | Meets Threshold? |
| --- | --- | --- | --- | --- | --- |
| Desktop | 100 | 93 | 100 | 90 | ✅ Yes |
| Mobile | 100 | 93 | 100 | 90 | ✅ Yes |

*(Scores recorded in `TESTS.md` / `README.md` during Phase 4D. Re-run against the final deployed URL right before submitting the Google Form.)*

## 3. Automated Verification (Re-verified 2026-12-21)

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm test` | **168/168 passed** across 11 files | Duration ~360 ms; includes cost engine, AI validation, rate-limit, and API regression suites |
| `pnpm typecheck` | **Pass** | `tsc --noEmit`, strict mode |
| `pnpm lint` | **Pass** | 0 errors, 9 pre-existing unused-var warnings |
| `pnpm build` | **Pass** (2026-12-21) | Turbopack, all 9 routes compiled; the earlier Phase-5 "blocked by sandbox" note (Turbopack CSS worker / Google-Fonts fetch) did not recur on the Dec 21 re-run. |

### Exact Per-File Test Breakdown (`vitest run`)

| Test File | Tests | Status |
| --- | --- | --- |
| `src/domain/cost/engine.test.ts` | 35 | Passed |
| `src/domain/workload/schema.test.ts` | 23 | Passed |
| `src/domain/workload/persistence.test.ts` | 19 | Passed |
| `src/domain/workload/drafts.test.ts` | 16 | Passed |
| `src/lib/rate-limit.test.ts` | 16 | Passed |
| `src/domain/pricing/catalog.test.ts` | 13 | Passed |
| `src/lib/ai/validation.test.ts` | 15 | Passed |
| `src/app/api/routes.regression.test.ts` | 13 | Passed |
| `src/app/api/phase4b.regression.test.ts` | 10 | Passed |
| `src/domain/cost/engine.edge.test.ts` | 5 | Passed |
| `src/domain/cost/engine.defects.test.ts` | 3 | Passed |
| **Total** | **168** | **All passed** |

> **Reconciliation (2026-12-21):** The earlier "163" snapshot is from 2026-12-19. Commit `d67e776` (2026-12-20) added 5 AI-intake regression tests — 3 to `engine.test.ts` (32→35) and 2 to `ai/validation.test.ts` (13→15) — bringing the tracked total to 168.

## 4. Security & Email Verification Status (2026-12-19)

- **Tracked files & git history scan:** Clean (no real `gsk_`, `re_`, or JWT values in tracked files or commits; `.env*` gitignored).
- **Local Groq key:** Configured and verified (HTTP `200` on `/openai/v1/models` and `/openai/v1/chat/completions` with `openai/gpt-oss-20b`).
- **Resend sender domain:** `EMAIL_FROM=Offset <noreply@updates.rupam.dev>` (custom domain, not `onboarding@resend.dev`); live SPF (`send.updates.rupam.dev`), MX (`10 feedback.forge.rmta.net.`), and DKIM (`resend._domainkey.updates.rupam.dev`) verified via DNS lookup. Send-only API key scoping confirmed (`GET /domains` returns HTTP `401`, `restricted_api_key`).
- **Open manual checks:** Groq key rotation/revocation + Vercel sync, Vercel Production `RESEND_API_KEY`/`EMAIL_FROM` confirmation (absent in `.env.local.production`), non-owner email inbox receipt test, and live production HTTP check on `meterline-offset.vercel.app`.
