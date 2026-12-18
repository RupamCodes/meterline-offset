import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Workload results",
  description:
    "Deterministic cost analysis of your LLM workload against a verified pricing catalog: current spend, optimized spend, savings and recommendations.",
};

export default function ResultsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
