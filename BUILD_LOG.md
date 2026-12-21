# Build Log

## Day 1 — 2026-12-17

Hours worked: ~2 h (work session bounded by commit timestamps 20:35 → 22:22 local time; no session timer was kept, so this is the measured span, not claimed labor time)

Shipped today:
- Next.js App Router project foundation: TypeScript, Tailwind CSS, Zod, Vitest, pnpm, strict tsconfig, CI workflow
- Domain layer (React-free): versioned model pricing catalog, strongly typed workload schema, versioned localStorage persistence
- Manual workload editor (`/workload`) with add/edit/remove lines, live validation, provider/model selection, reload persistence
- Landing page with original visual system and verified catalog table
- Initial automated test suite (schema, catalog integrity, persistence)
- **Phase 1B corrective pass (same day):**
  - Workload ID fix: replaced the temporary `line-0` counter IDs with SSR-safe v4 UUIDs (`src/domain/workload/ids.ts`); `generateLineId` re-rolls until the ID is absent from the current set so restored + added lines cannot collide. Regression tests generate real drafts and assert 2,000 unique IDs.
  - Save handler: removed the duplicate manual numeric conversion and the unsafe `as WorkloadLine[]` assertion. The save path now coerces drafts through the canonical Zod schema (`coerceDraftsToLines`) — one conversion — so blank input fails validation while an explicitly entered `0` stays valid.
  - Reliable reload persistence: split storage into two versioned keys — in-progress drafts and explicitly-saved documents. Partially completed forms persist and resume; hydration is gated behind a flag so stored state is never overwritten by the initial blank draft.
  - Storage exceptions: save/clear return success booleans; the UI confirms only when storage accepted the write and surfaces an error notice on refusal (quota / disabled storage).
  - Regression tests: added `drafts.test.ts` covering valid submission, blank numeric input, explicit zero, duplicate IDs, reload persistence of partial drafts, adding lines after restoration, and storage-failure reporting.
  - Documentation corrections: removed the misleading "SSRF-safe" claim, qualified the "verified" catalog claims (1 entry has unpublished pricing), corrected the file count (all 13 mandatory Markdown files exist), and marked full pricing/tier research as Phase 2.

Learned:
- Versioned, self-describing storage envelopes (app id + storage version) make corrupt or stale saved state rejectable instead of guessable
- An ID shape mismatch between the generator (`line-0`) and the schema (`uuid`) is a real defect even when no test catches it: the persisted document would have failed `workloadLineSchema` on load

Stuck on:
- None

Tomorrow:
- Independent technical review of Phase 1 / 1B, then Phase 2 (cost engine)

---

## Browser verification record (2026-12-17, Phase 1B)

What was actually verified in a real browser (Playwright, screenshots in `docs/screenshots/`):
- Desktop: filled line renders with a "Valid" badge (`01-desktop-valid-line.png`); add line / remove / clear interaction paths exercised
- Mobile: initial state and a filled valid line (`02-mobile-initial.png`, `03-mobile-valid-line.png`)

What was verified in tests only, NOT in a browser:
- Corrupted-storage recovery (corrupt JSON, wrong app id, unsupported version) was verified via the `FakeStorage` fake in `persistence.test.ts` / `drafts.test.ts`, not by corrupting a real browser's localStorage and reloading it. Earlier build-log wording that bundled this under "browser verification" was overstated and is corrected here.

## Defect log (Phase 1B)

