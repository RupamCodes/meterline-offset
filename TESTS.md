# Tests — Offset by Meterline

## Test Suite Summary (final, re-verified 2026-12-21)

| File | Tests | Status |
| --- | --- | --- |
| `src/domain/workload/schema.test.ts` | 23 | ✓ passed |
| `src/domain/pricing/catalog.test.ts` | 13 | ✓ passed |
| `src/domain/workload/persistence.test.ts` | 19 | ✓ passed |
| `src/domain/workload/drafts.test.ts` | 16 | ✓ passed |
| `src/domain/cost/engine.test.ts` | 35 | ✓ passed |
| `src/lib/ai/validation.test.ts` | 15 | ✓ passed |
| `src/lib/rate-limit.test.ts` | 16 | ✓ passed |
| `src/domain/cost/engine.defects.test.ts` | 3 | ✓ passed |
| `src/domain/cost/engine.edge.test.ts` | 5 | ✓ passed |
| `src/app/api/routes.regression.test.ts` | 13 | ✓ passed |
| `src/app/api/phase4b.regression.test.ts` | 10 | ✓ passed |

Total: **168 tests passing** across 11 files. *(Earlier "163" figures in this file and `docs/EVIDENCE.md` predate commit `d67e776`, which added 5 AI-intake regression tests — 3 to `engine.test.ts` and 2 to `ai/validation.test.ts` — and is now the tracked total.)*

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
- Has version "2.0.0" and verification date "2026-12-18"
- No duplicate modelIds
- Every provider/model combination in `PROVIDER_MODELS` exists in CATALOG
- Every model in CATALOG is reachable from its provider's pair list

**DeepSeek SKU invariants:**
- Exposes exactly two native DeepSeek model SKUs
- Hosted DeepSeek models are distinct entries under `together` provider

**Price states:**
- Every listed price is finite and > 0
- v2 has no unknown/unverified entries left in the catalog
- Long-context tiers reference a threshold and carry their own prices
- DeepSeek peak prices are exactly double the off-peak base prices

**Recommendation eligibility:**
- Excludes preview and legacy models from candidates
- Includes verified GA models with published prices as candidates
- Keeps every provider/model pair valid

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

**Save → Edit → Refresh priority (regression, Phase 2):**
- A NEWER autosave takes precedence over an older explicit save after refresh
- An OLDER or equal-timestamp autosave does not displace an explicit save
- Refresh after save → edit → refresh (no re-save) resumes the edit
- A failed autosave does not overwrite corrupt stored drafts and is reported as failure
- A successful autosave on a previously corrupt drafts key replaces it and is confirmed by read-back
- saveDrafts without a timestamp still stamps the current time (default argument)

### Drafts Tests (`drafts.test.ts`)

**Generated IDs are real, collision-free v4 UUIDs:**
- uuidv4 output matches the v4 UUID shape
- newLineDraft produces schema-valid UUIDs (not `line-0`)
- generateLineId never collides with a supplied existing set
- addLine after a restore keeps IDs unique across restored + new lines

**Blank vs explicit zero:**
- Blank numeric fields fail validation
- An explicitly entered zero is valid and stays zero
- Out-of-range percentage string still fails on range, not shape

**Reload persistence of a partially-completed form:**
- A partially-filled draft document round-trips through storage
- Drafts persist under the drafts key, not the document key
- An explicit save writes the document key and clears the drafts key
- loadSavedDocument finds a document after an explicit save

**Duplicate-ID protection in the draft document:**
- A draft document with two identical IDs is rejected on load
- draftDocumentSchema validates a normal multi-line document
- draftDocumentSchema rejects duplicate line IDs
- A stored draft without the required autosave timestamp is rejected

**Storage failure must not be confirmed to the user:**
- saveDocument returns false when storage refuses writes
- clearWorkload returns false when storage refuses writes

### Cost Engine Tests (`engine.test.ts`) — 35 hand-calculated tests

**1. Per-million-token conversion**
- gpt-5.2: 1000 req × (1000 in @1.75 + 500 out @14) = $8.75
- Single request of 1M input + 1M output on gpt-5.2 = $15.75

**2. Multiple workloads aggregate**
- Two lines sum their baselines correctly

**3. Quality-based model filtering**
- `frontier_only` chat excludes sub-frontier tiers from candidates
- `cheapest_that_works` chat permits the lightweight tier

**4. Context / output limits**
- A 2M-token input excludes models whose context limit is under it
- Candidates are bounded by published context limits (20M-token input)

