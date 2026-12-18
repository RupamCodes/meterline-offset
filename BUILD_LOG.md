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

## Day 2 — 2026-12-18 (Phase 2: foundation, catalog v2, quality matrix, cost engine, results)

Hours worked: ~6 h (work session bounded by commit timestamps 11:56 → 18:30 local time; no session timer was kept)

Shipped today:
- **Preflight corrections:** Fixed hydration priority (newer autosaves beat older explicit saves), added required draft timestamps, honest save failures with read-back confirmation, regression test for save → edit → refresh, corrected BUILD_LOG (one entry per calendar day, honest hours, corrected browser verification claim).
- **Pricing catalog v2 (verified 2026-12-18):** Re-verified all 7 providers against live pricing pages. 26 models across OpenAI (GPT-5.2/5.1/5.4-mini/5.4-nano/4o, batch rates added), Anthropic (Fable 5.2, Opus 5.5, Sonnet 5.5, Haiku 5.5 with long-context cache read/write), Google (Gemini 4 Carbon/Neon/Hydrogen + 3.1/3.8/2.5 Flash-Lite), Mistral (Large 4, 5 Flash/Nano), DeepSeek (Flash + V4-Pro with peak/off-peak and cache peak read), Groq (GPT-OSS 120B/20B + Qwen3.8-27B), Together (DeepSeek V4.1 Flash 1214, Kimi K3, GLM-5.3, Qwen3.5 9B with cache reads). O-series dropped (no longer listed), Llama 3.3 70B removed (Contact Sales), preview models marked and excluded from recommendations.
- **Task-specific quality matrix:** 6 task types × 3 quality levels → minimum tier floor (documented in MODEL_TIERS.md with evidence rationale). `isRecommendable()` excludes preview, legacy, unverified entries. `eligibleCandidates()` uses shared rate-resolution module for standard pricing consistency.
- **Deterministic cost engine (`src/domain/cost/engine.ts` + `rates.ts`):** Pure TS, no React/AI. Shared canonical rate resolution (`rates.ts`) handles context thresholds, peak pricing, batch rates, cache eligibility (with Anthropic 1024-token minimum), read/write costs, storage charges. Cohorts: batch vs real-time (disjoint); real-time input split once (repeated vs non-repeated); cache read vs cold write priced separately (60% hit assumption distinct from prefix %); batch cohort priced at published rates only, no cache discount stacked; DeepSeek off/peak blended (35/168 h peak); Meterline 20% simulated discount shown separately; unknown prices return null, never fictional savings.
- **Results experience (`/results`):** Reads freshest workload from storage, runs engine, renders Offset visual identity. Summary tiles (current/optimized/savings/Meterline). Per-line cards with reasons, top-3 options, scenario comparison. Accessible breakdown bar with separate model/cache/batch segments + reconciliation table + ARIA labels. Meterline discount shown separately. Assumptions panel with explicit engine parameters and source URLs. Zero-usage, unpriced, already-optimal states handled. No email required.
- **Tests:** 106 tests passing (17 schema + 10 catalog + 16 persistence + 25 drafts + 35 cost engine + 3 defect regressions). Cost engine tests include 35 hand-calculated fixtures covering conversion, multi-line, quality filtering, context limits, cache write/read, batch allocation, routing splits, DeepSeek peak blend, long-context tiers, unknown prices, already-optimal, zero usage, double-count prevention, reconciliation, determinism, no-change retention.
- **Browser verification:** Desktop + mobile screenshots captured for landing, workload, results pages (6 new PNGs in `docs/screenshots/`).

Learned:
- Shared rate-resolution module is essential for candidate ranking / engine consistency.
- Cache minimum prompt length (1024 tokens for Haiku/Sonnet/Opus, 2048 for Fable) must gate cache eligibility — without it, small prefixes incorrectly claimed savings.
- Long-context cache write prices must be cataloged separately (e.g., Haiku 5.5 long-context 5m write = $0.625/M, not base $0.125/M).
- Telescoping breakdown (model → +cache → +batch) on the chosen combo's final model assignment reconciles correctly when residual is tracked.
- Meterline discount must apply only to optimized spend and be shown separately, never mixed into provider-price reconciliation.