| # | Defect | Resolution |
| --- | --- | --- |
| 1 | Editor generated `line-0` IDs while `workloadLineSchema` requires UUIDs | SSR-safe `uuidv4()` in `src/domain/workload/ids.ts`; `generateLineId(existing)` guarantees no collision against restored + added lines |
| 2 | Save handler ran a second, manual numeric conversion and cast `as WorkloadLine[]` | Single canonical coercion via `coerceDraftsToLines`; blank fields fail, entered `0` passes |
| 3 | Drafts were not reliably persisted across reloads; hydration could clobber stored state | Two versioned keys (drafts / document); hydration gated behind `hydrated` flag so initial draft never overwrites stored data |
| 4 | Save/clear confirmed success even when localStorage threw | All storage operations now report success; UI confirms only on success and shows an error notice on refusal |
| 5 | Tests used hand-built UUID fixtures only | New `drafts.test.ts` exercises actually generated drafts, blank/zero inputs, duplicate IDs, reload persistence, add-after-restore, storage failure |
| 6 | No real browser interaction evidence | Desktop + mobile screenshots captured (3 files) — but see the correction above: corrupted-storage recovery is test-level evidence, not browser-level |
| 7 | BUILD_LOG.md did not use the exact assignment format | Reformatted to one entry per actual calendar day (`Day N — date / Hours / Shipped / Learned / Stuck / Tomorrow`); hours recorded from commit timestamps, not estimated |
| 8 | Docs claimed "SSRF-safe", "fully verified catalog", and an incorrect file count | All three corrected; catalog claim now distinguishes the verified entries from the 1 entry with unpublished pricing; all 13 mandatory files confirmed present |

---

## Day 2 — 2026-12-18 (Phase 2: foundation, catalog v2, quality matrix, cost engine, results, Phase 2B corrective pass)

Hours worked: _[to be filled by Rupam]_

Shipped today:
- **Preflight corrections:** Fixed hydration priority (newer autosaves beat older explicit saves), added required draft timestamps, honest save failures with read-back confirmation, regression test for save → edit → refresh, corrected BUILD_LOG (one entry per calendar day, honest hours, corrected browser verification claim).
- **Pricing catalog v2 (verified 2026-12-18):** Re-verified all 7 providers against live pricing pages. 26 models across OpenAI (GPT-5.2/5.1/5.4-mini/5.4-nano/4o, batch rates added), Anthropic (Fable 5.2, Opus 5.5, Sonnet 5.5, Haiku 5.5 with long-context cache read/write), Google (Gemini 4 Carbon/Neon/Hydrogen + 3.1/3.8/2.5 Flash-Lite), Mistral (Large 4, 5 Flash/Nano), DeepSeek (Flash + V4-Pro with peak/off-peak and cache peak read), Groq (GPT-OSS 120B/20B + Qwen3.8-27B), Together (DeepSeek V4.1 Flash 1214, Kimi K3, GLM-5.3, Qwen3.5 9B with cache reads). O-series dropped (no longer listed), Llama 3.3 70B removed (Contact Sales), preview models marked and excluded from recommendations.
- **Task-specific quality matrix:** 6 task types × 3 quality levels → minimum tier floor (documented in MODEL_TIERS.md with evidence rationale). `isRecommendable()` excludes preview, legacy, unverified entries. `eligibleCandidates()` uses shared rate-resolution module for standard pricing consistency.
- **Deterministic cost engine (`src/domain/cost/engine.ts` + `rates.ts`):** Pure TS, no React/AI. Shared canonical rate resolution (`rates.ts`) handles context thresholds, peak pricing, batch rates, cache eligibility (with Anthropic 512-token minimum), read/write costs, storage charges. Cohorts: batch vs real-time (disjoint); real-time input split once (repeated vs non-repeated); cache read vs cold write priced separately (60% hit assumption distinct from prefix %); batch cohort priced at published rates only, no cache discount stacked; DeepSeek off/peak blended (35/168 h peak); Meterline 20% simulated discount shown separately; unknown prices return null, never fictional savings.
- **Results experience (`/results`):** Reads freshest workload from storage, runs engine, renders Offset visual identity. Summary tiles (current/optimized/savings/Meterline). Per-line cards with reasons, top-3 options, scenario comparison. Accessible breakdown bar with separate model/cache/batch segments + reconciliation table + ARIA labels. Meterline discount shown separately. Assumptions panel with explicit engine parameters and source URLs. Zero-usage, unpriced, already-optimal states handled. No email required.
- **Phase 2B corrective pass:**
  - **Edge-case fixes:**
    - Sonnet 5.5 cache minimum: Updated `CACHE_MIN_PROMPT_TOKENS` to 512 for Opus/Sonnet/Haiku (Anthropic docs specify 512 for 5.x models). 100-token prefix no longer yields cache savings; 512-token prefix enables caching. Regression tests: 100-token prefix = $400 (no savings), 512-token prefix = $54.272 (cache enabled).
    - DeepSeek V4 Pro peak blend: Rate resolution correctly blends off-peak/peak using 35/168 h week-share. Baseline $183.425 matches hand calculation.
    - Haiku 5.5 context limit: `priceRealtimeCohort()` now rejects requests where `input + output > contextTokens` (200k for Haiku 5.5). 199k input + 2k output correctly returns null.
    - DeepSeek V4 Pro candidate pricing: `eligibleCandidates()` uses shared rate resolution (including peak blend), so standard pricing matches blended baseline ($183.425).
    - Cache eligibility uses repeated prefix length (not total input) against 512-token minimum.
    - Context limit checks input+output against contextTokens.
  - **Full scenario enumeration:** `analyzeLine()` now enumerates ALL valid scenarios across ALL compatible candidates (stay, swap, routing) with all supported cache/batch feature combinations. Each scenario independently priced; the minimum is selected. Regression: GPT-5.2 classification workload now correctly finds Gemini 2.5 Flash Lite batch-only at $65.625 instead of $82.0875.
  - **Results UX improvements:**
    - Breakdown bar shows separate model swap, caching, batching segments (teal gradients) with reconciliation table.
    - Aggregated per-line `savingsBreakdown` passed to `BreakdownBar`.
    - Meterline discount shown separately on explicitly eligible spend.
    - High/low savings CTA states on results page.
    - Mobile-responsive assumptions panel.
  - **Catalog/docs corrections:**
    - OpenAI: batch rates for all models; o-series dropped.
    - Anthropic: Haiku 5.5 long-context `cacheWrite5m` = $0.625/M.
    - Groq: Added GPT-OSS 20B (preview), Qwen3.8-27B.
    - Together: Cache reads for DeepSeek V4.1 Flash 1214, Kimi K3, GLM-5.3.
    - DeepSeek: Kept 2 native SKUs; peak/off-peak + cache peak verified.
    - Preview models marked and excluded from `isRecommendable()`.
  - **Documentation updates:** `PRICING_SOURCES.md`, `MODEL_TIERS.md`, `ARCHITECTURE.md`, `TESTS.md`, `BUILD_LOG.md` (consolidated duplicate Dec 18 entries).
  - **Verification:** lint, typecheck, 110 tests, production build all pass. Browser verification: desktop + mobile screenshots captured.