**5. Prompt caching (separate hit / write assumptions)**
- No cache: cost at standard rates
- With cache: hit 60% @ read price, cold 40% @ write price
- Caching saves the expected delta vs no-cache
- A model with no published cache price is not cacheable (cost unchanged)

**6. Batch-eligible traffic allocation**
- No batch: all real-time at standard rates
- Batch 50%: rt 50% @std + 50% @published batch rates
- A model with no published batch price gets NO batch discount (standard fallback)

**7. Intelligent routing**
- Route 50% of real-time to cheaper model: stay + route = expected total
- Routing saves the expected delta vs staying on the current model

**8. Peak / off-peak and long-context pricing**
- DeepSeek blends off-peak and peak by documented week-share
- Haiku >100k input bills at the long-context tier
- Haiku ≤100k input bills at the base tier

**9. Unknown prices**
- Returns null when the input price is unknown
- analyzeLine marks an unknown-priced line as unpriced and claims no savings

**10. Already-optimal workloads**
- The cheapest eligible model with no cacheable prefix / batch share has zero savings

**11. Zero usage**
- 0 monthly requests costs $0 at baseline and optimized

**12. Prevention of double-counting**
- The cache discount is never stacked onto the batch cohort
- The repeated-prefix percentage is not treated as the hit rate

**13. Reconciliation of savings contributions**
- Baseline − optimized equals model + cache + batch + residual (residual ≈ 0)
- The Meterline discount is NOT part of the baseline − optimized reconciliation

**14. Deterministic, repeatable results**
- Two runs over the same workload are identical
- Shuffling input lines does not change aggregate totals

**15. Retain no-change when it is cheapest**
- Optimized cost never exceeds the stay baseline
- The stay scenario is always present

**16. Savings-breakdown visualization data**
- Cache and batch contributions are non-negative when a feature is applied

### AI Validation Tests (`validation.test.ts`) — Phase 3B

**Strict Zod validation with provenance tracking:**

**Valid extractions:**
- Accepts valid complete extraction with explicit provenance
- Accepts valid extraction with unknown optional fields (repeatedInputPrefixPct, batchEligiblePct)

**Invalid provider/model rejection:**
- Rejects invented provider (e.g., "invented-provider")
- Rejects invented model for valid provider (e.g., "gpt-invented" under OpenAI)
- Rejects invalid provider/model combination

**Required fields:**
- Rejects missing required numeric fields (monthlyRequests, inputTokensPerRequest, outputTokensPerRequest)
- Rejects missing provider, model, taskType, qualityRequirement

**Numeric validation:**
- Rejects out-of-range numeric values (negative, >100% for percentages)
- Rejects NaN/Infinity values (caught at Zod parse time)
- Rejects non-integer request/token counts

**Provenance tracking:**
- Warns about inferred provenance on critical numeric fields
- Tracks unknown provenance on required fields
- Returns valid incomplete extractions for user review (unknown fields preserved as null)

**Boundaries:**
- Limits workload count to 20
- Rejects invalid taskType
- Rejects invalid qualityRequirement

**Helper functions:**
- `getUnknownFields` returns list of null fields
- `isLineComplete` checks all required fields present
- `aiLineToWorkloadInput` converts with defaults for optional fields (0% for percentages)

### Rate Limiting & Budget Tests (`rate-limit.test.ts`) — Phase 3B

**Atomic rate limiting (IP/global):**
- Checks IP hourly limit atomically (5/hr)
- Rejects when IP hourly limit exceeded
- Rejects when global minute limit exceeded (5/min)
- Rejects when global daily limit exceeded (40/day)
- Rejects invalid IP hash format (must be 16-char hex)
- Fails closed when Supabase returns error

**Budget reservation ($5 daily ceiling):**
- Reserves budget within daily ceiling ($5.00/day)
- Rejects reservation exceeding daily ceiling
- Rejects invalid reservation amounts (≤0, >$0.10, NaN, Infinity)
- Fails closed on Supabase error

**Rate limit status:**
- Returns all status metrics (IP hourly, global minute, global day, budget)
- Throws on missing Supabase configuration

**Storage availability:**
- Returns true when Supabase configured
- Returns false when not configured

## Running Tests

```bash
pnpm test        # Run all tests
pnpm test:watch  # Watch mode
```

## CI Verification

All tests, lint, type-check, and production build pass on every push via `.github/workflows/ci.yml`.


