"use client";

import { useState } from "react";
import Link from "next/link";
import { Card } from "@/components/workload/field";
import { fmtUsd } from "@/components/results/format";
import { classifyConversionIntent } from "@/lib/conversion";
import type { WorkloadLine } from "@/domain/workload/schema";

interface ShareAndConvertProps {
  lines: WorkloadLine[];
  monthlySavings: number | null;
  catalogVersion: string;
  catalogVerifiedAt: string;
}

const SPEND_BAND_OPTIONS = [
  { value: "", label: "Select spend band (optional)" },
  { value: "under_500", label: "Under $500 / month" },
  { value: "500_to_2k", label: "$500 – $2,000 / month" },
  { value: "2k_to_10k", label: "$2,000 – $10,000 / month" },
  { value: "10k_to_50k", label: "$10,000 – $50,000 / month" },
  { value: "over_50k", label: "Over $50,000 / month" },
] as const;

type ReportState =
  | { status: "idle" }
  | { status: "creating" }
  | { status: "ready"; reportId: string; url: string }
  | { status: "error"; message: string };

type LeadState =
  | { status: "idle" }
  | { status: "submitting" }
  | {
      status: "submitted";
      emailStatus: string;
      message: string;
      emailMessage?: string;
      reportUrl?: string | null;
    }
  | { status: "duplicate"; message: string }
  | { status: "error"; message: string };

