# Demo Video Script & Recording Workflow

> **Target duration:** 2 minutes 15 seconds – 2 minutes 45 seconds  
> **Resolution:** 1920×1080 (16:9), crisp system audio, browser zoom 100%, incognito window (clean `localStorage`, no browser extensions)

## Pre-Recording Checklist

- [ ] Confirm `https://meterline-offset.vercel.app` loads cleanly in a fresh browser tab.
- [ ] Confirm Groq key rotation and Vercel Production env vars (`GROQ_API_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`, `APP_URL`) are complete if showing live AI intake and email delivery.
- [ ] Keep **zero** `.env` files, API dashboards, or credential strings visible on screen.
- [ ] Prepare one crisp plain-English prompt to paste:
  > *"We run a customer support bot on GPT-4o handling 40,000 chats a month with roughly 2,000 input tokens (60% repeated system prompt) and 500 output tokens, plus a nightly job that classifies 200,000 support tickets using 400 input and 40 output tokens that can wait up to 24 hours."*

## Shot-by-Shot Script

### 0:00 – 0:20 · Hook & Problem (`/`)
- **On screen:** Landing page at desktop width. Slowly scroll to show hero headline (*"Find the waste in your LLM bill."*) and catalog strip.
- **Narration:** *"Teams launch on a single frontier LLM, forget to revisit pricing, and overpay every month. I built Offset by Meterline — a free, no-signup LLM cost optimizer. Meterline is fictional for the Credex assessment, so any 20% committed-capacity discount is clearly labeled hypothetical."*

### 0:20 – 0:55 · Plain-English AI Intake & Provenance (`/workload`)
- **On screen:** Click **Analyze my workload**. Paste the support-bot + nightly-tagging description into the AI intake box and run extraction. Point cursor over the `explicit` (teal), `inferred` (amber), and `unknown` badges.
- **Narration:** *"The hardest part of cost calculators is estimating tokens, so plain-English intake is the one place I use an LLM — Groq's `gpt-oss-20b` with strict Zod validation. Every field gets a provenance badge so you see what was explicit versus inferred before any math runs. If the AI times out or fails, it falls back cleanly to the manual editor."*

### 0:55 – 1:35 · Deterministic Results & Breakdown (`/results`)
- **On screen:** Click through to results. Show summary tiles (current spend, optimized spend, annual savings), the breakdown bar separating model swap / caching / batching, one per-line card with top-3 model options, and the separate hypothetical Meterline 20% note.
- **Narration:** *"From here on, zero AI touches the numbers. A deterministic TypeScript engine enumerates valid model-swap, routing, caching, and batch combinations without double-counting — for example, never stacking cache discounts on batch traffic. All prices trace to official provider pages in `PRICING_SOURCES.md`."*

### 1:35 – 2:10 · Shareable Public Report & Privacy (`/report/[id]`)
- **On screen:** Click **Create shareable link**, copy the URL, and open the generated `/report/[id]` in a new tab. Mention the dynamic `1200×630` Open Graph preview and show that no email, company, or raw prompt appears on the public page.
- **Narration:** *"No email is required to get or share results. Creating a link saves a server-recalculated snapshot under an unguessable UUID, stripping all PII, and generates a dynamic Open Graph preview showing the savings figure. Optional contact capture stays private behind Supabase RLS and triggers Resend transactional email when configured."*

### 2:10 – 2:35 · Engineering Rigor & Close (GitHub / Docs)
- **On screen:** Briefly show the GitHub repo root (`PRICING_SOURCES.md`, `MODEL_TIERS.md`, `TESTS.md`) and green CI badge / test count (163 passing tests).
- **Narration:** *"Under the hood: 163 automated unit and regression tests, strict TypeScript, atomic Postgres rate limiting with a $5/day spend cap, and green CI. Thanks for watching!"*

## Recording & Upload Workflow (macOS)

1. Press `Cmd + Shift + 5` → **Record Selected Portion** (or open OBS Studio at 1080p 30fps).
2. Capture the browser window cleanly with mic narration.
3. Trim any leading/trailing pause in QuickTime Player (`Cmd + T`) and export as `MP4`.
4. Upload to **Loom** or **YouTube (Unlisted)** and confirm the link opens in an incognito window.
5. Paste the live video URL into `README.md` (replacing `_Pending recording..._`) and into the Credex Google Form.