---

## Phase 4D Verification Update (2026-12-19)

Total automated tests: **163 passed across 11 files** (`pnpm test` → 163/163 ✅).

**Production verification results:**

| Check | Result |
| --- | --- |
| Unit Tests | 163/163 passing |
| TypeScript (strict) | ✅ Pass |
| ESLint | ✅ Pass (9 warnings, 0 errors) |
| Next.js Production Build | ✅ Pass |
| Lighthouse (Desktop) | Perf 100 · A11y 93 · BP 100 · SEO 90 |
| Lighthouse (Mobile) | Perf 100 · A11y 93 · BP 100 · SEO 90 |
| Lead Capture + Deduplication | ✅ Verified (API returns 201 + 409 on duplicate) |
| Report Creation + Public Sharing | ✅ Verified (immutable UUID, server-recalculated) |
| Dynamic OG Image | ✅ Verified (1200×630 PNG) |
| Resend Domain (`updates.rupam.dev`) | ⚠️ DNS verified locally (SPF/MX/DKIM on `send.updates.rupam.dev` & `resend._domainkey.updates.rupam.dev`); `EMAIL_FROM=Offset <noreply@updates.rupam.dev>` in `.env.local` (not `onboarding@resend.dev`). API key is send-only (`GET /domains` → HTTP 401 `restricted_api_key`). `.env.local.production` is missing `RESEND_API_KEY` and `EMAIL_FROM` (live Vercel env unverified; CLI unauthenticated). |
| Email Delivery (non-owner) | ⏳ Pending — no authorized non-owner recipient provided in final verification, so live non-owner delivery and inbox receipt were not re-tested. |
| AI Intake (Groq) | ⚠️ Local `.env.local` key responds HTTP 200 on `/openai/v1/models` and `/openai/v1/chat/completions` (`openai/gpt-oss-20b`); key rotation/revocation and Vercel production sync require manual dashboard/CLI access (`console.groq.com` blocked by browser policy; `vercel` CLI unauthenticated). |
| Production HTTP / Public Report Link | ⏳ Pending external check — `meterline-offset.vercel.app` is blocked by sandbox URL policy for automated probes in this environment. |
| Tracked Repo Secret Scan | ✅ Pass — no real `gsk_`, `re_`, or JWT secrets in tracked files or git history (`.env.example` contains placeholder only; `.env*` gitignored). |

**New regression suites (Phase 4A/4B):**
- `src/app/api/routes.regression.test.ts` (13 tests): invalid report UUIDs (400), missing report (404), DB timeout (503) & error (500), invalid lead payloads, duplicate lead (409), concurrent Postgres `23505` (409), independent rate-limit buckets, concurrent rate-limit burst, `callRpc` abort cancellation.
- `src/app/api/phase4b.regression.test.ts` (10 tests): exact CTA threshold boundaries (`49.99`, `50`, `1000`, `1000.01`, `null`, `NaN`), oversized payload rejection (413), invalid spend band/intent (400), full optional-field persistence via `lead_create_v2`, HTML/text email rendering with disclaimers, Resend `provider_accepted` + `Idempotency-Key`, quota exhaustion (`quota_exceeded`), Resend rejection & timeout, concurrent duplicate email suppression (`[201, 409]`, 1 provider call), and public report privacy.

### December 20 — simulated validation follow-up

In the isolated validation clone: 168/168 tests across 11 files pass, typecheck passes and ESLint has zero errors (nine pre-existing warnings). Five additions cover canonical display aliases; independent complete-row retention with wrong-provider/invented-ID rejection; all seven independently calculated sample baseline costs; below-minimum Gemini implicit cache; and qualifying Gemini implicit cache cost. The deployed pre-fix intake failure and outstanding verification boundary are documented in `AI_CUSTOMER_VALIDATION.md`.

### December 21 — tracked-suite reconciliation

Those five regression tests were merged into `main` at commit `d67e776` (fix: validate simulated intake findings and clarify cache assumptions), so the **tracked** suite in this repository now totals **168 tests across 11 files** — no longer "in the isolated clone" only. `pnpm test` re-run 2026-12-21: 168/168 passing (360 ms), `pnpm typecheck` pass, `pnpm lint` 0 errors / 9 pre-existing warnings, `pnpm build` pass. The "163" figures in this file's Phase 4D table (line 267) and `docs/EVIDENCE.md` are the Dec 19 snapshot and remain valid as of that date; the running total is 168.