Learned:
- Shared rate-resolution module is essential for candidate ranking / engine consistency.
- Cache minimum is 512 tokens for Anthropic 5.x models (not 1024).
- DeepSeek peak blend must be applied in `eligibleCandidates()` for candidate ranking consistency.
- Haiku 5.5 context limit is 200k total (input + output), not just input.
- Full scenario enumeration across all candidates is necessary for true optimization.
- `cheapestCompatible()` is no longer needed; full enumeration supersedes it.

Stuck on:
- None

Tomorrow:
- Phase 3: AI intake, Supabase backend, abuse protection

---

## Browser verification record (2026-12-18, Phase 2/2B final)

What was actually verified in a real browser (Playwright, screenshots in `docs/screenshots/`):
- Landing page: desktop (`landing-desktop-2b.png`) and mobile (`landing-mobile-2b.png`)
- Workload editor: desktop (`workload-desktop-2b.png`) and mobile (`workload-mobile-2b.png`) with pre-filled valid line
- Results page: desktop (`results-desktop-2b.png`) and mobile (`results-mobile-2b.png`) showing summary tiles, breakdown bar with model/cache/batch segments, per-line cards, assumptions panel

What was verified in tests only, NOT in a browser:
- All 6 edge-case regression tests (cache minimum, Sonnet 512, 150k-input pricing, long-context cache, DeepSeek peak, Haiku context limit)
- Full scenario enumeration verification
- 110 total automated tests (17 schema + 10 catalog + 16 persistence + 25 drafts + 35 cost engine + 6 edge + 1 defect)

---

