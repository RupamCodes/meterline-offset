# Final Submission Checklist — Credex Round 1

> **Updated:** 2026-12-20 (Phase 6 audit) · **Do not submit until all 🔴 items are resolved.**

## Repository & Deployment Deliverables

- [x] **Public GitHub repo URL:** `https://github.com/RupamCodes/meterline-offset`
- [ ] **Latest commits pushed & GitHub Actions green:** Remote `origin/main` is at `c86d07e`; local commits `5995957`, `6521138`, and Phase 6 docs commit await push from an authenticated terminal (`osxkeychain` blocked in sandbox; `gh` CLI unauthenticated).
- [ ] **Live deployed URL reachability:** `https://meterline-offset.vercel.app` *(blocked by sandbox URL policy during Phase 6; requires manual browser/curl verification)*
- [x] **`.github/workflows/ci.yml`:** Runs `pnpm lint`, `pnpm typecheck`, `pnpm test` on every push to `main` (Node 22, pnpm 12.26.0)
- [x] **Zero hardcoded secrets in tracked files or git history** (`.env.example` contains placeholder `re_your_resend_api_key` only; `.env*` gitignored)
- [x] **Quality gates green locally (2026-12-20):** `pnpm test` (163/163 across 11 files in 382ms), `pnpm typecheck` (pass), `pnpm lint` (0 errors, 9 pre-existing warnings) — `pnpm build` reached Turbopack compilation cleanly but could not fetch Google Fonts (`Fraunces`, `Geist Mono`, `Inter`) due to sandbox network policy.

## Required Root Markdown Files

| File | Requirement | Status |
| --- | --- | --- |
| `README.md` | 2–3 sentences, 3+ screenshots, demo link, quick start/deploy/env, **5 Decisions**, live URL | ✅ Ready *(all relative links/screenshots verified; demo video URL pending recording)* |
| `ARCHITECTURE.md` | Mermaid/ASCII diagram, data flow, stack justification, cost/latency bounds, 10k reports/day plan | ✅ Ready (1,557 words) |
| `BUILD_LOG.md` | 6 dated daily entries (`## Day N — YYYY-MM-DD`, Hours/Shipped/Learned/Stuck/Tomorrow) | 🔴 **4 of 6 days logged** (Dec 17–20; Days 5–6 not yet reached) |
| `RETRO.md` | All 5 questions, **150–400 words each** | ✅ Ready (196 / 169 / 173 / 174 / 161 words — all in range) |
| `TESTS.md` | Every automated test, coverage, run command (min 8: ≥5 cost engine, ≥2 LLM validation) | ✅ Ready (163 tests across 11 files) |
| `PRICING_SOURCES.md` | Every price with official URL & date checked | ✅ Ready (1,382 words, verified 2026-12-18) |
| `MODEL_TIERS.md` | Quality tiers per task type, sources, judgment note | ✅ Ready *(cross-checked against catalog v2.0.0 & `TASK_TIER_MATRIX` on 2026-12-20; verified provider & benchmark URLs added; GPT-OSS 20B, Gemini 4 Neon/Hydrogen, summarisation, and agentic contradictions fixed; benchmark definitions separated from engineering judgment)* |
| `PROMPTS.md` | Full LLM prompts, schema, rationale, what didn't work | ✅ Ready (400 words; AI assistance history disclosed) |
| `GTM.md` | **300–700 words** — ICP, trigger, channels, 100 users/$0, Meterline-only channel, Week-1 metrics | ✅ Ready (492 words) |
| `UNIT_ECONOMICS.md` | **300–700 words** — LTV, CAC/channel, funnel rates, $1M ARR in 18 mo, explicit math | ✅ Ready (577 words) |
| `CUSTOMER_CONVERSATIONS.md` | **3 real conversations**, 150–300 words each, 3+ verbatim quotes | 🔴 **0 of 3 completed** (honest disclosure + template ready; never fabricate!) |
| `LANDING_COPY.md` | Hero ≤10 words, subhead ≤25 words, CTA, mocked social proof, 5 FAQs | ✅ Ready (Hero: 7 words, Subhead: 23 words — labels corrected Dec 20) |
| `METRICS.md` | **200–500 words** — North Star + why, 3 inputs, instrumentation, pivot numbers | ✅ Ready (411 words) |

## Honest Limitations & Action Items Before Submitting (Deadline: Dec 21, 2026 · 11:59 PM IST)

1. **🔴 Push Latest Commits & Verify CI:** From your normal macOS terminal (with keychain/GitHub auth), run `git push origin main` and confirm green GitHub Actions checks on the latest commit.
2. **🔴 Real Customer Interviews (0/3):** Conduct 3 real 10–15 minute conversations with developers, founders, or engineering leads who pay for LLM APIs, and fill `CUSTOMER_CONVERSATIONS.md` with verbatim quotes (150–300 words each). Per the Credex PDF, invented interviews cause automatic rejection.
3. **🔴 Git History Days (4/5 minimum) & Build Log Days (4/6):** Commits span **Dec 17, Dec 18, Dec 19, and Dec 20** (4 distinct calendar days once pushed). Make genuine commits and add a real Day 5 `BUILD_LOG.md` entry on **Dec 21** (before 11:59 PM IST deadline) to reach 5 distinct days. **Note:** December 22 is **after** the December 21 deadline — **do not** fabricate a sixth development day.
4. **🔴 Demo Video:** Record the 2–3 minute walkthrough using [`docs/DEMO_VIDEO_SCRIPT.md`](DEMO_VIDEO_SCRIPT.md), upload to Loom/Unlisted YouTube, and add the URL to `README.md` and the Google Form.
5. **🔴 Groq Key Rotation & Revocation:** Rotate the exposed Groq API key in the Groq Console, update `.env.local` and **Vercel → Production Environment Variables**, redeploy, and revoke the old key.
6. **🔴 Vercel Production Email Env & Non-Owner Inbox Test:** Confirm `RESEND_API_KEY`, `EMAIL_FROM=Offset <noreply@updates.rupam.dev>`, and `APP_URL=https://meterline-offset.vercel.app` are set in **Vercel → Production** (absent in `.env.local.production`), send one test email to an authorized non-owner inbox, verify receipt, and click the `/report/[id]` link.
7. **⚠️ Live Deployed Verification:** Verify all flows on `https://meterline-offset.vercel.app` in a real browser and re-run Lighthouse mobile (Perf ≥85, A11y ≥90, BP ≥90) before submitting the Google Form.
