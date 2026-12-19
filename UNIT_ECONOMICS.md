# Unit Economics — Offset by Meterline

> **Disclosure:** Meterline is a fictional company created for the Credex Round 1 assessment. All contract sizes, margins, and conversion rates below are explicit modeling assumptions — not audited historical figures.

## Customer Lifetime Value (LTV)

Meterline sells committed-use LLM API capacity at a 20% discount off published list price plus a routing gateway.

- **Target customer baseline spend:** $12,000/mo list price ($144,000/yr) — representative of a Series A–B SaaS team that passes the `>$1,000/mo` savings threshold in Offset.
- **Meterline revenue (after 20% customer discount):** $9,600/mo ($115,200/yr).
- **Assumed gross margin on committed capacity + routing:** 18% (blended spread from bulk provider commitments, multi-tenant cache reuse, and gateway routing fees minus infra/payment costs).
- **Gross profit per customer:** $9,600 × 0.18 = **$1,728/mo ($20,736/yr)**.
- **Assumed average retention:** 18 months (5.5% monthly churn, reflecting API switching friction once integrated behind a gateway).
- **Estimated LTV:** $1,728 × 18 = **$31,104 gross profit per converted customer**.

## Customer Acquisition Cost (CAC) by Channel

Assuming founder time is valued at $100/hr and Offset's hosting/AI infra stays near free tier (~$30/mo amortized for Supabase, Vercel, Resend, and Groq intake capped at $5/day):

| Channel | Monthly Effort / Cost | Est. Qualified Customers / Mo | Blended CAC |
| --- | --- | --- | --- |
| Organic X / teardown posts | 12 hrs ($1,200) | 1.0 | ~$1,200 |
| `Show HN` / community launches | 8 hrs ($800) | 1.0 | ~$800 |
| Direct founder outreach | 15 hrs ($1,500) | 1.5 | ~$1,000 |
| Shareable `/report/[id]` viral loop | $30 infra + 2 hrs ($200) | 0.5 | ~$460 |
| **Blended average** | **$3,730 / mo** | **4.0 customers / mo** | **~$933** |

At **$31,104 LTV** vs. **~$933 blended CAC**, theoretical LTV:CAC is **~33:1** with a **<1 month gross-profit payback** ($1,728/mo margin exceeds $933 CAC). Even under a conservative enterprise sales motion with $4,500 fully loaded CAC (adding sales engineering and security review), LTV:CAC remains **~6.9:1** with a ~2.6-month payback.

## Required Conversion Funnel

Working backward from **100 completed Offset analyses** (assuming 35% hit the `>$1,000/mo` savings tier = 35 qualified reports):

- **Report → lead email submitted:** 20% → **7 qualified leads**
- **Qualified lead → discovery call booked:** 35% → **2.45 calls**
- **Discovery call → paying customer:** 25% → **~0.61 customers per 100 reports** (~1 customer per 163 completed analyses)

To break even on **$3,730/mo** of founder-time GTM cost at $20,736 annual gross profit per customer, Meterline needs only **0.18 new customers/month** (roughly **30 completed analyses/month**), or **~2.2 new customers/month** to break even within the same month on first-month gross profit alone.

## Path to $1M ARR in 18 Months

Notice the key distinction between **gross billings** and **net revenue (gross profit)**:

- At **$115,200/yr contracted ARR per customer** (top-line revenue): **$1M ARR requires ~9 paying customers** (~0.5 new customers/month, ignoring churn).
- Accounting for 5.5% monthly churn (~18-month lifetime), hitting **9 active customers at Month 18** requires acquiring roughly **14–15 total customers over 18 months** (~0.8/month), or **~2,400 total completed Offset analyses** (~135/month).
- **What must be true:** (1) Average converted accounts actually spend ~$10k–$15k/mo on LLM APIs, (2) Offset sustains 135+ qualified monthly analyses via shareable reports and content, (3) Meterline secures genuine bulk-provider wholesale discounts to hold ≥15–18% gross margin, and (4) reliability and latency parity convince engineering leads to route production traffic through the gateway.
