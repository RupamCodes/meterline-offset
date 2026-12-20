import Link from "next/link";
import { Badge } from "@/components/workload/field";
import {
  CATALOG,
  PROVIDERS,
  priceValue,
  type ModelPricing,
} from "@/domain/pricing";

function fmt(value: number | null): string {
  if (value === null) return "—";
  return value
    .toFixed(2)
    .replace(/\.00$/, "")
    .replace(/(\.\d)0$/, "$1");
}

function priceCell(price: ModelPricing["input"]): string {
  const v = priceValue(price);
  return v === null ? "not published" : `$${fmt(v)}`;
}

function tierBadge(tier: ModelPricing["tier"]) {
  switch (tier) {
    case "frontier":
      return <Badge tone="teal">Frontier</Badge>;
    case "legacy":
      return <Badge tone="neutral">Legacy</Badge>;
    default:
      return <Badge tone="neutral">{tier}</Badge>;
  }
}

function noteCell(m: ModelPricing): string {
  const parts: string[] = [];
  if (!m.source.verified) parts.push("price not published — unverified");
  if (m.availability === "preview") parts.push("preview");
  if (m.peak) parts.push("peak-hour rates");
  if (m.longContext) parts.push(`long-context tier > ${m.longContext.thresholdTokens} in`);
  return parts.join(" · ");
}