## Defect log (Phase 2B, final)

| # | Defect | Resolution |
| --- | --- | --- |
| 1 | Claude workload with 100 repeated-prefix tokens (below 512 minimum) incorrectly claimed cache savings ($390.60 vs $400 baseline) | Updated `CACHE_MIN_PROMPT_TOKENS` to 512 for Opus/Sonnet/Haiku per Anthropic docs. `isCacheEligible()` uses repeated prefix tokens. Regression test: 100-token prefix = $400 (no savings). |
| 2 | 150k-input Haiku workload had inconsistent candidate/baseline pricing ($15.05 vs $75.25) | `eligibleCandidates()` uses shared `inputPrice()`/`outputPrice()` from `rates.ts` (honors long-context tier + peak blend). Both candidate ranking and engine baseline use identical rate resolution. Regression test: baseline = $75.25. |
| 3 | Haiku long-context cache used base write price ($0.125) instead of long-context write price ($0.625) | Added `cacheWrite5m` to `longContext` in catalog (Haiku 5.5 long: $0.625/M). `rates.ts::cacheWritePrice()` resolves long-context write price when active. Regression test: 150k input, 60% prefix, cache enabled → $55.45. |
| 4 | Sonnet 5.5 with 512-token repeated prefix (at 512 min) should enable caching | Cache minimum updated to 512; 512-token prefix enables cache. Cost = $54.272 vs $102.40 baseline. |
| 5 | DeepSeek V4 Pro standard pricing must include peak blend | `eligibleCandidates()` uses shared `inputPrice()`/`outputPrice()` which include peak blend. Baseline = $183.425. |
| 6 | Haiku 5.5 rejects workloads exceeding 200k total context (input+output) | `priceRealtimeCohort()` checks `input + output <= contextTokens`. 199k + 2k = 201k → null. |

---

## Final verification summary (2026-12-19)

| Check | Result |
| --- | --- |
| Lint | ✓ (4 warnings only) |
| Typecheck | ✓ |
| Tests | ✓ 110 passed (17 schema + 10 catalog + 16 persistence + 25 drafts + 35 cost engine + 6 edge + 1 defect) |
| Production build | ✓ |
| Desktop screenshots | ✓ Landing, Workload, Results |
| Mobile screenshots | ✓ Landing, Workload, Results |
| Git working tree | Clean |

Commit hashes:
- 64b0927: Phase 2B initial
- f9dc434: Phase 2 docs
- e510ddb: Phase 2 results
- b158429: Phase 2 domain
- 6b813a5: BUILD_LOG corrections
- 000f4c9: Preflight

Ready for independent review.

---

## Day 3 — 2026-12-19 (Phase 3B: AI intake, Supabase backend, atomic rate limiting, report persistence)

Hours worked: _[to be filled by Rupam]_

Shipped today:
- **AI workload intake (Groq):** `openai/gpt-oss-20b` free-tier model with structured JSON output. Strict Zod validation against canonical provider/model catalog. Per-field provenance tracking (explicit/inferred/unknown) — no silent defaults. Invalid extractions returned for user review, not discarded.
- **Strict AI validation (`src/lib/ai/validation.ts`):** Zod schemas reject invented providers/models, blank strings as numbers, out-of-range values, NaN/Infinity, non-integer counts. Workload count limited to 20. Unknown fields preserved as `null` with provenance flags. Helper functions: `getUnknownFields`, `isLineComplete`, `aiLineToWorkloadInput`.
- **Frontend AI intake UI (`src/components/workload/ai-intake.tsx`):** Source badges (teal=explicit, amber=inferred, neutral=unknown) per field. Unknown fields highlighted in amber warning box. Warnings for inferred numeric fields. Errors for missing required fields. User confirms extracted workloads or edits manually.
- **Atomic rate limiting & budget (Supabase RPC):**
  - IP hourly: 5 requests/hour per hashed IP (HMAC-SHA256 with secret)
  - Global minute: 5 requests/minute
  - Global daily: 40 requests/day
  - Budget: $5.00 daily ceiling, $0.10 max/request
  - Atomicity: Single-transaction check-and-increment via conditional UPDATE with `WHERE count < limit`
  - Race condition prevention: INSERT ... ON CONFLICT + exception handling
  - Security: RLS enabled, service-role only table access; RPC execute granted to service_role only, revoked from anon/authenticated
  - Fail-closed: Any Supabase error → deny request
