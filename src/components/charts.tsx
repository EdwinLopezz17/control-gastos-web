"use client";

import { useState, type ReactNode } from "react";
import { compactMoney, money, monthShort, percent, WEEKDAYS_SHORT } from "@/lib/format";
import { EXPENSE_KIND_LABELS, EXPENSE_KINDS, type ExpenseKind, type MonthSummary } from "@/lib/types";
import { cx } from "./ui";

const KIND_COLORS: Record<ExpenseKind, string> = {
  NECESIDAD: "var(--series-1)",
  GUSTO: "var(--series-2)",
  OTRO: "var(--series-3)",
};

function Tooltip({ children, align = "center" }: { children: ReactNode; align?: "center" | "left" | "right" }) {
  return (
    <div
      role="tooltip"
      className={cx(
        "pointer-events-none absolute bottom-full z-20 mb-2 whitespace-nowrap rounded-xl bg-[#0e1726] px-3 py-2 text-xs text-[#f7f4ee] shadow-lg",
        align === "center" && "left-1/2 -translate-x-1/2",
        align === "left" && "left-0",
        align === "right" && "right-0",
      )}
    >
      {children}
    </div>
  );
}

function Swatch({ color }: { color: string }) {
  return <span className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: color }} />;
}

export function KindSplitChart({ byKind }: { byKind: Record<ExpenseKind, number> }) {
  const [hover, setHover] = useState<ExpenseKind | null>(null);
  const total = EXPENSE_KINDS.reduce((sum, kind) => sum + byKind[kind], 0);
  const visible = EXPENSE_KINDS.filter((kind) => byKind[kind] > 0);

  return (
    <div>
      <div className="relative flex h-5 gap-[2px]" role="img" aria-label="Distribución por tipo de gasto">
        {visible.map((kind, index) => (
          <div
            key={kind}
            className={cx("relative h-full transition-opacity", index === 0 && "rounded-l-full", index === visible.length - 1 && "rounded-r-full")}
            style={{
              width: `${(byKind[kind] / total) * 100}%`,
              background: KIND_COLORS[kind],
              opacity: hover && hover !== kind ? 0.45 : 1,
            }}
            onMouseEnter={() => setHover(kind)}
            onMouseLeave={() => setHover(null)}
          >
            {hover === kind && (
              <Tooltip>
                {EXPENSE_KIND_LABELS[kind]}: {money(byKind[kind])} · {percent(byKind[kind] / total)}
              </Tooltip>
            )}
          </div>
        ))}
      </div>
      <ul className="mt-5 grid gap-3 sm:grid-cols-3">
        {EXPENSE_KINDS.map((kind) => (
          <li key={kind} className="rounded-2xl bg-surface-low p-3" onMouseEnter={() => setHover(kind)} onMouseLeave={() => setHover(null)}>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-ink-soft">
              <Swatch color={KIND_COLORS[kind]} />
              {EXPENSE_KIND_LABELS[kind]}
            </div>
            <p className="mt-1 text-lg font-semibold">{money(byKind[kind])}</p>
            <p className="text-xs text-ink-soft">{total > 0 ? percent(byKind[kind] / total) : "0%"} del total</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

export type BarItem = { key: string; label: string; value: number; detail?: string; icon?: ReactNode };

export function BarList({ items, color = "var(--series-1)", emptyText = "Sin datos" }: { items: BarItem[]; color?: string; emptyText?: string }) {
  const max = Math.max(...items.map((item) => item.value), 0);
  const total = items.reduce((sum, item) => sum + item.value, 0);
  if (items.length === 0) return <p className="text-sm text-ink-soft">{emptyText}</p>;

  return (
    <ul className="flex flex-col gap-3.5">
      {items.map((item) => (
        <li key={item.key} className="group flex items-center gap-3">
          {item.icon}
          <div className="min-w-0 flex-1">
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate font-medium">{item.label}</span>
              <span className="shrink-0 font-semibold tabular-nums">{money(item.value)}</span>
            </div>
            <div className="relative h-2 rounded-full bg-track">
              <div className="h-full rounded-full transition-[width]" style={{ width: `${max > 0 ? (item.value / max) * 100 : 0}%`, background: color }} />
            </div>
            <p className="mt-1 text-xs text-ink-soft">
              {total > 0 ? percent(item.value / total) : "0%"}
              {item.detail ? ` · ${item.detail}` : ""}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function niceMax(value: number) {
  if (value <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((candidate) => candidate * magnitude >= value) ?? 10;
  return step * magnitude;
}

function GridLines({ max }: { max: number }) {
  return (
    <div className="pointer-events-none absolute inset-0">
      {[1, 0.5, 0].map((fraction) => (
        <div key={fraction} className="absolute inset-x-0 border-t border-grid" style={{ bottom: `${fraction * 100}%` }}>
          <span className="absolute -top-2 left-0 -translate-x-full pr-2 text-[10px] tabular-nums text-ink-soft">
            {compactMoney(max * fraction)}
          </span>
        </div>
      ))}
    </div>
  );
}

export function DailyChart({ month, daily, average, today }: { month: string; daily: number[]; average: number; today?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(...daily, average));
  const todayDay = today && today.startsWith(month) ? Number(today.slice(8, 10)) : null;

  return (
    <div className="pl-12">
      <div className="relative h-48" role="img" aria-label={`Gasto diario de ${month}`}>
        <GridLines max={max} />
        {average > 0 && (
          <div className="absolute inset-x-0 z-10 border-t-2 border-dashed border-accent" style={{ bottom: `${(average / max) * 100}%` }}>
            <span className="absolute -top-5 right-0 rounded bg-surface px-1 text-[10px] font-semibold text-accent">prom. {money(average)}</span>
          </div>
        )}
        <div className="absolute inset-0 flex items-end gap-[2px]">
          {daily.map((value, index) => (
            <div
              key={index}
              className="relative flex h-full min-w-0 flex-1 items-end"
              onMouseEnter={() => setHover(index)}
              onMouseLeave={() => setHover(null)}
            >
              <div
                className="w-full rounded-t-[4px] transition-opacity"
                style={{
                  height: value > 0 ? `max(${(value / max) * 100}%, 3px)` : 0,
                  background: "var(--series-1)",
                  opacity: hover !== null && hover !== index ? 0.5 : 1,
                }}
              />
              {hover === index && (
                <Tooltip align={index < 4 ? "left" : index > daily.length - 5 ? "right" : "center"}>
                  Día {index + 1}: {money(value)}
                </Tooltip>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex gap-[2px] text-[10px] text-ink-soft">
        {daily.map((_, index) => (
          <span key={index} className={cx("min-w-0 flex-1 text-center", (index + 1) % 5 !== 0 && index !== 0 && "invisible", todayDay === index + 1 && "font-bold text-ink")}>
            {index + 1}
          </span>
        ))}
      </div>
    </div>
  );
}

export function WeekdayChart({ totals }: { totals: number[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(...totals));
  return (
    <div className="pl-12">
      <div className="relative h-40" role="img" aria-label="Gasto por día de la semana">
        <GridLines max={max} />
        <div className="absolute inset-0 flex items-end gap-3">
          {totals.map((value, index) => (
            <div key={index} className="relative flex h-full flex-1 items-end" onMouseEnter={() => setHover(index)} onMouseLeave={() => setHover(null)}>
              <div
                className="w-full rounded-t-[4px]"
                style={{ height: value > 0 ? `max(${(value / max) * 100}%, 3px)` : 0, background: "var(--series-1)", opacity: hover !== null && hover !== index ? 0.5 : 1 }}
              />
              {hover === index && (
                <Tooltip>
                  {WEEKDAYS_SHORT[index]}: {money(value)}
                </Tooltip>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex gap-3 text-xs text-ink-soft">
        {WEEKDAYS_SHORT.map((day) => (
          <span key={day} className="flex-1 text-center">
            {day}
          </span>
        ))}
      </div>
    </div>
  );
}

export function IncomeExpenseChart({
  months,
  selected,
  onSelect,
}: {
  months: MonthSummary[];
  selected?: string;
  onSelect?: (month: string) => void;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const max = niceMax(Math.max(...months.flatMap((m) => [m.totalIncome, m.totalSpent])));
  const series = [
    { key: "totalIncome" as const, label: "Ingresos", color: "var(--series-1)" },
    { key: "totalSpent" as const, label: "Gastos", color: "var(--series-2)" },
  ];

  return (
    <div>
      <div className="mb-4 flex gap-4 text-xs font-medium text-ink-soft">
        {series.map((s) => (
          <span key={s.key} className="flex items-center gap-1.5">
            <Swatch color={s.color} /> {s.label}
          </span>
        ))}
      </div>
      <div className="pl-12">
        <div className="relative h-52" role="img" aria-label="Ingresos versus gastos por mes">
          <GridLines max={max} />
          <div className="absolute inset-0 flex items-end gap-3 sm:gap-6">
            {months.map((summary, index) => (
              <button
                type="button"
                key={summary.month}
                onClick={() => onSelect?.(summary.month)}
                onMouseEnter={() => setHover(summary.month)}
                onMouseLeave={() => setHover(null)}
                aria-label={`${monthShort(summary.month)}: ingresos ${money(summary.totalIncome)}, gastos ${money(summary.totalSpent)}`}
                className={cx(
                  "relative flex h-full flex-1 items-end justify-center gap-[2px] rounded-t-lg",
                  onSelect && "cursor-pointer",
                  selected === summary.month && "bg-accent-soft/60",
                )}
              >
                {series.map((s) => (
                  <span
                    key={s.key}
                    className="w-full max-w-7 rounded-t-[4px]"
                    style={{
                      height: summary[s.key] > 0 ? `max(${(summary[s.key] / max) * 100}%, 3px)` : 0,
                      background: s.color,
                      opacity: hover && hover !== summary.month ? 0.5 : 1,
                    }}
                  />
                ))}
                {hover === summary.month && (
                  <Tooltip align={index === 0 ? "left" : index === months.length - 1 ? "right" : "center"}>
                    <span className="block font-semibold">{monthShort(summary.month)}</span>
                    <span className="block">Ingresos: {money(summary.totalIncome)}</span>
                    <span className="block">Gastos: {money(summary.totalSpent)}</span>
                    <span className="block">Balance: {money(summary.saved)}</span>
                  </Tooltip>
                )}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-2 flex gap-3 text-xs text-ink-soft sm:gap-6">
          {months.map((summary) => (
            <span key={summary.month} className={cx("flex-1 text-center", selected === summary.month && "font-semibold text-ink")}>
              {monthShort(summary.month)}
            </span>
          ))}
        </div>
      </div>
      <details className="mt-4 text-sm">
        <summary className="cursor-pointer text-xs font-semibold text-ink-soft">Ver como tabla</summary>
        <table className="mt-2 w-full text-left tabular-nums">
          <thead className="text-xs text-ink-soft">
            <tr>
              <th className="py-1 font-medium">Mes</th>
              <th className="py-1 text-right font-medium">Ingresos</th>
              <th className="py-1 text-right font-medium">Gastos</th>
              <th className="py-1 text-right font-medium">Balance</th>
            </tr>
          </thead>
          <tbody>
            {months.map((summary) => (
              <tr key={summary.month} className="border-t border-outline">
                <td className="py-1.5">{monthShort(summary.month)}</td>
                <td className="py-1.5 text-right">{money(summary.totalIncome)}</td>
                <td className="py-1.5 text-right">{money(summary.totalSpent)}</td>
                <td className={cx("py-1.5 text-right", summary.saved < 0 && "text-bad")}>{money(summary.saved)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

export function SavingsMeter({ rate }: { rate: number | null }) {
  const clamped = Math.min(Math.max(rate ?? 0, 0), 1);
  const negative = rate !== null && rate < 0;
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="text-sm font-medium">Tasa de ahorro</span>
        <span className={cx("font-display text-2xl", negative ? "text-bad" : "text-good")}>{rate === null ? "—" : percent(rate)}</span>
      </div>
      <div className="mt-2 h-2.5 rounded-full bg-track">
        <div className="h-full rounded-full bg-good transition-[width] duration-700" style={{ width: `${clamped * 100}%` }} />
      </div>
      <p className="mt-2 text-xs text-ink-soft">
        {rate === null
          ? "Registra tus ingresos para calcular cuánto ahorras."
          : negative
            ? "Gastaste más de lo que ingresó este mes."
            : rate >= 0.2
              ? "¡Excelente! Ahorras al menos el 20% de tus ingresos."
              : "La meta recomendada es ahorrar al menos el 20%."}
      </p>
    </div>
  );
}
