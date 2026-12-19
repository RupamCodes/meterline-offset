# Retrospective — Offset by Meterline

## 1. The hardest bug you hit, and how you found it

The hardest bug was a cascading backend failure in Phase 4A that had been misdiagnosed earlier as a Turbopack compatibility bug involving `Promise` and Node's `https` module. When I picked up stabilization, `typecheck`, `lint`, and `next build` were all failing, and two unauthenticated debug endpoints (`/api/test-http` and `/api/test-supabase`) had been left in the tree from earlier troubleshooting attempts.

I suspected the issue wasn't Turbopack at all, because standard Next.js API routes handle async network calls cleanly. I stripped back to inspecting the parse errors directly in `src/app/api/leads/route.ts` and found the actual culprit on line 70: a missing closing brace `}` on the `https.request` response callback. That single syntax error broke compilation across the entire route graph.

Once that was clear, I went further than patching the brace: I removed both unsafe debug routes (which invoked `rate_limit_lead_create` with `SUPABASE_SERVICE_ROLE_KEY` on unauthenticated `GET` requests), deleted the unused `undici` dependency, and consolidated every Supabase RPC call onto a single typed helper (`src/lib/supabase-rpc.ts`) using native `fetch` plus `AbortController` with real request cancellation. Re-running `pnpm typecheck`, `pnpm lint`, `pnpm test`, and `pnpm build` passed immediately, and live integration tests confirmed `/api/test-http` and `/api/test-supabase` returned `404` while concurrent report reads returned `200`.

## 2. A decision you reversed during the week, and what changed your mind

Midway through Phase 4, I reversed my decision to deduplicate leads using a **UTC calendar-day unique Postgres index** (`leads_unique_email_report_day_idx`) and replaced it with a **rolling 24-hour transaction-scoped advisory lock** (`pg_advisory_xact_lock`) inside `lead_create_v2`.

Initially, the unique index looked simpler and guaranteed concurrency safety via Postgres `23505` conflict errors. What changed my mind was thinking through the real user boundary across midnight UTC: a visitor submitting at 23:55 UTC and retrying at 00:05 UTC would bypass a calendar-day index and receive a duplicate transactional email ten minutes later — exactly the kind of edge case that hurts trust and wastes free-tier Resend quota. At the same time, doing a naive `SELECT` followed by `INSERT` would reintroduce a race condition under simultaneous requests.

In migration `006_leads_fields_and_email_delivery.sql`, I dropped the calendar-day index constraint and moved deduplication into `lead_create_v2` using a transaction-scoped advisory lock keyed on normalized email plus report ID. A regression test firing two concurrent `POST /api/leads` requests for the same email and report confirmed `[201, 409]` with exactly one provider call.

## 3. How your intake prompt evolved

Early versions of the plain-English intake prompt treated extraction as a best-effort fill task: if a user wrote a vague description like *"We run a support bot on GPT-4-class models, about 40k chats a month, long system prompt, and a nightly job that tags 200k tickets"*, the model tended to silently invent token counts, choose deprecated or nonexistent model IDs (for example returning generic aliases instead of exact catalog SKUs), or emit blank strings where numbers belonged.

That broke downstream Zod validation and risked feeding made-up numbers into a tool whose whole value proposition is transparent, deterministic math. To fix it, I redesigned the prompt and output contract (`src/lib/ai/validation.ts`) around **strict catalog grounding and explicit per-field provenance**. Every extracted field now carries an `explicit`, `inferred`, or `unknown` flag, unknown fields stay `null` rather than receiving silent defaults, and the system refuses invented provider/model combinations. On the frontend (`src/components/workload/ai-intake.tsx`), teal/amber/neutral badges make users review and confirm inferred values before any cost is calculated, and failures or timeouts fall back cleanly to the manual form.

## 4. How you used AI coding tools

I used AI coding assistants (Claude and Gemini) throughout the build for scaffolding boilerplate, drafting Zod schemas, writing Vitest regression suites, troubleshooting SQL migrations, and organizing documentation. Keeping them on narrow, verifiable tasks sped up iteration significantly — especially across the 163 automated tests covering cost-engine edge cases and API route regression scenarios.

What I did **not** trust them with blindly was pricing accuracy, mathematical reconciliation, security claims, or external verification statuses. Every model price and cache threshold in `PRICING_SOURCES.md` had to match official documentation, and every verification claim had to be backed by actual tool output.

One concrete time an assistant was wrong and I caught it: in an earlier verification report, the docs claimed Resend's custom sending domain (`updates.rupam.dev`) had a *"free-tier restriction: only to account owner email."* That restriction applies to `onboarding@resend.dev` / unverified domains, not properly DNS-verified custom domains. During final verification I checked the DNS records directly (SPF/MX/DKIM present on `send.updates.rupam.dev` and `resend._domainkey.updates.rupam.dev`), discovered `.env.local.production` was missing `RESEND_API_KEY` and `EMAIL_FROM`, and rewrote `TESTS.md` and `README.md` with strictly truthful evidence.

## 5. Self-rating (1 to 10)

- **Discipline — 7/10:** I kept detailed daily logs, defect tables, and clean incremental commits, though commits are currently compressed across 3 calendar days (Dec 17–19) instead of 5+ days and real customer interviews are still pending.
- **Code quality — 8/10:** Strict TypeScript, React-free domain modules, canonical rate resolution, typed Supabase RPC helpers, and 163 passing unit/regression tests keep the codebase clean and maintainable.
- **Design sense — 8/10:** The landing page, workload editor, results breakdown bar, and dynamic `1200×630` Open Graph image look cohesive across desktop and mobile, with Lighthouse scores recorded at 100 Performance and 93 Accessibility.
- **Problem-solving — 9/10:** Diagnosing the mislabeled Turbopack syntax bug, switching to full scenario enumeration, and fixing subtle cache-minimum/peak-blend/context-limit edge cases showed strong systematic debugging.
- **Product thinking — 8/10:** Separating deterministic math from AI intake, surfacing provenance badges, keeping Meterline's 20% discount strictly hypothetical, and avoiding signup walls before results align well with how engineers actually trust a cost tool.