- **Report persistence (Supabase):**
  - Immutable snapshots under UUID with catalog version, workload, analysis, totals
  - Server-side recalculation: cost engine runs on API layer, results stored
  - Allowlisting: Only canonical fields stored — no unknown properties or PII
  - RLS: Service-role only; no public read policies
  - Rate limited: 10 report creations/hour per IP (separate from AI intake)
- **SQL Migrations:**
  - `001_rate_limits.sql` v3: Tables (rate_limit_ip_hour, rate_limit_global_minute, rate_limit_global_day, budget_daily) + atomic RPC functions (check_and_increment pattern) + status functions + cleanup + GRANT/REVOKE for service_role
  - `002_reports.sql` v3: Tables (reports, leads) + RPC functions (report_create with analysis/totals params, report_get, lead_create, rate_limit_report_create) + RLS + GRANT/REVOKE
- **Credential handling:** Missing Supabase/Groq credentials return 503 gracefully, do not break build. `.env.example` updated with all required keys.

Learned:
- Conditional UPDATE with `WHERE count < limit` + RETURNING is the cleanest atomic check-and-increment pattern in Postgres
- Supabase RPC with typed args/returns via `Database['public']['Functions']` provides end-to-end type safety
- Per-field provenance is essential for AI extraction UX — users must know what was guessed vs stated
- Fail-closed design means any DB error results in denial, preventing abuse during outages

Stuck on:
- None

Tomorrow:
- Verify Supabase migrations on free project, test live AI extraction, confirm rate-limit rejection, verify report persistence

---

## Browser verification record (2026-12-19, Phase 3B)

What was actually verified in a real browser (Playwright, screenshots in `docs/screenshots/`):
- [To be filled after verification]

What was verified in tests only, NOT in a browser:
- All 13 AI validation tests (strict schemas, provenance, invented provider/model rejection)
- All 14 rate limit/budget tests (atomic operations, fail-closed, $5 ceiling)
- 138 total automated tests (17 schema + 10 catalog + 16 persistence + 25 drafts + 35 cost engine + 13 AI validation + 14 rate limit + 8 edge/defect)

---

## Final verification summary (2026-12-19)

| Check | Result |
| --- | --- |
| Lint | ✓ (warnings only) |
| Typecheck | ✓ |
| Tests | ✓ 138 passed (17 schema + 10 catalog + 16 persistence + 25 drafts + 35 cost engine + 13 AI validation + 14 rate limit + 8 edge/defect) |
| Production build | ✓ |
| Git working tree | Clean |

Commit hashes:
- 8270cf4: Phase 3 initial
- [current]: Phase 3B fixes (TypeScript, SQL, rate limiting, reports, AI validation, tests, docs)

Ready for Phase 4 planning.

---

## Phase 4A — 2026-12-19 (Backend Recovery & Security Stabilization)

Root causes identified and fixed:
- **Syntax/parse blocker (misdiagnosed previously as Turbopack `Promise`/`https` bug):** `src/app/api/leads/route.ts` line 70 was missing the closing `}` for the `https.request` response callback, breaking `typecheck`, `lint`, and `next build`.
- **Unsafe debug routes & unused dep:** Removed `/api/test-http` and `/api/test-supabase` (which invoked `rate_limit_lead_create` with `SUPABASE_SERVICE_ROLE_KEY` via unauthenticated `GET`). Removed unused `undici`. Added `supabase/.temp/` to `.gitignore`.
- **Fragmented transport & verbose logging:** Consolidated all Supabase RPC calls onto `src/lib/supabase-rpc.ts` (`fetch` + `AbortController` bounded timeout with real cancellation, typed against `Database["public"]["Functions"]`, no `any`, no credential/email/payload logging).
- **HTTP status semantics:** `/api/intake` now returns `503` on database failure/timeout (via `unavailable: true`) and `429` only on actual quota exhaustion.
- **Database migrations:**
  - Fixed stray `h` syntax error in `supabase/migrations/001_rate_limits.sql` (`END IF;h` → `END IF;`).
  - Added and pushed forward-only `supabase/migrations/005_independent_rate_limits_and_lead_dedup.sql` to linked project `mpjkrsfloguqlymjifav`: dedicated `rate_limit_report_ip_hour` and `rate_limit_lead_ip_hour` tables isolated from AI intake, case-insensitive `lead_duplicate_check`, and concurrency-safe unique index `leads_unique_email_report_day_idx` (mapped from Postgres `23505` to HTTP `409`). All RPCs remain `service_role`-only.
