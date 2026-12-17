# Metrics — Offset by Meterline

> **Phase 1 Status: Not implemented.** Instrumenting will begin in Phase 2.

## Event Events to Track (Phase 2)

| Event | Properties | Purpose |
| --- | --- | --- |
| `page_view` | `path`, `referrer` | Measure traffic source |
| `workload_save` | `line_count`, `has_error` | Validate UX |
| `workload_load` | `line_count`, `from_cache` | Persistence success rate |
| `model_select` | `provider`, `model_id` | Which models are popular |
| `task_type_select` | `task_type` | Workload patterns |

## Retention Targets

- Day 1: 40% of users who edit their first line save at least one draft
- Day 7: 20% return to edit or verify workload data

## Cost Metrics

| Metric | Definition | Goal (Phase 2) |
| --- | --- | --- |
| Cost Savings Identified | Dollar value difference between current and optimal provider | $100 avg |
| Cacheable Input % | Average repeatedInputPrefixPct across workloads | 65% |
| Batchable % | Average batchEligiblePct across workloads | 30% |

## Privacy-First Approach (Phase 1)

No metrics collection in Phase 1. User data stays local.