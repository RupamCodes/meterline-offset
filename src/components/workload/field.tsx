"use client";

import { cn } from "@/lib/cn";

export function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string[];
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] font-medium text-ink-soft">
        {label}
        {hint && <span className="ml-1.5 font-normal text-ink-faint">{hint}</span>}
      </label>
      {children}
      {error && error.length > 0 ? (
        <p role="alert" className="text-xs leading-snug text-danger">
          {error.join(" · ")}
        </p>
      ) : null}
    </div>
  );
}

const inputBase =
  "w-full rounded-md border bg-paper-raised px-3 py-2 text-[14px] tabular-nums text-ink outline-none transition-colors placeholder:text-ink-faint/70 focus:border-teal focus:ring-2 focus:ring-teal/15";

export function TextInput({
  id,
  value,
  onChange,
  placeholder,
  error,
  inputMode,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  error?: boolean;
  inputMode?: "numeric";
}) {
  return (
    <input
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      inputMode={inputMode}
      aria-invalid={error ? true : undefined}
      className={cn(inputBase, error ? "border-danger/60" : "border-line-strong")}
    />
  );
}

export function SelectInput({
  id,
  value,
  onChange,
  options,
  placeholder,
  error,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string; badge?: string }>;
  placeholder?: string;
  error?: boolean;
}) {
  return (
    <select
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-invalid={error ? true : undefined}
      className={cn(
        inputBase,
        "cursor-pointer appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2210%22 height=%226%22 viewBox=%220 0 10 6%22><path d=%22M0 0l5 6 5-6z%22 fill=%22%2346585e%22/></svg>')] bg-[position:right_0.75rem_center] bg-no-repeat pr-8",
        error ? "border-danger/60" : "border-line-strong",
      )}
    >
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label + (o.badge ? ` — ${o.badge}` : "")}
        </option>
      ))}
    </select>
  );
}

export function SegmentControl({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <fieldset>
      <legend className="sr-only">{label}</legend>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
        {options.map((o) => {
          const active = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(o.value)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors",
                active
                  ? "border-teal bg-teal text-white"
                  : "border-line-strong bg-paper-raised text-ink-soft hover:border-teal/50 hover:text-teal-deep",
              )}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-xl border border-line bg-paper-raised shadow-[0_1px_2px_rgba(21,43,48,0.05)]", className)}>
      {children}
    </section>
  );
}

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: "neutral" | "teal" | "amber";
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide",
        tone === "teal" && "bg-teal-tint text-teal-deep",
        tone === "amber" && "bg-amber-tint text-amber",
        tone === "neutral" && "bg-ink/5 text-ink-soft",
      )}
    >
      {children}
    </span>
  );
}
