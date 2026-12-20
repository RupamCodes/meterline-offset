"use client";

import { useState } from "react";
import Link from "next/link";
import { formatCurrency, formatNumber, formatPercent } from "@/components/results/format";
import { classifyConversionIntent } from "@/lib/conversion";

interface WorkloadLine {
  id: string;
  provider: string;
  model: string;
  monthlyRequests: number;
  inputTokensPerRequest: number;
  outputTokensPerRequest: number;
  taskType: string;
  qualityRequirement: string;
  repeatedInputPrefixPct: number;
  batchEligiblePct: number;
}

interface Scenario {
  kind: string;
  label: string;
  monthlyCost: number;
  savingsVsStay: number;
  notes: string[];
}

interface AnalysisLine {
  line: WorkloadLine;
  baselineMonthly: number;
  optimizedMonthly: number;
  monthlySavings: number;
  annualSavings: number;
  scenarios: Scenario[];
  reasons: string[];
  alreadyOptimal: boolean;
  unpriced: boolean;
}

interface Totals {
  baselineMonthly: number;
  optimizedMonthly: number;
  monthlySavings: number;
  annualSavings: number;
  meterlineMonthly: number;
  meterlineSavingsMonthly: number;
}

interface ReportData {
  id: string;
  version: number;
  catalog_version: string;
  catalog_verified_at: string;
  workload: WorkloadLine[];
  analysis: {
    lines: AnalysisLine[];
    totals: Totals;
  };
  totals: Totals;
  created_at: string;
}

interface ReportClientProps {
  report: ReportData;
}

const PROVIDER_LABELS: Record<string, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  google: "Google",
  mistral: "Mistral",
  deepseek: "DeepSeek",
  groq: "Groq",
  together: "Together AI",
};

const TASK_LABELS: Record<string, string> = {
  chat: "Chat / Conversation",
  classification_extraction: "Classification / Extraction",
  summarisation: "Summarisation",
  code_generation: "Code Generation",
  rag_qa: "RAG / Q&A",
  agentic_multi_step: "Agentic / Multi-step",
};

const QUALITY_LABELS: Record<string, string> = {
  frontier_only: "Must stay frontier",
  good_enough: "Good enough is fine",
  cheapest_that_works: "Cheapest that works",
};

