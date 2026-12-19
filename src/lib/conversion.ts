/**
 * Deterministic conversion-state classification for Offset results.
 *
 * Exact threshold boundaries:
 * - monthlySavings > 1000  → "committed_capacity" (Meterline fictional 20% discount interest)
 * - monthlySavings < 50    → "price_alerts"       (honest efficient-workload message + alert interest)
 * - 50 <= savings <= 1000  → "report_email"       (standard email-report CTA)
 */

export type ConversionIntent =
  | "committed_capacity"
  | "price_alerts"
  | "report_email";

export const HIGH_SAVINGS_THRESHOLD_USD = 1000;
export const LOW_SAVINGS_THRESHOLD_USD = 50;

export function classifyConversionIntent(monthlySavings: number | null): ConversionIntent {
  if (monthlySavings === null || !Number.isFinite(monthlySavings)) {
    return "report_email";
  }
  if (monthlySavings > HIGH_SAVINGS_THRESHOLD_USD) {
    return "committed_capacity";
  }
  if (monthlySavings < LOW_SAVINGS_THRESHOLD_USD) {
    return "price_alerts";
  }
  return "report_email";
}
