# Offset by Meterline

**Find the waste in your LLM bill.**

Offset is a cost-intelligence tool for LLM workloads. Describe your requests, price them against a verified multi-provider catalog, and see where spend can move through caching, batching, and model routing decisions.

## Phase 1 (current)

- Manual workload editor with live validation
- Versioned localStorage persistence (SSRF-safe)
- 26 verified models across 7 providers in a typed, versioned catalog
- Full type safety: domain layer independent of React/Next.js/providers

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