export function ShareAndConvert({
  lines,
  monthlySavings,
  catalogVersion,
  catalogVerifiedAt,
}: ShareAndConvertProps) {
  const intent = classifyConversionIntent(monthlySavings);

  const [report, setReport] = useState<ReportState>({ status: "idle" });
  const [copied, setCopied] = useState(false);

  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [monthlySpendBand, setMonthlySpendBand] = useState("");
  const [sendEmail, setSendEmail] = useState(intent !== "price_alerts");
  const [lead, setLead] = useState<LeadState>({ status: "idle" });

  async function ensureReport(): Promise<{ reportId: string; url: string } | null> {
    if (report.status === "ready") {
      return { reportId: report.reportId, url: report.url };
    }
    setReport({ status: "creating" });
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workload: lines,
          catalogVersion,
          catalogVerifiedAt,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        reportId?: string;
        error?: string;
      } | null;

      if (!res.ok || !data?.reportId) {
        const message =
          res.status === 429
            ? "Too many reports created recently. Please try again later."
            : data?.error || "Could not create a shareable report right now.";
        setReport({ status: "error", message });
        return null;
      }

      const url = `${window.location.origin}/report/${data.reportId}`;
      setReport({ status: "ready", reportId: data.reportId, url });
      return { reportId: data.reportId, url };
    } catch {
      setReport({
        status: "error",
        message: "Network error while creating shareable report. Please try again.",
      });
      return null;
    }
  }

  async function handleCopy(urlToCopy: string) {
    try {
      await navigator.clipboard.writeText(urlToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  async function handleLeadSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setLead({ status: "error", message: "Please enter a valid email address." });
      return;
    }

    setLead({ status: "submitting" });

    let reportId: string | null = report.status === "ready" ? report.reportId : null;
    if (sendEmail && !reportId) {
      const created = await ensureReport();
      reportId = created?.reportId ?? null;
    }

    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: trimmedEmail,
          company: company.trim() || undefined,
          role: role.trim() || undefined,
          monthlySpendBand: monthlySpendBand || undefined,
          reportId: reportId ?? undefined,
          source: "results-page",
          conversionIntent: intent,
          sendEmail: sendEmail && reportId !== null,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        error?: string;
        message?: string;
        emailStatus?: string;
        emailMessage?: string;
        reportUrl?: string | null;
      } | null;

      if (res.status === 409) {
        setLead({
          status: "duplicate",
          message:
            data?.error ||
            "We already received a submission for this email and report in the last 24 hours.",
        });
        return;
      }

      if (!res.ok) {
        setLead({
          status: "error",
          message:
            res.status === 429
              ? "Submission limit reached (5 per hour). Please try again later."
              : data?.error || "Could not save your request right now.",
        });
        return;
      }

      setLead({
        status: "submitted",
        emailStatus: data?.emailStatus ?? "not_requested",
        message: data?.message ?? "Your details were saved.",
        emailMessage: data?.emailMessage,
        reportUrl: data?.reportUrl,
      });
    } catch {
      setLead({
        status: "error",
        message: "Network error while saving your request. Please try again.",
      });
    }
  }

  const heading =
    intent === "committed_capacity"
      ? "Significant savings found — register interest in Meterline"
      : intent === "price_alerts"
        ? "Your workload is already fairly efficient"
        : "Save or email this analysis";

  const description =
    intent === "committed_capacity"
      ? `Your estimate shows ${fmtUsd(monthlySavings)}/mo in potential savings. Meterline is a fictional product built for this assessment — leave your email below to record committed-capacity interest or receive this report.`
      : intent === "price_alerts"
        ? `Estimated savings are ${fmtUsd(monthlySavings ?? 0)}/mo (under $50/mo). You can leave your email below to register interest in future price-drop updates (automated price monitoring is not active in this assessment).`
        : "Leave your email to save this analysis or request a copy of the immutable public report link. Optional context helps prioritize feedback.";

  const submitLabel =
    intent === "committed_capacity"
      ? "Register interest & get report"
      : intent === "price_alerts"
        ? "Register price-alert interest"
        : "Save & email report";

  return (
    <section aria-label="Share report and next steps" className="mt-12 grid gap-6 lg:grid-cols-2">
      {/* Shareable Report — no email required */}
      <Card className="p-6">
        <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-teal">
          Shareable public report
        </p>
        <h2 className="mt-1.5 text-[18px] font-semibold text-ink">
          Copy a permanent link — no email required
        </h2>
        <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">
          Creates an immutable, server-recalculated snapshot under an unguessable link.
          Public reports never include your email, company name, or raw intake text.
        </p>

        <div className="mt-5">
          {report.status === "idle" && (
            <button
              type="button"
              onClick={() => void ensureReport()}
              className="rounded-md bg-teal px-4 py-2.5 text-[14px] font-semibold text-white transition-colors hover:bg-teal-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
            >
              Create shareable link
            </button>
          )}

          {report.status === "creating" && (
            <p className="text-[14px] text-ink-faint" role="status" aria-busy="true">
              Saving server-recalculated snapshot…
            </p>
          )}

          {report.status === "ready" && (
            <div className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  readOnly
                  value={report.url}
                  aria-label="Shareable report URL"
                  className="min-w-0 flex-1 rounded-md border border-line-strong bg-paper px-3 py-2 font-mono text-[13px] text-ink"
                />
                <button
                  type="button"
                  onClick={() => void handleCopy(report.url)}
                  className="shrink-0 rounded-md border border-teal px-4 py-2 text-[13px] font-semibold text-teal-deep transition-colors hover:bg-teal-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                >
                  {copied ? "Copied" : "Copy link"}
                </button>
              </div>
              <Link
                href={`/report/${report.reportId}`}
                className="inline-block text-[13px] font-medium text-teal-deep underline decoration-teal/40 underline-offset-2"
              >
                Open public report
              </Link>
            </div>
          )}

          {report.status === "error" && (
            <div className="space-y-2">
              <p role="alert" className="text-[13px] text-danger">
                {report.message}
              </p>
              <button
                type="button"
                onClick={() => void ensureReport()}
                className="rounded-md border border-line-strong px-3 py-1.5 text-[13px] font-medium text-ink hover:border-teal hover:text-teal-deep"
              >
                Retry
              </button>
            </div>
          )}
        </div>
      </Card>

      {/* Conversion CTA & Accessible Lead Capture Form */}
      <Card
        className={`p-6 ${
          intent === "committed_capacity"
            ? "border-teal/50 bg-teal-tint/30"
            : ""
        }`}
      >
        <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-teal">
          {intent === "committed_capacity"
            ? "High-savings estimate (> $1,000/mo)"
            : intent === "price_alerts"
              ? "Efficient workload (< $50/mo)"
              : "Optional email follow-up"}
        </p>
        <h2 className="mt-1.5 text-[18px] font-semibold text-ink">{heading}</h2>
        <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">{description}</p>

        {lead.status === "submitted" ? (
          <div role="status" className="mt-5 space-y-2 rounded-lg border border-teal/30 bg-paper p-4 text-[14px]">
            <p className="font-semibold text-teal-deep">{lead.message}</p>
            {lead.emailMessage && (
              <p
                className={
                  lead.emailStatus === "provider_accepted"
                    ? "text-[13px] text-ink-soft"
                    : "text-[13px] text-amber"
                }
              >
                {lead.emailMessage}
              </p>
            )}
            {lead.reportUrl && (
              <p className="text-[13px]">
                Report link:{" "}
                <a
                  href={lead.reportUrl}
                  className="font-medium text-teal-deep underline decoration-teal/40 underline-offset-2"
                >
                  {lead.reportUrl}
                </a>
              </p>
            )}
          </div>
        ) : (
          <form onSubmit={(e) => void handleLeadSubmit(e)} className="mt-5 space-y-3" noValidate>
            <div>
              <label htmlFor="lead-email" className="block text-[13px] font-medium text-ink">
                Work email <span className="text-danger">*</span>
              </label>
              <input
                id="lead-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="mt-1 w-full rounded-md border border-line-strong bg-paper px-3 py-2 text-[14px] text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="lead-company" className="block text-[13px] font-medium text-ink">
                  Company <span className="text-ink-faint">(optional)</span>
                </label>
                <input
                  id="lead-company"
                  name="company"
                  type="text"
                  maxLength={100}
                  autoComplete="organization"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  className="mt-1 w-full rounded-md border border-line-strong bg-paper px-3 py-2 text-[14px] text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                />
              </div>
              <div>
                <label htmlFor="lead-role" className="block text-[13px] font-medium text-ink">
                  Role <span className="text-ink-faint">(optional)</span>
                </label>
                <input
                  id="lead-role"
                  name="role"
                  type="text"
                  maxLength={50}
                  autoComplete="organization-title"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="mt-1 w-full rounded-md border border-line-strong bg-paper px-3 py-2 text-[14px] text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                />
              </div>
            </div>

            <div>
              <label htmlFor="lead-spend" className="block text-[13px] font-medium text-ink">
                Monthly LLM spend <span className="text-ink-faint">(optional)</span>
              </label>
              <select
                id="lead-spend"
                name="monthlySpendBand"
                value={monthlySpendBand}
                onChange={(e) => setMonthlySpendBand(e.target.value)}
                className="mt-1 w-full rounded-md border border-line-strong bg-paper px-3 py-2 text-[14px] text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
              >
                {SPEND_BAND_OPTIONS.map((opt) => (
                  <option key={opt.value || "none"} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-start gap-2.5 pt-1 text-[13px] text-ink-soft">
              <input
                type="checkbox"
                checked={sendEmail}
                onChange={(e) => setSendEmail(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-teal"
              />
              <span>Email me a link to this report snapshot</span>
            </label>

            {lead.status === "error" && (
              <p role="alert" className="text-[13px] text-danger">
                {lead.message}
              </p>
            )}
            {lead.status === "duplicate" && (
              <p role="status" className="text-[13px] text-amber">
                {lead.message}
              </p>
            )}

            <button
              type="submit"
              disabled={lead.status === "submitting"}
              className="w-full rounded-md bg-teal px-4 py-2.5 text-[14px] font-semibold text-white transition-colors hover:bg-teal-deep disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal sm:w-auto"
            >
              {lead.status === "submitting" ? "Submitting…" : submitLabel}
            </button>

            <p className="text-[12px] text-ink-faint">
              Stored privately in Supabase — never shown on public report pages.
              Meterline is fictional; no billing or committed-capacity contract is implied.
            </p>
          </form>
        )}
      </Card>
    </section>
  );
}
