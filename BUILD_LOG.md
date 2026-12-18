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

## Day 2 — 2026-12-18

Hours worked: _[in progress — to be recorded at end of session]_

Shipped today:
- Phase 2 in progress: preflight corrections, pricing catalog re-verification, cost engine, results experience (details recorded on completion)

Learned:
- _[to be recorded]_

Stuck on:
- _[to be recorded]_

Tomorrow:
- _[to be recorded]_
