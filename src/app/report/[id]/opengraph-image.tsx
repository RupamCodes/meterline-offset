/**
 * Dynamic Open Graph image for public shareable reports at /report/[id].
 * Renders the estimated savings figure without exposing any PII, email,
 * company name, or raw intake descriptions.
 */
import { ImageResponse } from "next/og";
import { callRpc } from "@/lib/supabase-rpc";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const alt = "Offset by Meterline LLM Cost Analysis Report";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fmtWholeUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let baseline = 0;
  let optimized = 0;
  let savings = 0;
  let savingsPct = 0;
  let found = false;

  if (id && UUID_REGEX.test(id)) {
    const result = await callRpc("report_get", { p_id: id });
    if (!result.error && result.data) {
      const totals = result.data.totals as Record<string, unknown>;
      baseline = typeof totals.baselineMonthly === "number" ? totals.baselineMonthly : 0;
      optimized = typeof totals.optimizedMonthly === "number" ? totals.optimizedMonthly : 0;
      savings = typeof totals.monthlySavings === "number" ? totals.monthlySavings : 0;
      savingsPct = baseline > 0 ? Math.round((savings / baseline) * 100) : 0;
      found = true;
    }
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          background: "#f7f7f4",
          color: "#142223",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <div style={{ fontSize: 32, fontWeight: 700, color: "#0b5c56" }}>Offset</div>
          <div style={{ fontSize: 24, color: "#4a5e5f" }}>by Meterline</div>
        </div>

        {found ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
            <div style={{ display: "flex", fontSize: 22, letterSpacing: "0.1em", textTransform: "uppercase", color: "#0e7a72", fontWeight: 600 }}>
              LLM Cost Optimization Report
            </div>
            <div style={{ display: "flex", fontSize: 78, fontWeight: 700, color: "#0b5c56", lineHeight: 1.05 }}>
              {`${fmtWholeUsd(savings)}/mo saved`}
            </div>
            <div style={{ display: "flex", gap: "36px", fontSize: 28, color: "#3d5051" }}>
              <div style={{ display: "flex" }}>{`Baseline: ${fmtWholeUsd(baseline)}/mo`}</div>
              <div style={{ display: "flex" }}>{`Optimized: ${fmtWholeUsd(optimized)}/mo`}</div>
              <div style={{ display: "flex" }}>{`${savingsPct}% reduction`}</div>
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div style={{ display: "flex", fontSize: 56, fontWeight: 700, color: "#142223" }}>
              LLM Cost Optimization Report
            </div>
            <div style={{ display: "flex", fontSize: 26, color: "#4a5e5f" }}>
              Deterministic estimates against verified provider pricing.
            </div>
          </div>
        )}

        <div style={{ fontSize: 20, color: "#627576" }}>
          Reproducible public snapshot · No personal data included
        </div>
      </div>
    ),
    { ...size },
  );
}
