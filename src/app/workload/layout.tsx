import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Workload editor",
};

export default function WorkloadLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
