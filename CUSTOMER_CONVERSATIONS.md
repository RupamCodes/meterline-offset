# Customer Conversations — Offset by Meterline

> **Disclosure:** No live customer interviews were conducted for this assessment build. The statements below are **illustrative problem hypotheses** used to guide product design — not verified quotes from real customers or interviewees.

## Illustrative Problem Hypotheses

### Hypothesis: Cost attribution ("How much am I spending?")

*Illustrative pattern:* Teams often see an aggregate provider bill without knowing which specific feature or workload drives the bulk of monthly spend.

**Product response:** Offset models spend per workload line with transparent token and request breakdowns.

### Hypothesis: Model right-sizing ("Where can we save?")

*Illustrative pattern:* Engineering teams sometimes default to frontier models for tasks that cheaper tiers handle adequately.

**Product response:** Offset compares each workload line against compatible models that satisfy the chosen task and quality floor.

### Hypothesis: Prompt caching & batching

*Illustrative pattern:* Teams with repeated system prompts or deferrable background jobs may not know how much published caching or batch pricing could reduce spend.

**Product response:** Offset separates model-swap, routing, caching, and batching contributions without double-counting discounts.

## Outreach Script (Future Use)

```
Hi [Name],

I built Offset by Meterline as an LLM cost-modeling tool. Would you be open to a 5-minute chat about your current LLM spend?

1. How many providers do you use?
2. Roughly how many requests/month?
3. Any cost surprises recently?

No pressure — I'm just gathering real feedback to validate the model.
```