- **Reports UI cleanup:** Fixed uninterpolated `mailto:` subject in `src/app/report/[id]/ReportClient.tsx` and replaced placeholder `/price-alerts` link with `/workload`.

Verification (2026-12-19):
- `pnpm lint`: 0 errors, 9 pre-existing warnings
- `pnpm typecheck`: PASS
- `pnpm test`: 10/10 files, 153/153 tests PASS (added `src/app/api/routes.regression.test.ts` with 13 regression tests)
- `pnpm build`: PASS (Turbopack, debug routes absent)
- Live integration against local production server (`next start -p 3099`):
  - `GET /api/test-http`: 404, `GET /api/test-supabase`: 404
  - `GET /api/reports/not-a-uuid`: 400, missing UUID: 404
  - `POST /api/reports`: 201, `GET /api/reports/:id`: 200 (no PII/email), `GET /report/:id`: 200 (no raw `{savingsPct}` or `/price-alerts`)
  - `POST /api/leads`: 201, uppercase duplicate: 409, burst `#3–#6`: `[400, 400, 400, 429]`
  - `POST /api/intake` (same IP immediately after lead 429): passed rate limit to live Groq extraction (HTTP 422 validation response — independent bucket confirmed)
  - Concurrent 5× `GET /api/reports/:id`: `[200, 200, 200, 200, 200]` in 1822ms
  - Unauthenticated direct Supabase RPC `rate_limit_lead_create`: HTTP 401


---

## Phase 4B — 2026-12-19 (Launch Experience, Lead Capture, Resend Integration, Dynamic OG)

Shipped:
- **Forward-only migration `006_leads_fields_and_email_delivery.sql`** (pushed to `mpjkrsfloguqlymjifav`):
  - Added `company`, `role`, `monthly_spend_band`, `conversion_intent`, `email_status`, `email_provider_id`, `email_error`, `email_attempted_at`, `updated_at` to `leads`.
  - Replaced UTC calendar-day unique index with `lead_create_v2` using transaction-scoped Postgres advisory lock (`pg_advisory_xact_lock`) for true rolling 24-hour concurrency-safe deduplication across UTC midnight.
  - Added `email_quota_daily` (50/day global cap) and `rate_limit_email_ip_hour` (3/hr per IP) + `email_quota_reserve` and `lead_update_email_status` RPCs (`service_role`-only).
- **Resend transactional email (`src/lib/email/resend.ts` + `src/app/api/leads/route.ts`):**
  - Free-tier REST API integration with `RESEND_API_KEY`, `EMAIL_FROM`, `APP_URL`.
  - HTML + plain-text report summary built from authoritative server-side snapshot with estimate & fictional-Meterline disclaimers.
  - `Idempotency-Key: lead:<leadId>`, bounded 6s abort timeout, distinguishes `provider_accepted` from confirmed inbox delivery, preserves lead + report link on failure or missing config.
  - **Blocker:** `RESEND_API_KEY`, `EMAIL_FROM`, and `APP_URL` are not configured in `.env.local`; no live email delivery could be tested yet.
- **Results conversion & shareable reports (`src/components/results/share-and-convert.tsx`, `src/lib/conversion.ts`):**
  - Shareable link generation (`POST /api/reports`) without email or signup + copy link.
  - Exact CTA thresholds: `> $1,000/mo` (`committed_capacity`), `< $50/mo` (`price_alerts`), `$50–$1,000/mo` (`report_email`).
  - Accessible optional lead form (`email` required; `company`, `role`, `monthlySpendBand` optional).
  - Fixed raw `{&apos;}` typo in `/results` empty state.
