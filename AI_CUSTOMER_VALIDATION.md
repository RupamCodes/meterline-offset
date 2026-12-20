# AI-assisted customer simulations — technical validation

**Date:** 2026-12-20 (IST)
**Reviewed baseline:** `6134937`
**Live application inspected:** https://meterline-offset.vercel.app/

## Disclosure

The supplied three personas (independent developer R.K., hypothetical seed-stage founder M.T., hypothetical production engineering lead D.S.) are AI-generated simulations. Their identities, company stages, spending patterns and quotations are synthetic. They are **not customer conversations, interview evidence or real customer testimonials**. The original simulated quotations are not presented as human observations here. `CUSTOMER_CONVERSATIONS.md` is unchanged; this evaluation does not satisfy the three-interview requirement.

## Independently confirmed observations

| Submitted finding | Independent verification | Resulting change |
| --- | --- | --- |
| Landing page says AI intake/report creation are not shipped | Live homepage displayed “Next up” and said plain-English intake was not available. Live /workload contained the intake form. Source: src/app/page.tsx. | Replaced the stale card with accurate optional AI intake and report-sharing copy. |
| Model aliases and invalid identifiers cause whole-response loss | One real browser extraction using two fully specified workloads (OpenAI GPT-4o RAG Q&A and Anthropic Claude Sonnet 5.5 code generation) displayed the error `workloads.0.model: "GPT-4o RAG Q&A" is not a model billed by openai`; no extracted rows were shown. This is a different invalid identifier than the simulation, not a reproduction of its exact response. Source inspection confirmed the original envelope parsed all rows at once and the UI threw on every 422. | Inject actual provider-specific catalog IDs into the prompt; normalize exact canonical/display-name aliases only within the declared billing provider; retain independently valid, complete rows and their errors; present partial 422 results for confirmation in the editor. Unknown/wrong-provider models, including invented Claude versions and model names with appended tasks, still fail validation. No fuzzy substitution, invented numeric inputs or bypass of review. |
| Local-only privacy message contradicts server-backed features | Live /workload stated manual drafts “never ships anywhere” while intake sends descriptions to Groq; source confirms share and lead APIs persist server-side. | Explicitly distinguish browser-local manual drafts, optional provider processing, public snapshots and private lead submission. Warn users not to submit confidential input. |
| Gemini cache storage charges omitted | Code confirms storage metadata is not billed in the cohort formula, but [Google context caching docs](https://aistudio.google.com/docs/caching#implicit-caching) distinguish implicit caching (no storage charge) from explicit storage objects. Thus omission is not inherently an arithmetic failure when pricing implicit caching only. Source did lack Google cache minimums; official documentation states 2,048 input tokens for Gemini 2.5 and 4,096 for Gemini 3/4. | Explicitly model implicit caching only; require conservative shared-prefix floors (2,048/4,096 respectively), document explicit storage as out of scope, and correct stale Gemini 4 storage entries in documentation. Historical snapshots are not recomputed. |

## Arithmetic across the proposed workloads

Each expected baseline below was computed directly as monthly requests × ((input tokens × catalog input price + output tokens × catalog output price) / 1,000,000), then compared with the real engine in a new regression test. No cache, batch or routing discount is applied to baseline.

| Persona scenario | Baseline model | Requests | In / out tokens | Expected USD/mo |
| --- | --- | ---: | ---: | ---: |
| R.K. | GPT-4o | 18,000 | 2,000 / 350 | 153.00 |
| R.K. | Claude Sonnet 5.5 | 4,500 | 1,500 / 600 | 40.50 |
| M.T. | Claude Opus 5.5 | 85,000 | 2,400 / 550 | 1,751.00 |
| M.T. | GPT-5.2 | 120,000 | 4,500 / 800 | 2,289.00 |
| D.S. | GPT-5.1 | 3,000,000 | 1,800 / 180 | 12,150.00 |
| D.S. | Claude Sonnet 5.5 | 250,000 | 8,000 / 1,200 | 7,000.00 |
| D.S. | Gemini 4 Carbon | 60,000 | 5,000 / 600 | 1,920.00 |

Totals: $193.50, $4,040.00, $21,070.00 respectively. All seven baseline assertions passed. The original report's specific optimized scenario values are not independently established here (some feature inputs and candidate conditions were not fully specified). They are not claimed as verified savings.

For a confirmed cache-floor regression, 1,000 requests with 2,000 input and 500 output tokens on Gemini 2.5 Flash-Lite, 100% repeated prefix, must cost $0.40 with or without the cache option because the prefix is below the conservative floor. For a 3,000-token prefix where eligibility is met, the modeled 60% hit/40% cold mix costs $0.338 for 1,000 requests, including output; no explicit cache object is assumed. Both assertions pass.

## Out of scope

- No changes to global/IP request or spend limits. A 429 under bursts is intentional; the simulated third-request claim was not separately reproduced by exhausting quota.
- No sliders, CSV/JSON/telemetry import, token-distribution modeling, UI redesign, new services, pricing overhaul or credential changes.
- No real-user claims about model quality, savings guarantees or commercial Meterline capacity; the discount remains hypothetical.
- No change to customer conversation count or genuine interview evidence.

## Verification boundary

The deployed pre-fix homepage and intake interaction were independently inspected in a browser. The post-fix regression suite exercises strict provider/model normalization, wrong-provider and invented-ID rejection, partial extraction retention and the baseline/cache-floor math. The fixes are in an isolated Git clone because the original repository is read-only in this tool environment; they have not been deployed or merged to the original main. Live post-fix checks need to occur after integration and redeployment.

## Quality gates (isolated clone)

- Vitest: **168/168 passed**, 11 files (513 ms in final run).
- TypeScript: **pass** (`tsc --noEmit --incremental false`).
- ESLint: **pass**, 0 errors, 9 pre-existing warnings.
- Next.js production build: **pass**, all 9 static pages generated and all existing routes present. An initial symlinked-dependency build failed due to Turbopack's workspace boundary; copying the installed dependencies into the clone resolved it.
- No new dependencies or changes to lockfile, rate-limit quotas, migrations or configuration.
