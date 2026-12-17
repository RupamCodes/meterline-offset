# Offset by Meterline

**Find the waste in your LLM bill.**

Offset is a cost-intelligence tool for LLM workloads. Describe your requests, price them against a verified multi-provider catalog, and see where spend can move through caching, batching, and model routing decisions.

## Phase 1 (current)

- Manual workload editor with live validation
- Versioned, corruption-safe localStorage persistence (two keys: in-progress
  drafts and explicitly saved documents; invalid or corrupt stored state is
  rejected, never trusted)
- Initial typed pricing catalog: 26 model entries across 7 provider groups.
  25 carry prices verified against official sources on 2026-12-17; 1
  (Llama 3.3 70B on Groq) is recorded with an explicit "price not published"
  state. Full catalog coverage and the task-specific quality-tier matrix are
  a Phase 2 deliverable.
- Full type safety: domain layer independent of React/Next.js/providers

> No AI integration, no cost engine, no backend in this build. Plain-English
> intake is reserved for Phase 3 and is explicitly marked unavailable in the UI.

## Development

```bash
pnpm install
pnpm dev
```

The app runs at <http://localhost:3000> for `pnpm dev`.

## Scripts

| Script | Purpose |
| --- | --- |
| `dev` | Start Turbopack dev server |
| `build` | Production build |
| `typecheck` | TypeScript strict mode check |
| `lint` | ESLint (React + TypeScript rules) |
| `test` | Vitest unit tests |

## Pricing Sources

All model prices were verified against official provider pricing pages on **2026-12-17**:

| Provider | Pricing URL |
| --- | --- |
| OpenAI | <https://developers.openai.com/api/docs/pricing> |
| Anthropic | <https://platform.claude.com/docs/en/about-claude/pricing> |
| Google | <https://aistudio.google.com/docs/pricing> |
| Mistral AI | <https://docs.mistral.ai/inference/pricing> |
| DeepSeek | <https://api-docs.deepseek.com/quick_start/pricing/> |
| Groq | <https://console.groq.com/docs/models> |
| Together AI | <https://docs.together.ai/docs/serverless/models> |