- **Dynamic Open Graph image (`src/app/report/[id]/opengraph-image.tsx`):** `1200×630` PNG via `next/og` showing savings figures with zero PII. Fixed Satori `display: flex` constraint caught during live verification.
- **Report page polish (`src/app/report/[id]/ReportClient.tsx`):** Caught by browser verification — removed duplicate header/footer, fixed inverted Meterline 20% discount display (`meterlineSavingsMonthly` vs `meterlineMonthly`), and added table cell padding/overflow handling for 390px mobile.
- **Docs updated:** `README.md`, `LANDING_COPY.md`, `ARCHITECTURE.md`, `TESTS.md`, `.env.example`, `BUILD_LOG.md`.

Verification (2026-12-19):
- `pnpm lint`: 0 errors, 9 pre-existing warnings
- `pnpm typecheck`: PASS
- `pnpm test`: 11/11 files, 163/163 tests PASS
- `pnpm build`: PASS (Turbopack)
- Live Groq AI extraction (`POST /api/intake`): **HTTP 200** (`openai` / `gpt-5.2` / `good_enough`, 0 errors, schema unchanged)
- Live report + OG image + concurrent leads: `POST /api/reports` **201**, `GET /report/:id/opengraph-image` **200** (`image/png`, 37,422 bytes), concurrent `POST /api/leads` **`[201, 409]`** (`emailStatus: "skipped_unconfigured"`), `GET /report/:id` **200** (no email/company/PII, `og:image=true`)
- Browser verification (`1440px` desktop & `390px` mobile): `/`, `/report/[id]`, `/results`, and `/workload` loaded with 0 console errors; 3 visual/math defects caught on `/report/[id]` and fixed above.

---

## Day 4 — 2026-12-20

**Hours worked:** ~0.5 h (Phase 6 audit & verification session; no external session timer)

**Shipped today:**
- Completed full audit of all 13 root Markdown files against the original `Web Dev Assignment 2026 Credex.pdf` brief: verified `README.md` internal links/screenshots (all resolve), `RETRO.md` per-answer word counts (196 / 169 / 173 / 174 / 161 words — all inside 150–400), `GTM.md` (492 words), `UNIT_ECONOMICS.md` (577 words), and `METRICS.md` (411 words).
- Fixed two off-by-one word-count labels in `LANDING_COPY.md` (Hero: 6 → 7 words, ≤10; Subheadline: 22 → 23 words, ≤25).
- Re-ran automated quality gates locally on checkpoint `6521138`: `pnpm test` (**163/163 passed** across 11 files in 382ms), `pnpm typecheck` (**pass**), and `pnpm lint` (**0 errors, 9 pre-existing warnings**).
- Re-verified tracked files and git history for hardcoded secrets: clean (`.env.example` placeholder `re_your_resend_api_key` only; `.env*` gitignored).
- Updated `docs/SUBMISSION_CHECKLIST.md` to reflect accurate December 20, 2026 status across automated, partially verified, and pending manual requirements.
- Confirmed `docs/DEMO_VIDEO_SCRIPT.md` is ready to record with shot-by-shot narration and macOS recording workflow.

**Learned:**
- Catching small factual mismatches (like `LANDING_COPY.md` stating 6/22 words instead of 7/23) during a scripted audit prevents unnecessary friction during automated first-pass checks.
- Local macOS sandbox shells isolate `osxkeychain` (`fatal: failed to get: -50`) and block outbound requests to `fonts.googleapis.com` and `meterline-offset.vercel.app`, so final push, GitHub Actions verification, `next build` with Google Fonts, and live deployed flow checks require an authenticated user terminal/browser outside the sandbox.