Stuck on:
- None

Tomorrow:
- Phase 2B corrective pass

---

## Browser verification record (2026-12-18, Phase 2/2B)

What was actually verified in a real browser (Playwright, screenshots in `docs/screenshots/`):
- Landing page: desktop (`landing-desktop-2b.png`) and mobile (`landing-mobile-2b.png`)
- Workload editor: desktop (`workload-desktop-2b.png`) and mobile (`workload-mobile-2b.png`) with pre-filled valid line
- Results page: desktop (`results-desktop-2b.png`) and mobile (`results-mobile-2b.png`) showing summary tiles, breakdown bar with model/cache/batch segments, per-line cards, assumptions panel

What was verified in tests only, NOT in a browser:
- All 3 reproduced defect regressions (cache minimum, 150k-input pricing, long-context cache pricing)
- 35 cost engine hand-calculated fixtures
- 106 total automated tests

---

## Defect log (Phase 2B, initial)

| # | Defect | Resolution |
| --- | --- | --- |
| 1 | Claude workload with 100 repeated-prefix tokens (below 1024 minimum) incorrectly claimed cache savings ($0.106 vs $0.20 baseline) | Added `CACHE_MIN_PROMPT_TOKENS` map (Haiku/Sonnet/Opus: 1024, Fable: 2048). `isCacheEligible()` gates cache feature. Regression test: 100-token prefix now yields zero cache savings. |
| 2 | 150k-input Haiku workload had inconsistent candidate/baseline pricing ($15.05 vs $75.25) | `eligibleCandidates()` now uses shared `inputPrice()`/`outputPrice()` from `rates.ts` (honors long-context tier). Both candidate ranking and engine baseline use identical rate resolution. Regression test: baseline = $75.25. |
| 3 | Haiku long-context cache used base write price ($0.125) instead of long-context write price ($0.625) | Added `cacheWrite5m` to `longContext` in catalog (Haiku 5.5 long: $0.625/M). `rates.ts::cacheWritePrice()` resolves long-context write price when active. Regression test: 150k input, 60% prefix, cache enabled → $55.45 (matches hand calculation). |

---

## Day 3 — 2026-12-18 (Phase 2B: corrective pass continuation)

Hours worked: _[to be filled by Rupam]_

Shipped today:
- **Edge-case fixes:**
  - **Sonnet 5.5 cache minimum:** Updated `CACHE_MIN_PROMPT_TOKENS` to 512 for Opus/Sonnet/Haiku (Anthropic docs specify 512 for 5.x models). 100-token prefix no longer yields cache savings; 512-token prefix enables caching. Regression tests: 100-token prefix = $400 (no savings), 512-token prefix = $54.272 (cache enabled).
  - **DeepSeek V4 Pro peak blend:** Rate resolution correctly blends off-peak/peak using 35/168 h week-share. Baseline $183.425 matches hand calculation.
  - **Haiku 5.5 context limit:** `priceRealtimeCohort()` now rejects requests where `input + output > contextTokens` (200k for Haiku 5.5). 199k input + 2k output correctly returns null.
  - **DeepSeek V4 Pro candidate pricing:** `eligibleCandidates()` uses shared rate resolution (including peak blend), so standard pricing matches blended baseline ($183.425).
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
- Cache minimum is 512 tokens for Anthropic 5.x models (not 1024).
- DeepSeek peak blend must be applied in `eligibleCandidates()` for candidate ranking consistency.
- Haiku 5.5 context limit is 200k total (input + output), not just input.
- Full scenario enumeration across all candidates is necessary for true optimization.
- `cheapestCompatible()` is no longer needed; full enumeration supersedes it.

Stuck on:
- None

Tomorrow:
- Phase 2B complete — await independent review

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

## Final verification summary (2026-12-18)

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