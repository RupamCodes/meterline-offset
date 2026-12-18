import type { Metadata } from "next";
import { Geist_Mono, Inter, Fraunces } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  axes: ["SOFT", "WONK"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Offset by Meterline — Find the waste in your LLM bill",
    template: "%s — Offset by Meterline",
  },
  description:
    "Offset turns your LLM workload into a cost model: describe your requests, price them against a verified multi-provider catalog, and see where spend can move.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${fraunces.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <header className="sticky top-0 z-10 border-b border-line/70 bg-paper/95 backdrop-blur-sm">
          <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
            <Link href="/" className="flex items-baseline gap-1.5 text-[15px] tracking-tight">
              <span className="font-display text-xl font-semibold text-teal-deep">
                Offset
              </span>
              <span className="text-ink-soft">by Meterline</span>
            </Link>
            <nav aria-label="Primary" className="flex items-center gap-5 text-sm text-ink-soft">
              <Link
                href="/workload"
                className="rounded-md border border-line-strong px-3 py-1.5 font-medium text-ink transition-colors hover:border-teal hover:text-teal-deep"
              >
                Workload editor
              </Link>
              <Link
                href="/results"
                className="rounded-md border border-teal px-3 py-1.5 font-medium text-teal-deep transition-colors hover:bg-teal-tint"
              >
                Results
              </Link>
            </nav>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="border-t border-line/70">
          <div className="mx-auto w-full max-w-6xl px-5 py-6 text-xs text-ink-faint sm:px-8">
            <p>
              Offset by Meterline — Credex Round 1 assessment build. Prices in the model
              catalog are verified against provider-published sources; see the catalog
              section for sources and verification dates.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
