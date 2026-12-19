# Metrics — Offset by Meterline

Because Offset is a **lead-generation and diagnostic tool** that most engineering teams use a few times per year (after an invoice spike or during quarterly planning), Daily Active Users (DAU) is the wrong metric. A visitor who saves $3,000/month and never comes back until next quarter is a success, not churn.

## North Star Metric

**Qualified Shareable Reports Created per Month** — defined as completed workload analyses that produce **≥$1,000/month in verified estimated savings** and generate a persisted `/report/[id]` URL (or lead submission).

Why this metric: it captures both sides of Offset's purpose in one number. A visitor only shares or saves a report when they trust the deterministic math enough to show a co-founder or CFO, and the `$1,000/mo` threshold filters directly for teams large enough to convert into Meterline committed-capacity customers.

## Three Input Metrics

1. **Analysis Completion Rate** (`results_viewed / workload_started`) — measures whether plain-English AI intake and the manual editor successfully remove friction from estimating token counts and volumes.
2. **Share Rate** (`report_created / results_viewed`) — measures output credibility and whether the public report format is screenshot- and link-preview-worthy.
3. **High-Savings Lead Capture Rate** (`qualified_leads / qualified_reports_viewed`) — measures how effectively the `>$1,000/mo` committed-capacity CTA converts high-value visitors without gating the core tool behind an email wall.

## What to Instrument First

Instrument only privacy-respecting server-side and minimal client funnel events (no raw prompt text, no email addresses in analytics):

- `intake_used` (outcome: `success` / `validation_error` / `timeout_fallback`)
- `results_viewed` (bucketed savings tier: `under_50` / `50_to_1k` / `over_1k`)
- `report_created` (no PII; linked only by anonymized report UUID)
- `lead_submitted` (bucketed `conversion_intent` + `email_status`: `provider_accepted` / `failed` / `skipped_unconfigured`)
- `cta_clicked` (`committed_capacity` / `price_alerts` / `copy_link`)

All lead and report counts can already be queried directly from Supabase (`leads` and `reports` tables) without adding a third-party tracker.

## What Number Would Make Us Change Direction

- **Analysis Completion Rate < 35%** after 100+ starts → the input form or AI intake is still too hard; simplify to a 2-question estimator or CSV upload before promoting further.
- **High-Savings Lead Capture Rate < 5%** across 100+ `>$1,000/mo` reports → users either distrust the savings estimates or see no reason to share an email for a hypothetical discount; prioritize live spot-check verification and real benchmark proof.
- **Share Rate < 10%** → the public report loop is not strong enough to drive organic acquisition; rethink the report format before spending time on distribution.
