# Customer Conversations — Offset by Meterline

> **Phase 1 Status: Not applicable.** No customer data collection in Phase 1.

## Research Notes (Pre-Project)

These notes capture typical conversation patterns with LLM operators:

### Pain Point: "How much am I spending?"

> "We see the bills coming in but we can't tell which feature is driving $5K/month vs $50/month."

**Response:** Offset breaks down by workload line, shows per-line pricing.

### Pain Point: "Where can we save?"

> "We have GPT-4o calls that could probably be Haiku."

**Response:** Cost engine will compare current spend vs "cheapest valid" model for each line.

### Pain Point: "Cache helps, but how much?"

> "Our prompts are 80% the same each time. Why aren't we seeing more caching savings?"

**Response:** Model the repeatedInputPrefixPct, show potential savings from cache-enabled pricing tiers.

### Pain Point: "Batch would work if we could queue"

> "Some requests can wait an hour, but we can't be bothered to build a queue."

**Response:** Calculate batch discount eligibility, surface potential savings.

### Pain Point: "Don't tell me what to do—just tell me what it costs"

> "I want to know my cost before I decide."

**Response:** Offset presents verifiable data; the user makes decisions.

## Sample Script (Phase 3)

```
Hi [Name],

I saw you signed up for Offset. Would you be open to a 5-minute chat about your current LLM spend?

I'd like to understand:
1. How many providers do you use?
2. Roughly how many requests/month?
3. Any cost surprises recently?

No pressure—I'll just record what you say and build a cost model for you.
```