const SCENARIO_COLORS: Record<string, string> = {
  stay: "bg-slate-100 text-slate-700 border-slate-200",
  swap: "bg-teal-50 text-teal-700 border-teal-200",
  routing: "bg-blue-50 text-blue-700 border-blue-200",
  cache: "bg-amber-50 text-amber-700 border-amber-200",
  batch: "bg-purple-50 text-purple-700 border-purple-200",
  optimized: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

const SCENARIO_ICONS: Record<string, string> = {
  stay: "📍",
  swap: "🔄",
  routing: "🔀",
  cache: "⚡",
  batch: "📦",
  optimized: "✨",
};

function copyToClipboard(text: string) {
  navigator.clipboard.writeText(text);
}

export function ReportClient({ report }: ReportClientProps) {
  const [copied, setCopied] = useState(false);
  const reportUrl = typeof window !== "undefined" ? window.location.href : "";

  const totals = report.analysis.totals;
  const savingsPct = totals.baselineMonthly > 0
    ? Math.round((totals.monthlySavings / totals.baselineMonthly) * 100)
    : 0;

  const handleCopyLink = () => {
    copyToClipboard(reportUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
      {/* Report Header */}
      <div className="mb-8">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
              <div>
                <h1 className="font-display text-3xl font-semibold text-ink">Offset Analysis Report</h1>
                <p className="mt-1 text-ink-soft">
                  Generated {new Date(report.created_at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}
                  · Pricing verified {new Date(report.catalog_verified_at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}
                  · Catalog v{report.catalog_version}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={handleCopyLink}
                  className="rounded-md border border-line-strong px-4 py-2 text-sm font-medium text-ink transition-colors hover:border-teal hover:text-teal-deep"
                >
                  {copied ? "✓ Copied!" : "Copy Link"}
                </button>
              </div>
            </div>

            {/* Summary Tiles */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <SummaryTile
                label="Current Monthly Spend"
                value={formatCurrency(totals.baselineMonthly)}
                tone="neutral"
              />
              <SummaryTile
                label="Optimized Monthly Spend"
                value={formatCurrency(totals.optimizedMonthly)}
                tone="teal"
              />
              <SummaryTile
                label="Monthly Savings"
                value={formatCurrency(totals.monthlySavings)}
                subtitle={`${savingsPct}% reduction`}
                tone="emerald"
              />
              <SummaryTile
                label="Annual Savings"
                value={formatCurrency(totals.annualSavings)}
                tone="emerald"
              />
            </div>

            {/* Meterline Discount (hypothetical, fictional product) */}
            {totals.meterlineSavingsMonthly > 0 && (
              <div className="mt-4 p-4 bg-emerald-50 border border-emerald-200 rounded-lg">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-emerald-700 text-sm">
                  <span className="font-semibold">Hypothetical Meterline 20% discount (fictional):</span>
                  <span className="font-mono font-semibold">{formatCurrency(totals.meterlineSavingsMonthly)}/mo</span>
                  <span>additional savings ·</span>
                  <span>Total with Meterline:</span>
                  <span className="font-mono font-semibold">{formatCurrency(totals.meterlineMonthly)}/mo</span>
                </div>
              </div>
            )}
          </div>

          {/* Workload Overview */}
          <section className="mb-10">
            <h2 className="text-lg font-semibold text-ink mb-4">Workload Overview</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-ink-faint border-b border-line">
                    <th className="px-3 pb-2 font-medium first:pl-0">Provider</th>
                    <th className="px-3 pb-2 font-medium">Model</th>
                    <th className="px-3 pb-2 font-medium text-right">Monthly Requests</th>
                    <th className="px-3 pb-2 font-medium text-right">Input Tokens</th>
                    <th className="px-3 pb-2 font-medium text-right">Output Tokens</th>
                    <th className="px-3 pb-2 font-medium">Task</th>
                    <th className="px-3 pb-2 font-medium">Quality</th>
                    <th className="px-3 pb-2 font-medium text-right">Prefix %</th>
                    <th className="px-3 pb-2 font-medium text-right last:pr-0">Batch %</th>
                  </tr>
                </thead>
                <tbody>
                  {report.workload.map((line) => (
                    <tr key={line.id} className="border-b border-line/50">
                      <td className="px-3 py-3 font-medium first:pl-0 whitespace-nowrap">{PROVIDER_LABELS[line.provider] || line.provider}</td>
                      <td className="px-3 py-3 font-mono whitespace-nowrap">{line.model}</td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">{formatNumber(line.monthlyRequests)}</td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">{formatNumber(line.inputTokensPerRequest)}</td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">{formatNumber(line.outputTokensPerRequest)}</td>
                      <td className="px-3 py-3 whitespace-nowrap">{TASK_LABELS[line.taskType] || line.taskType}</td>
                      <td className="px-3 py-3 whitespace-nowrap">{QUALITY_LABELS[line.qualityRequirement] || line.qualityRequirement}</td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">{line.repeatedInputPrefixPct}%</td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums last:pr-0">{line.batchEligiblePct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Analysis Per Line */}
          <section className="mb-10">
            <h2 className="text-lg font-semibold text-ink mb-4">Analysis & Recommendations</h2>
            {report.analysis.lines.map((lineAnalysis, idx) => (
              <div key={`${lineAnalysis.line.id}-${idx}`} className="mb-8 p-5 bg-paper-raised border border-line rounded-lg">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                  <div>
                    <h3 className="font-semibold text-ink">
                      {PROVIDER_LABELS[lineAnalysis.line.provider] || lineAnalysis.line.provider} — {lineAnalysis.line.model}
                    </h3>
                    <p className="text-sm text-ink-soft">
                      {TASK_LABELS[lineAnalysis.line.taskType] || lineAnalysis.line.taskType} · {QUALITY_LABELS[lineAnalysis.line.qualityRequirement] || lineAnalysis.line.qualityRequirement}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-sm">
                    <div className="text-ink-faint">Baseline: <span className="font-mono font-semibold text-ink">{formatCurrency(lineAnalysis.baselineMonthly)}/mo</span></div>
                    <div className="text-emerald">Optimized: <span className="font-mono font-semibold">{formatCurrency(lineAnalysis.optimizedMonthly)}/mo</span></div>
                    <div className="text-emerald font-semibold">Save {formatCurrency(lineAnalysis.monthlySavings)}/mo ({formatPercent(lineAnalysis.monthlySavings / lineAnalysis.baselineMonthly)})</div>
                  </div>
                </div>

                {/* Reasons */}
                {lineAnalysis.reasons.length > 0 && (
                  <div className="mb-4 p-3 bg-teal-50 border border-teal-200 rounded">
                    <p className="font-medium text-teal-700 mb-2">Key Findings</p>
                    <ul className="list-disc list-inside text-sm text-teal-600 space-y-1">
                      {lineAnalysis.reasons.map((reason, i) => (
                        <li key={i}>{reason}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Scenarios */}
                <div>
                  <h4 className="font-medium text-ink mb-3">Scenario Comparison</h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-ink-faint border-b border-line">
                          <th className="px-3 pb-2 font-medium min-w-[140px]">Scenario</th>
                          <th className="px-3 pb-2 font-medium text-right whitespace-nowrap">Monthly Cost</th>
                          <th className="px-3 pb-2 font-medium text-right whitespace-nowrap">Savings vs Stay</th>
                          <th className="px-3 pb-2 font-medium min-w-[200px]">Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {lineAnalysis.scenarios.map((scenario, i) => (
                          <tr key={i} className={`border-b border-line/50 ${SCENARIO_COLORS[scenario.kind] || ""}`}>
                            <td className="px-3 py-2 font-medium whitespace-nowrap">
                              <span className="inline-flex items-center gap-2">
                                <span>{SCENARIO_ICONS[scenario.kind] || ""}</span>
                                {scenario.label}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap">{formatCurrency(scenario.monthlyCost)}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-emerald whitespace-nowrap">
                              {scenario.savingsVsStay > 0 ? `+${formatCurrency(scenario.savingsVsStay)}` : "—"}
                            </td>
                            <td className="px-3 py-2 text-sm text-ink-soft max-w-md">
                              {scenario.notes.join("; ")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ))}
          </section>

          {/* Totals Summary */}
          <section className="mb-10 p-5 bg-paper-raised border border-line rounded-lg">
            <h2 className="text-lg font-semibold text-ink mb-4">Total Savings Summary</h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <SummaryTile
                label="Baseline Monthly"
                value={formatCurrency(totals.baselineMonthly)}
                tone="neutral"
              />
              <SummaryTile
                label="Optimized Monthly"
                value={formatCurrency(totals.optimizedMonthly)}
                tone="teal"
              />
              <SummaryTile
                label="Monthly Savings"
                value={formatCurrency(totals.monthlySavings)}
                subtitle={`${savingsPct}% reduction`}
                tone="emerald"
              />
              <SummaryTile
                label="Annual Savings"
                value={formatCurrency(totals.annualSavings)}
                tone="emerald"
              />
            </div>

            {totals.meterlineSavingsMonthly > 0 && (
              <div className="mt-4 p-4 bg-emerald-50 border border-emerald-200 rounded-lg">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm">
                  <div className="flex flex-wrap items-center gap-2 text-emerald-700">
                    <span className="font-semibold">Hypothetical Meterline 20% discount (fictional):</span>
                    <span className="font-mono font-semibold">{formatCurrency(totals.meterlineSavingsMonthly)}/mo</span>
                  </div>
                  <div className="text-emerald-700">
                    Total optimized with Meterline: <span className="font-mono font-semibold">{formatCurrency(totals.meterlineMonthly)}/mo</span>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Assumptions */}
          <section className="mb-10 p-5 bg-slate-50 border border-slate-200 rounded-lg">
            <h2 className="text-lg font-semibold text-ink mb-4">Key Assumptions</h2>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div><dt className="text-ink-faint">Cache hit ratio (repeated prefix):</dt><dd className="font-mono text-ink">60%</dd></div>
              <div><dt className="text-ink-faint">Routing share (real-time cohort):</dt><dd className="font-mono text-ink">50%</dd></div>
              <div><dt className="text-ink-faint">Batch rates:</dt><dd className="font-mono text-ink">Published provider rates only (no cache stacking)</dd></div>
              <div><dt className="text-ink-faint">DeepSeek peak blend:</dt><dd className="font-mono text-ink">35h peak / 168h week (uniform assumption)</dd></div>
              <div><dt className="text-ink-faint">Cache eligibility:</dt><dd className="font-mono text-ink">Model-specific prefix minimums; estimate only. Explicit Google cache storage fees are not modeled.</dd></div>
              <div><dt className="text-ink-faint">Meterline discount:</dt><dd className="font-mono text-ink">20% on optimized spend (committed capacity simulation)</dd></div>
              <div><dt className="text-ink-faint">Pricing catalog:</dt><dd className="font-mono text-ink">v{report.catalog_version}, verified {report.catalog_verified_at}</dd></div>
              <div><dt className="text-ink-faint">Unknown prices:</dt><dd className="font-mono text-ink">Returned as null — no fictional savings claimed</dd></div>
            </dl>
          </section>

          {/* CTA */}
          <section className="p-5 bg-teal-50 border border-teal-200 rounded-lg">
            {classifyConversionIntent(totals.monthlySavings) === "committed_capacity" ? (
              <div className="text-center">
                <h3 className="font-semibold text-teal-900 mb-2">Significant estimated savings detected</h3>
                <p className="text-teal-700 mb-2">
                  Estimated savings: <span className="font-mono font-semibold">{formatCurrency(totals.monthlySavings)}/mo</span> ({formatCurrency(totals.annualSavings)}/yr).
                </p>
                <p className="text-xs text-teal-800/80 mb-4">
                  Meterline is a fictional product created for this assessment. Any 20% committed-capacity discount shown is hypothetical.
                </p>
                <Link
                  href="/workload"
                  className="inline-flex items-center gap-2 px-5 py-3 bg-teal text-white font-semibold rounded-lg hover:bg-teal-deep transition-colors"
                >
                  Adjust workload assumptions
                </Link>
              </div>
            ) : classifyConversionIntent(totals.monthlySavings) === "price_alerts" ? (
              <div className="text-center">
                <h3 className="font-semibold text-teal-900 mb-2">Your workload is already efficient</h3>
                <p className="text-teal-700 mb-2">
                  Current estimated savings: <span className="font-mono font-semibold">{formatCurrency(totals.monthlySavings)}/mo</span> (under $50/mo).
                </p>
                <p className="text-xs text-teal-800/80 mb-4">
                  Automated price monitoring is not active in this assessment build.
                </p>
                <Link href="/workload" className="inline-flex items-center gap-2 px-5 py-3 border border-teal text-teal font-semibold rounded-lg hover:bg-teal-50 transition-colors">
                  Model another workload
                </Link>
              </div>
            ) : (
              <div className="text-center">
                <h3 className="font-semibold text-teal-900 mb-2">Want to model another workload?</h3>
                <p className="text-teal-700 mb-4">
                  Current estimated savings: <span className="font-mono font-semibold">{formatCurrency(totals.monthlySavings)}/mo</span>.
                </p>
                <Link href="/workload" className="inline-flex items-center gap-2 px-5 py-3 border border-teal text-teal font-semibold rounded-lg hover:bg-teal-50 transition-colors">
                  Open workload editor
                </Link>
              </div>
            )}
          </section>
    </div>
  );
}

function SummaryTile({ label, value, subtitle, tone }: { label: string; value: string; subtitle?: string; tone: "neutral" | "teal" | "emerald" }) {
  const toneClasses = {
    neutral: "bg-slate-50 border-slate-200 text-slate-700",
    teal: "bg-teal-50 border-teal-200 text-teal-700",
    emerald: "bg-emerald-50 border-emerald-200 text-emerald-700",
  };

  return (
    <div className={`p-5 border rounded-lg ${toneClasses[tone]}`}>
      <dt className="text-sm font-medium text-ink-faint mb-1">{label}</dt>
      <dd className="font-display text-2xl font-semibold">{value}</dd>
      {subtitle && <dd className="text-sm text-ink-faint mt-1">{subtitle}</dd>}
    </div>
  );
}