# Offset by Meterline

**Find the waste in your LLM bill.**

Offset is a cost-intelligence tool for LLM workloads. Describe your requests manually or in plain English, price them against a verified multi-provider catalog, and see where spend can move through model replacement, routing, caching, and batching.

> **Disclosure:** Meterline is a fictional product created for the Credex Round 1 internship assessment. Any 20% committed-capacity discount shown in the app is strictly hypothetical.

## Current Status (Phase 4D — Complete)

- **Manual workload editor** with live validation and corruption-safe `localStorage` drafts.
- **Plain-English AI intake** (`POST /api/intake`) powered by Groq `openai/gpt-oss-20b` with strict Zod validation, per-field provenance (`explicit` / `inferred` / `unknown`), and full manual confirmation before analysis.
- **Deterministic cost engine** across 7 provider groups (prices verified against official pages on 2026-12-18; unknown prices returned explicitly as `null`).
- **Results & conversion experience** (`/results`) with summary tiles, savings breakdown bar, per-workload recommendations, exact CTA thresholds (`> $1,000/mo`, `< $50/mo`, `$50–$1,000/mo`), and accessible optional lead capture.
- **Immutable shareable reports** (`/report/[id]`) with server-side recalculation, unguessable UUIDs, dynamic Open Graph image (`opengraph-image.tsx`), and Twitter/X summary card metadata. No signup or email is required to view results or create a shareable link.
- **Private lead capture & transactional email** (`POST /api/leads`) with Supabase `service_role`-only storage, independent rate-limit buckets, rolling 24-hour advisory-locked deduplication, and Resend free-tier integration (`updates.rupam.dev` verified; `EMAIL_FROM=Offset <noreply@updates.rupam.dev>`).

## Live Deployment

- **Production URL:** <https://meterline-offset.vercel.app>
- **GitHub Repository:** <https://github.com/RupamCodes/meterline-offset>
- **GitHub Actions CI:** Passing (commit `15dadcc`)
- **Vercel Project:** `rupams-projects-57496701/meterline-offset`

## Verified Quality Gates (2026-12-19)

| Check | Result |
| --- | --- |
| Unit Tests | 163/163 passing |
| TypeScript (strict) | ✅ Pass |
| ESLint | ✅ Pass (9 warnings, 0 errors) |
| Next.js Production Build | ✅ Pass |
| Lighthouse (Desktop) | Perf 100 · A11y 93 · BP 100 · SEO 90 |
| Lighthouse (Mobile) | Perf 100 · A11y 93 · BP 100 · SEO 90 |
| Lead Capture + Deduplication | ✅ Verified |
| Report Creation + Public Sharing | ✅ Verified |
| Dynamic OG Image | ✅ Verified |
| Resend Domain (`updates.rupam.dev`) | ⚠️ DNS verified (SPF/MX/DKIM); `EMAIL_FROM` uses `updates.rupam.dev` (not `onboarding@resend.dev`). Non-owner delivery & live Vercel env pending manual check. |
| Groq Key & Secret Scan | ⚠️ No secrets in git history/tracked files; local key responds HTTP 200. Rotation/revocation & Vercel sync require manual dashboard/CLI access. |

## Data Handling & Privacy

- **Browser drafts:** In-progress workload drafts are stored locally in `localStorage`.
- **AI processing:** Only when you explicitly use plain-English extraction is your description sent to `POST /api/intake` (Groq API).
- **Public reports:** Only when you click **Create shareable link** (or request an emailed report) is a validated, server-recalculated snapshot persisted in Supabase under an unguessable UUID. Public reports and social previews **never** include email, company, role, or raw intake text.
- **Private leads:** Optional contact submissions (`email`, `company`, `role`, `monthlySpendBand`) are stored privately in Supabase behind Row Level Security (`service_role` only).
- **Transactional email:** Sent via Resend when configured, capped at 50 emails/day globally and 3/hour per IP.

## Development

```bash
pnpm install
cp .env.example .env.local  # fill in Supabase, Groq, RATE_LIMIT_SECRET, and optional Resend keys
pnpm dev
```

App runs at <http://localhost:3000>.

## Scripts

| Script | Purpose |
| --- | --- |
| `dev` | Start Turbopack dev server |
| `build` | Production build |
| `typecheck` | TypeScript strict mode check |
| `lint` | ESLint (React + TypeScript rules) |
| `test` | Vitest unit and regression tests (163 tests across 11 files) |

## Pricing Sources

All model prices were verified against official provider pricing pages on **2026-12-18**:

| Provider | Pricing URL |
| --- | --- |
| OpenAI | <https://developers.openai.com/api/docs/pricing> |
| Anthropic | <https://platform.claude.com/docs/en/about-claude/pricing> |
| Google | <https://aistudio.google.com/docs/pricing> |
| Mistral AI | <https://docs.mistral.ai/inference/pricing> |
| DeepSeek | <https://api-docs.deepseek.com/quick_start/pricing/> |
| Groq | <https://console.groq.com/docs/models> |
| Together AI | <https://docs.together.ai/docs/serverless/models> |