export default function HomePage() {
  return (
    <>
      {/* ——— Hero ———————————————————————————————————————————————————— */}
      <section className="mx-auto w-full max-w-6xl px-5 pt-16 sm:px-8 sm:pt-24">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[1.15fr_1fr]">
          <div className="flex flex-col gap-6">
            <p className="text-[13px] font-medium uppercase tracking-[0.16em] text-teal">
              LLM cost intelligence
            </p>
            <h1 className="font-display text-[44px] font-semibold leading-[1.02] tracking-tight sm:text-[64px]">
              Find the waste in your <em className="text-teal-deep not-italic">LLM bill</em>.
            </h1>
            <p className="max-w-xl text-[16px] leading-relaxed text-ink-soft">
              Offset turns the workloads you already run — provider, model, volume,
              tokens, task type — into a cost model you can interrogate. You see where
              spend concentrates and where it can move: cached prefixes, batch-eligible
              requests, and cheaper models that still meet the quality bar.
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-4">
              <Link
                href="/workload"
                className="rounded-md bg-teal px-6 py-3 text-[15px] font-semibold text-white shadow-[0_1px_2px_rgba(5,80,73,0.35)] transition-colors hover:bg-teal-deep"
              >
                Analyze my workload
              </Link>
              <a
                href="#catalog"
                className="text-[15px] font-medium text-teal-deep underline decoration-teal/30 underline-offset-4 transition-colors hover:decoration-teal"
              >
                See the verified catalog
              </a>
            </div>
          </div>

          {/* Concept meter — abstract illustration, no fabricated numbers */}
          <div aria-hidden="true" className="hidden lg:block">
            <svg viewBox="0 0 520 340" className="h-auto w-full">
              <rect
                x="0"
                y="0"
                width="520"
                height="340"
                rx="14"
                fill="var(--color-paper-raised)"
                stroke="var(--color-line)"
              />
              <text
                x="24"
                y="36"
                fontFamily="var(--font-mono)"
                fontSize="11"
                fill="var(--color-ink-faint)"
                letterSpacing="2"
              >
                SPEND STRUCTURE
              </text>
              {[
                { base: 300, offset: 70, cached: 50 },
                { base: 430, offset: 120, cached: 30 },
                { base: 180, offset: 40, cached: 0 },
                { base: 350, offset: 90, cached: 45 },
              ].map((r, row) => {
                const y = 72 + row * 56;
                const { base, offset, cached } = r;
                return (
                  <g key={row}>
                    <text x="24" y={y + 12} fontFamily="var(--font-sans)" fontSize="12" fill="var(--color-ink-soft)">
                      workload {row + 1}
                    </text>
                    <rect x="24" y={y + 22} width={base} height="10" rx="5" fill="var(--color-ink)" opacity="0.18" />
                    <rect x={base - offset - cached} y={y + 22} width={offset + cached} height="10" rx="5" fill="var(--color-teal)" opacity="0.9" />
                    <rect x={base - offset - cached} y={y + 22} width={cached} height="10" rx="5" fill="var(--color-amber)" opacity="0.85" />
                  </g>
                );
              })}
              <g fontFamily="var(--font-sans)" fontSize="11">
                <rect x="24" y="300" width="10" height="10" rx="2" fill="var(--color-ink)" opacity="0.18" />
                <text x="42" y="309" fill="var(--color-ink-soft)">current spend</text>
                <rect x="140" y="300" width="10" height="10" rx="2" fill="var(--color-teal)" />
                <text x="158" y="309" fill="var(--color-ink-soft)">recoverable (batch, routing)</text>
                <rect x="330" y="300" width="10" height="10" rx="2" fill="var(--color-amber)" />
                <text x="348" y="309" fill="var(--color-ink-soft)">cacheable prefix</text>
              </g>
              <text x="24" y="282" fontFamily="var(--font-mono)" fontSize="10" fill="var(--color-ink-faint)">
                ILLUSTRATION — YOUR NUMBERS, YOUR MODELS
              </text>
            </svg>
          </div>
        </div>

        {/* Method strip */}
        <div className="mt-20 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-3">
          {[
            {
              n: "01",
              t: "Describe",
              d: "Add a workload line per distinct use case: volume, average tokens, task type, and how much of it can cache or wait for batch.",
            },
            {
              n: "02",
              t: "Price",
              d: "Every line is priced against provider-published rates from a versioned catalog — with cache, batch and long-context tiers where they exist.",
            },
            {
              n: "03",
              t: "Interrogate",
              d: "A deterministic cost engine prices every line against the verified catalog and shows which moves — caching, batching, model routing — pay for themselves, without double-counting.",
            },
          ].map((s) => (
            <article key={s.n} className="bg-paper-raised p-6">
              <p className="font-mono text-[12px] tabular-nums text-teal">{s.n}</p>
              <h3 className="mt-2 font-display text-xl font-semibold tracking-tight">{s.t}</h3>
              <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">{s.d}</p>
            </article>
          ))}
        </div>
      </section>

      {/* ——— Catalog ————————————————————————————————————————————————— */}
      <section id="catalog" className="mx-auto mt-24 w-full max-w-6xl px-5 sm:px-8">
        <div className="flex flex-col gap-3">
          <p className="text-[13px] font-medium uppercase tracking-[0.16em] text-teal">
            Model catalog
          </p>
          <h2 className="font-display text-3xl font-semibold tracking-tight">
            {CATALOG.models.length} entries across {PROVIDERS.length} provider
            groups — an initial catalog, not a complete one.
          </h2>
          <p className="max-w-2xl text-[15px] leading-relaxed text-ink-soft">
            Rates below were checked against each provider&apos;s published pricing on{" "}
            {CATALOG.meta.verifiedAt} — where the source publishes numbers. Anything it
            could not verify is shown as &ldquo;not published&rdquo; and is never
            estimated. Currency: USD, per million tokens.
          </p>
        </div>

        <div className="mt-8 overflow-x-auto rounded-xl border border-line bg-paper-raised">
          <table className="w-full min-w-[820px] border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-ink-faint">
                <th scope="col" className="px-4 py-3 font-semibold">Model</th>
                <th scope="col" className="px-4 py-3 font-semibold">Provider</th>
                <th scope="col" className="px-4 py-3 font-semibold">Tier</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">Input</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">Output</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">Cache read</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">Batch in / out</th>
                <th scope="col" className="px-4 py-3 font-semibold">Notes</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {CATALOG.models.map((m) => {
                const cache =
                  m.cache?.read !== undefined
                    ? priceCell(m.cache.read)
                    : m.cache?.perMtokPerHour !== undefined
                      ? `$${fmt(priceValue(m.cache.perMtokPerHour)!)}/Mtok·h`
                      : "—";
                const batch = m.batch
                  ? `$${fmt(priceValue(m.batch.input))} / $${fmt(priceValue(m.batch.output))}`
                  : "—";
                return (
                  <tr key={m.modelId} className="border-b border-line/60 last:border-0">
                    <td className="px-4 py-3 font-medium">{m.displayName}</td>
                    <td className="px-4 py-3 text-ink-soft">
                      {PROVIDERS.find((p) => p.id === m.provider)?.name}
                    </td>
                    <td className="px-4 py-3">{tierBadge(m.tier)}</td>
                    <td className="px-4 py-3 text-right">{priceCell(m.input)}</td>
                    <td className="px-4 py-3 text-right">{priceCell(m.output)}</td>
                    <td className="px-4 py-3 text-right">{cache}</td>
                    <td className="px-4 py-3 text-right">{batch}</td>
                    <td className="px-4 py-3 text-ink-faint">{noteCell(m)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-5 flex flex-col gap-2 text-[13px] text-ink-soft">
          {PROVIDERS.map((p) => (
            <p key={p.id}>
              <span className="font-medium text-ink">{p.name}:</span>{" "}
              <a
                href={p.pricingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="break-all text-teal-deep underline decoration-teal/30 underline-offset-2"
              >
                {p.pricingUrl}
              </a>
            </p>
          ))}
        </div>
      </section>

      {/* ——— Build scope —————————————————————————————————————————————— */}
      <section className="mx-auto mt-24 w-full max-w-6xl px-5 sm:px-8">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <article className="rounded-xl border border-line bg-paper-raised p-6">
            <h3 className="font-display text-lg font-semibold">Manual workload editor</h3>
            <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">
              Add, edit and remove workload lines with live validation. Drafts persist in
              this browser with a versioned format and are validated again on every load.
            </p>
          </article>
          <article className="rounded-xl border border-line bg-paper-raised p-6">
            <h3 className="font-display text-lg font-semibold">Verified pricing catalog</h3>
            <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">
              A typed, versioned catalog with explicit states for unknown or unpublished
              prices, long-context tiers, peak-hour pricing and batch rates.
            </p>
          </article>
          <article className="rounded-xl border border-line bg-paper-raised p-6">
            <h3 className="font-display text-lg font-semibold">Results &amp; recommendations</h3>
            <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">
              A functional analysis view: current vs optimized spend, monthly and
              annual savings, per-workload recommendations, a transparent savings
              breakdown, and the assumptions behind every number. No email or
              account required.
            </p>
          </article>
          <article className="rounded-xl border border-line bg-paper-raised p-6">
            <h3 className="font-display text-lg font-semibold">AI intake &amp; sharing</h3>
            <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">
              Describe workloads in plain English for optional AI extraction, review the
              extracted fields, and create shareable report links after analysis.
            </p>
          </article>
        </div>
      </section>
    </>
  );
}
