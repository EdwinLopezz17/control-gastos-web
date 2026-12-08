"use client";

import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import { monthTitle } from "@/lib/format";
import { addMonths } from "@/lib/dates";

export function cx(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const buttonVariants: Record<ButtonVariant, string> = {
  primary: "bg-primary text-on-primary hover:opacity-90",
  secondary: "bg-surface text-ink border border-outline hover:bg-surface-high",
  ghost: "text-ink hover:bg-surface-high",
  danger: "bg-bad-soft text-bad hover:opacity-90",
};

export function Button({
  variant = "primary",
  loading,
  className,
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; loading?: boolean }) {
  return (
    <button
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-full px-5 h-11 text-sm font-semibold tracking-wide transition",
        "disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        buttonVariants[variant],
        className,
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function IconButton({ label, className, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={cx(
        "inline-flex size-10 items-center justify-center rounded-full text-ink-soft transition hover:bg-surface-high hover:text-ink",
        "focus-visible:outline-2 focus-visible:outline-accent",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-soft">{label}</span>
      {children}
      {error ? <span className="text-xs text-bad">{error}</span> : hint ? <span className="text-xs text-ink-soft">{hint}</span> : null}
    </label>
  );
}

const inputClass =
  "h-11 w-full rounded-2xl border border-outline bg-surface-low px-4 text-[15px] text-ink outline-none transition placeholder:text-ink-soft/70 focus:border-accent focus:ring-2 focus:ring-accent/25";

export function TextInput({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cx(inputClass, className)} {...props} />;
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cx(inputClass, "appearance-none pr-10", className)} {...props}>
      {children}
    </select>
  );
}

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cx("rounded-3xl border border-outline bg-surface p-5 shadow-[0_1px_2px_rgb(14_23_38/0.04)]", className)}>{children}</section>;
}

export function PanelTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div>
        <h2 className="font-display text-xl">{title}</h2>
        {subtitle && <p className="mt-0.5 text-sm text-ink-soft">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ overline, title, action }: { overline: string; title: string; action?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">{overline}</p>
        <h1 className="font-display text-4xl tracking-tight md:text-[42px]">{title}</h1>
      </div>
      {action}
    </header>
  );
}

export function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cx(
        "h-9 rounded-full border px-4 text-sm font-medium transition",
        selected ? "border-primary bg-primary text-on-primary" : "border-outline bg-surface text-ink hover:bg-surface-high",
      )}
    >
      {children}
    </button>
  );
}

export function MonthSelector({ month, onChange, max }: { month: string; onChange: (month: string) => void; max?: string }) {
  const atMax = max !== undefined && month >= max;
  return (
    <div className="inline-flex items-center gap-1 rounded-full border border-outline bg-surface p-1">
      <IconButton label="Mes anterior" onClick={() => onChange(addMonths(month, -1))} className="size-9">
        <ChevronLeft className="size-4" />
      </IconButton>
      <span className="min-w-36 text-center text-sm font-semibold">{monthTitle(month)}</span>
      <IconButton label="Mes siguiente" onClick={() => onChange(addMonths(month, 1))} disabled={atMax} className="size-9 disabled:opacity-30">
        <ChevronRight className="size-4" />
      </IconButton>
    </div>
  );
}

export function EmptyState({ icon, title, description, action }: { icon: ReactNode; title: string; description: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-outline-strong px-6 py-14 text-center">
      <div className="flex size-14 items-center justify-center rounded-full bg-accent-soft text-accent">{icon}</div>
      <h3 className="font-display text-2xl">{title}</h3>
      <p className="max-w-sm text-sm text-ink-soft">{description}</p>
      {action}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("animate-pulse rounded-3xl bg-surface-high", className)} />;
}

export function ErrorNotice({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">
      <span>{message}</span>
      {onRetry && (
        <button className="font-semibold underline" onClick={onRetry}>
          Reintentar
        </button>
      )}
    </div>
  );
}
