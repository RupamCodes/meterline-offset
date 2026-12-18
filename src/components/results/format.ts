/** Presentation-only number formatting. The engine returns unrounded USD;
 *  rounding happens exactly here and nowhere else. */
const usd2 = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const usdWhole = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

export function fmtUsd(v: number | null, whole: boolean = false): string {
  if (v === null || !Number.isFinite(v)) return "—";
  return whole ? usdWhole.format(v) : usd2.format(v);
}

export function fmtPct(v: number | null): string {
  if (v === null) return "—";
  return `${v}%`;
}

export function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}
