# Offset by Meterline

Offset is a free LLM cost-intelligence web app built for engineering leads and founders whose API bills keep growing. Describe your workloads manually or in plain English, price them against a verified multi-provider catalog, and see exactly where spend can drop through model right-sizing, routing, prompt caching, and batching — with no signup required to view or share results.

> **Disclosure:** Meterline is a fictional product created for the Credex Round 1 internship assessment. Any 20% committed-capacity discount shown in the app is strictly hypothetical.

## Live Deployment & Demo

- **Production URL:** <https://meterline-offset.vercel.app>
- **GitHub Repository:** <https://github.com/RupamCodes/meterline-offset>
- **GitHub Actions CI:** `.github/workflows/ci.yml` (runs `pnpm lint`, `pnpm typecheck`, `pnpm test` on every push to `main`)
- **Demo Video:** <https://youtu.be/BVFNXixrd5c> *(2:15–2:45 walkthrough; shot-by-shot script in [`docs/DEMO_VIDEO_SCRIPT.md`](docs/DEMO_VIDEO_SCRIPT.md))*

> **Demo narration disclosure:** The demo video's voiceover is AI-generated (synthetic macOS `say` text-to-speech), not a human recording. Meterline is a fictional product; any 20% committed-capacity discount shown in the video is hypothetical.
- **Full Evidence Index:** [`docs/EVIDENCE.md`](docs/EVIDENCE.md) · **Submission Checklist:** [`docs/SUBMISSION_CHECKLIST.md`](docs/SUBMISSION_CHECKLIST.md)

## Screenshots

| Landing Page (Desktop) | Workload Editor (Desktop) | Results & Breakdown (Desktop) |
| --- | --- | --- |
| ![Landing page desktop](docs/screenshots/landing-desktop-2b.png) | ![Workload editor desktop](docs/screenshots/workload-desktop-2b.png) | ![Results page desktop](docs/screenshots/results-desktop-2b.png) |

Mobile views (`landing-mobile-2b.png`, `workload-mobile-2b.png`, `results-mobile-2b.png`) and earlier Phase 1 captures live in [`docs/screenshots/`](docs/screenshots/).

## Decisions (5 Key Trade-Offs)

1. **Deterministic math over LLM recommendations.** The LLM is used strictly for turning plain-English descriptions into validated structured workloads (`POST /api/intake`). Pricing, quality filtering, lever interaction, and reconciliation are 100% deterministic TypeScript so engineers can audit every cent and nothing is ever double-counted.
2. **Full scenario enumeration instead of greedy heuristics.** Rather than picking the cheapest model first and tacking on caching or batching afterward, `analyzeLine()` enumerates all valid stay/swap/routing + cache/batch combinations across compatible candidates and picks the true minimum. This adds minimal CPU time at workload scale and prevents suboptimal recommendations (such as missing batch-only cheaper tiers).
3. **Zero signup wall before value.** Drafts persist locally in versioned `localStorage`, and shareable public `/report/[id]` links can be generated without an email address. Lead capture is strictly optional and appears only after the user sees their results, maximizing trust and shareability.
4. **Rolling 24-hour advisory locks over UTC calendar-day unique indexes.** Early lead deduplication used a Postgres UTC day index, which allowed duplicate emails across UTC midnight (e.g., 23:55 → 00:05). Moving to `pg_advisory_xact_lock` inside `lead_create_v2` guarantees concurrency-safe rolling 24-hour deduplication without race conditions.
5. **Fail-closed atomic Supabase RPCs + send-only Resend key.** All rate limits, daily spend caps ($5/day), and email quotas (50/day global, 3/hr per IP) run inside Postgres transactions behind `service_role`-only RLS. Any database error returns HTTP `503` (not `429`), and the Resend API key is scoped to send-only (least privilege).

## Quick Start

### Install & Run Locally

```bash
pnpm install
cp .env.example .env.local  # populate Supabase, Groq, RATE_LIMIT_SECRET, and optional Resend vars
pnpm dev
```

App runs at <http://localhost:3000>.

### Environment Variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `SUPABASE_URL` | For AI intake, reports & leads | Linked Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | For AI intake, reports & leads | Server-only key for RLS-protected RPCs |
| `RATE_LIMIT_SECRET` | For AI intake, reports & leads | Min 32-char HMAC secret for hashing client IPs |
| `GROQ_API_KEY` | For AI intake | Server-only key for `openai/gpt-oss-20b` extraction |
| `RESEND_API_KEY` | Optional | Send-only Resend key for transactional report emails |
| `EMAIL_FROM` | Optional | Verified custom sender (e.g., `Offset <noreply@updates.rupam.dev>`) |
| `APP_URL` | Optional | Public origin used in report links inside emails |

### Deploy

Push to `main` (connected to Vercel project `rupams-projects-57496701/meterline-offset`), apply SQL migrations in `supabase/migrations/` to your Supabase project, and configure the environment variables above in **Vercel → Settings → Environment Variables (Production)**.

## Verified Quality Gates (re-verified 2026-12-21)

| Check | Result |
| --- | --- |
| Unit & Regression Tests | 168/168 passing across 11 files (`pnpm test`) |
| TypeScript (strict) | Pass (`pnpm typecheck`) |
| ESLint | Pass — 0 errors, 9 pre-existing warnings (`pnpm lint`) |
| Next.js Production Build | Pass (`pnpm build`) |
| Lighthouse (Desktop, Phase 4D) | Perf 100 · A11y 93 · BP 100 · SEO 90 |
| Lighthouse (Mobile, Phase 4D) | Perf 100 · A11y 93 · BP 100 · SEO 90 |
| Lead Capture + Deduplication | Verified (201 + 409 on duplicate) |
| Report Creation + Dynamic OG | Verified (`1200×630` PNG, zero PII) |
| Resend Domain (`updates.rupam.dev`) | DNS verified (SPF/MX/DKIM); `EMAIL_FROM` uses `updates.rupam.dev` (not `onboarding@resend.dev`). Non-owner delivery & live Vercel env pending manual check. |
| Groq Key & Secret Scan | No secrets in git history/tracked files; local key responds HTTP 200. Rotation/revocation & Vercel sync require manual dashboard/CLI access. |

## Scripts

| Script | Purpose |
| --- | --- |
| `pnpm dev` | Start Turbopack dev server |
| `pnpm build` | Production build |
| `pnpm typecheck` | TypeScript strict mode check |
| `pnpm lint` | ESLint (React + TypeScript rules) |
| `pnpm test` | Vitest unit and regression tests (168 tests across 11 files) |
