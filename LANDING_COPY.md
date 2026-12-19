# Landing Copy — Offset by Meterline

## Hero Headline (6 words)

Find the waste in your LLM bill.

## Subheadline (22 words)

Describe your LLM workloads in plain English or manually, price them against verified catalogs, and uncover real savings without guessing or signing up.

## Primary CTA

**Analyze my workload** → `/workload`

Opens the workload editor directly. Viewing results and creating a shareable public report require no signup or email.

## Secondary CTA (High-Savings Tier)

**Talk to Meterline about committed capacity** *(shown only when estimated savings exceed $1,000/month; hypothetical 20% discount clearly labeled).*

## Social Proof Block *(Mocked — placeholder copy for assessment demo)*

> **Note:** The testimonials below are **mocked** placeholders illustrating intended Product Hunt launch layout, not real customer quotes.

- *"Mocked quote — 'Seeing caching and routing separated from model downgrades let us cut our support-bot spend in one sprint.'"* — Engineering Lead, Series A SaaS *(mocked)*
- *"Mocked quote — 'Finally a cost calculator that links every price to the official docs instead of making numbers up.'"* — Technical Co-Founder, DevTools startup *(mocked)*
- *"Mocked quote — 'Shared the public report link straight into our budget Slack thread with zero signup friction.'"* — VP Engineering, B2B AI platform *(mocked)*

## FAQ (5 Questions)

**1. Is my data stored?**  
In-progress drafts stay in your browser's `localStorage`. When you explicitly use plain-English extraction, only your submitted workload description is sent to the server (`POST /api/intake` via Groq) and is not persisted. Public shareable reports (`POST /api/reports`) store only the validated, server-recalculated workload snapshot under an unguessable UUID — never your email, company name, or raw intake text. Contact emails entered on the optional lead form are stored privately behind Supabase Row Level Security (`service_role` only).

**2. How accurate is this?**  
Every model price in Offset traces to an official provider pricing page verified on **2026-12-18** (see `PRICING_SOURCES.md`). Cost calculations and lever interactions (model swap, routing, prompt caching, batching) are strictly deterministic code — no LLM ever does the math. Actual invoices can still vary depending on real prompt-prefix hit rates, tokenizers, peak/off-peak traffic mix, and provider pricing updates after that verification date.

**3. Do I need to create an account or enter my email?**  
No. You can model workloads, inspect recommendations, compare top model options, and create a shareable public `/report/[id]` link without signing up or giving an email address.

**4. Is Meterline a real company?**  
No. Meterline is a fictional product created for the Credex Round 1 internship assessment. Any 20% committed-capacity discount shown in the app is strictly hypothetical and labeled separately from published-price optimizations.

**5. What happens if the AI intake fails or gets a number wrong?**  
Extracted fields are validated against a strict Zod schema and shown with provenance labels (`explicit`, `inferred`, or `unknown`) for your manual review before any cost is calculated. If the AI request fails, times out, or hits the rate/spend limit, Offset falls back cleanly to the manual workload editor.
