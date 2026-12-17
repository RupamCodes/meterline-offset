# Build Log

## Day 1 — 2026-12-17

Hours worked: _[pending — enter actual hours]_

Shipped today:
- Next.js App Router project foundation: TypeScript, Tailwind CSS, Zod, Vitest, pnpm, strict tsconfig, CI workflow
- Domain layer (React-free): versioned model pricing catalog, strongly typed workload schema, versioned localStorage persistence
- Manual workload editor (`/workload`) with add/edit/remove lines, live validation, provider/model selection, reload persistence
- Landing page with original visual system and verified catalog table
- Initial automated test suite (schema, catalog integrity, persistence)

Learned:
- Versioned, self-describing storage envelopes (app id + storage version) make corrupt or stale saved state rejectable instead of guessable

Stuck on:
- None

Tomorrow:
- Independent technical review of Phase 1, followed by the Phase 1B corrective pass (defects logged below)

---

## Day 1 (Phase 1B corrective pass) — 2026-12-17

Hours worked: _[pending — enter actual hours]_

Shipped today:
- **Workload ID fix:** replaced the temporary `line-0` counter IDs with SSR-safe v4 UUIDs (`src/domain/workload/ids.ts`). `workloadLineSchema` requires `z.string().uuid()`, so the editor's generated IDs now actually satisfy the schema; `generateLineId` re-rolls until the ID is absent from the current set, so restoring saved lines and then adding new lines cannot collide. Regression tests generate real drafts and assert 2,000 unique IDs.
- **Save handler:** removed the duplicate manual numeric conversion and the unsafe `as WorkloadLine[]` assertion. The save path now coerces drafts through the canonical Zod schema (`coerceDraftsToLines`) — one conversion — so blank input fails validation while an explicitly entered `0` stays valid.
- **Reliable reload persistence:** split storage into two versioned keys — in-progress drafts and explicitly-saved documents. Partially completed forms now persist and resume; hydration is gated behind a flag so stored state is never overwritten by the initial blank draft.
- **Storage exceptions:** save/clear now return success booleans; the UI shows a confirmation only when storage accepted the write and surfaces an error notice when it refused (quota / disabled storage).
- **Regression tests:** added `drafts.test.ts` covering valid submission, blank numeric input, explicit zero, duplicate IDs, reload persistence of partial drafts, adding lines after restoration, and storage-failure reporting.
- **Browser verification:** desktop + mobile interaction pass (fill, add line, save, refresh, edit, remove, add, clear, corrupted-storage recovery) with screenshots.
- **Documentation corrections:** removed the misleading "SSRF-safe" claim, qualified the "verified" catalog claims (1 entry has unpublished pricing), corrected the file count (all 13 mandatory Markdown files exist), and marked full pricing/tier research as Phase 2.

Learned:
- An ID shape mismatch between the generator (`line-0`) and the schema (`uuid`) is a real defect even when no test catches it: the persisted document would have failed `workloadLineSchema` on load.

Stuck on:
- None

Tomorrow:
- Your review of this corrective pass; then Phase 2 (cost engine) if approved

---

## Defect log (Phase 1B)

| # | Defect | Resolution |
| --- | --- | --- |
| 1 | Editor generated `line-0` IDs while `workloadLineSchema` requires UUIDs | SSR-safe `uuidv4()` in `src/domain/workload/ids.ts`; `generateLineId(existing)` guarantees no collision against restored + added lines |
| 2 | Save handler ran a second, manual numeric conversion and cast `as WorkloadLine[]` | Single canonical coercion via `coerceDraftsToLines`; blank fields fail, entered `0` passes |
| 3 | Drafts were not reliably persisted across reloads; hydration could clobber stored state | Two versioned keys (drafts / document); hydration gated behind `hydrated` flag so initial draft never overwrites stored data |
| 4 | Save/clear confirmed success even when localStorage threw | All storage operations now report success; UI confirms only on success and shows an error notice on refusal |
| 5 | Tests used hand-built UUID fixtures only | New `drafts.test.ts` exercises actually generated drafts, blank/zero inputs, duplicate IDs, reload persistence, add-after-restore, storage failure |
| 6 | No real browser interaction evidence | Desktop + mobile interaction test with screenshots (see `TESTS.md`) |
| 7 | BUILD_LOG.md did not use the exact assignment format | Reformatted to `Day N — date / Hours / Shipped / Learned / Stuck / Tomorrow`; hours left for you to fill |
| 8 | Docs claimed "SSRF-safe", "fully verified catalog", and an incorrect file count | All three corrected; catalog claim now distinguishes 25 verified entries from 1 entry with unpublished pricing; all 13 mandatory files confirmed present |