**Stuck on:**
- **GitHub push & Actions CI:** Remote `origin/main` is still at `c86d07e`; local commits `5995957`, `6521138`, and today's docs commit could not be pushed from this environment (`osxkeychain` error `-50`; `gh` CLI unauthenticated).
- **Live Vercel & email checks:** `meterline-offset.vercel.app` is blocked by sandbox URL policy, and local `vercel` CLI is logged out.
- **External manual deliverables:** 0 of 3 real customer interviews completed (`CUSTOMER_CONVERSATIONS.md`), demo video not yet recorded/uploaded, Groq key rotation/revocation & Vercel env sync unverified.

**Tomorrow:**
- Push pending commits from an authenticated local terminal and verify green GitHub Actions CI on `main`.
- Complete 3 real customer interviews (never fabricated) and record/upload the 2–3 minute demo video using `docs/DEMO_VIDEO_SCRIPT.md`.
- Run final live reachability, Resend non-owner inbox test, Groq key rotation check, and Lighthouse mobile audit before submitting the Credex Google Form.

### December 20 follow-up — AI-assisted simulated validation

- Independently inspected the live landing page and tested one two-workload AI extraction; reproduced stale shipped-feature copy and an invalid model identifier causing no rows to appear.
- In an isolated clone of the project, corrected landing and privacy copy, constrained the prompt to catalog model IDs, added exact provider-scoped alias normalization and preserved independently valid rows when another row fails. Kept manual review and strict validation.
- Corrected Google implicit-cache eligibility using the provider's documented token floors; clarified that explicit cache storage charges are not modeled. Added five regression tests, including all seven synthetic baseline arithmetic checks and two Gemini cache examples.
- Recorded evidence and limitations in `AI_CUSTOMER_VALIDATION.md`. These were AI-assisted simulations, not human customer interviews; no customer research was invented.
- No expenditure, production changes, credential changes or rate-limit changes. Working-copy commit awaits fast-forward integration into the original repository. Actual added session duration was not timed; no hours invented.

- Follow-up quality gates in isolated clone: 168/168 tests, typecheck pass, ESLint 0 errors/9 existing warnings, and Next.js production build pass.

---

## Day 5 — 2026-12-21 (Submission finalization)

**Hours worked:** _[to be filled by Rupam]_

**Shipped today:**
- **Demo video delivered:** Recorded the walkthrough from `docs/DEMO_VIDEO_SCRIPT.md` (production assets in `~/meterline-demo-production/`, kept out of this repo per the "app source must stay clean" rule) and uploaded to YouTube as an unlisted video: <https://youtu.be/BVFNXixrd5c>. Added the URL to `README.md` alongside a disclosure that the voiceover is AI-generated (synthetic macOS `say` narration), consistent with the demo production constraints.
- **`DEVLOG.md` added at repo root:** commit-derived day-by-day development log (2026-12-17 → 2026-12-21) built strictly from `git log` hashes and messages; no invented dates or work.
- **Submission checklist re-verified** (`docs/SUBMISSION_CHECKLIST.md`): updated stale "awaiting push" status (local and `origin/main` were already in sync at `d67e776`), marked the demo video item complete in the repo, and re-recorded which items remain manual (customer interviews, Groq key rotation/revocation, Vercel production email env + non-owner inbox test).
- **Quality gates re-run on the final tree** (results recorded in the commit message and checklist): `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`.

**Learned:**
- Keeping the demo production toolchain outside the app repo (separate directory, symlinks to shared `node_modules`) makes it trivial to prove the submission tree only contains the deliverable itself.

**Stuck on:**
- 0 of 3 real customer interviews completed (`CUSTOMER_CONVERSATIONS.md`) — requires actual human conversations; per the assignment, invented interviews are a disqualifier, so this is reported honestly as incomplete rather than filled in.
- Groq key rotation/revocation, Vercel production env-var sync for `RESEND_API_KEY`/`EMAIL_FROM`/`APP_URL`, and the non-owner inbox receipt test all require dashboard/owner access that this environment does not have.

**Tomorrow:**
- Deadline day: from an authenticated terminal, confirm green GitHub Actions on the final `main`, re-run live Lighthouse mobile on the deployed URL, and complete any remaining manual verification before submitting the Credex Google Form.

