"use client";

import { Card } from "@/components/workload/field";
import { ENGINE } from "@/domain/cost/engine";
import { PROVIDERS, CATALOG } from "@/domain/pricing";
import type { ResultsPayload } from "./types";
import { fmtDate } from "./format";

export function AssumptionsPanel({ payload }: { payload: ResultsPayload }) {
  return (
    <Card className="p-5">
      <h2 className="text-[15px] font-semibold">Pricing sources &amp; calculation assumptions</h2>

      <p className="mt-2 text-[13px] leading-relaxed text-ink-soft">
        Every price is a provider-published USD rate per million tokens from catalog{" "}
        <strong>v{payload.catalogVersion}</strong>, verified on{" "}
        <strong>{fmtDate(payload.catalogVerifiedAt)}</strong>. Numbers on this page are
        deterministic: the same workload always yields the same result. Rounding is
        applied only for display — the engine carries full precision internally.
      </p>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <h3 className="text-[13px] font-semibold">Assumptions the engine states explicitly</h3>
          <ul className="mt-2 list-inside list-disc space-y-1.5 text-[13px] leading-snug text-ink-soft">
            <li>
              Cache-hit ratio on the repeated prefix:{" "}
              <strong>{Math.round(ENGINE.cacheHitRatio * 100)}%</strong> of repeated-prefix
              tokens read from a warm cache; the rest pay the cache-write price. This is{" "}
              <em>separate</em> from each line{"'s"} repeated-prefix share — the prefix
              percentage is never treated as a hit rate.
            </li>
            <li>
              Google cache estimates assume implicit caching (no storage fees).
              Explicit cache objects and their storage charges are not modeled.
              Shared-prefix eligibility uses conservative documented token floors.
            </li>
            <li>
              Routing share: <strong>{ENGINE.routingSharePct}%</strong> of real-time
              requests routed to the cheaper eligible model (a fixed reference value, not
              inferred from your data).
            </li>
            <li>
              DeepSeek off/peak blend:{" "}
              <strong>{Math.round(ENGINE.deepseekPeakHourShare * 100)}%</strong> of weekly
              hours fall in peak windows (01:00–04:00 &amp; 06:00–10:00 UTC, Mon–Fri) under
              uniform-traffic assumption.
            </li>
            <li>
              Meterline committed-capacity: a{" "}
              <strong>{ENGINE.meterlineDiscountPct}%</strong> discount simulated on{" "}
              <strong>{Math.round(ENGINE.meterlineEligibleSpendShare * 100)}%</strong> of
              optimized spend — hypothetical, shown separately, and excluded from the
              provider-price reconciliation.
            </li>
            <li>
              Batch-eligible requests are priced at published batch rates (which embed the
              provider{"'"}s batch discount) and <strong>never</strong> receive a cache
              discount on the same tokens; models without a published batch price fall
              back to standard rates, so no batch discount is invented.
            </li>
            <li>
              Models with an unpublished price are excluded from recommendations; they
              produce no fictional savings.
            </li>
          </ul>
        </div>

        <div>
          <h3 className="text-[13px] font-semibold">Verified sources</h3>
          <ul className="mt-2 space-y-1.5 text-[13px]">
            {PROVIDERS.map((p) => (
              <li key={p.id} className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-medium">{p.name}:</span>
                <a
                  href={p.pricingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="break-all text-teal-deep underline decoration-teal/30 underline-offset-2"
                >
                  {p.pricingUrl}
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[12px] leading-snug text-ink-faint">
            {CATALOG.models.length} catalog entries; {CATALOG.models.filter((m) => m.source.verified).length}{" "}
            with verified published prices. A full model-level source table is in
            PRICING_SOURCES.md.
          </p>
        </div>
      </div>
    </Card>
  );
}
