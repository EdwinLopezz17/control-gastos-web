"use client";

import { CalendarDays, Plus, ShoppingCart, Trash2, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { useState, type ReactNode } from "react";
import { SavingsMeter } from "@/components/charts";
import { Modal } from "@/components/modal";
import { useToast } from "@/components/toast";
import { Button, Chip, cx, ErrorNotice, Field, MonthSelector, PageHeader, Panel, PanelTitle, Skeleton, TextInput } from "@/components/ui";
import { api, ApiClientError, refreshAll, useApi } from "@/lib/api-client";
import { INCOME_SOURCES } from "@/lib/catalog";
import { dateInMonth, localToday, monthOf } from "@/lib/dates";
import { money, monthTitle, percent, shortDate } from "@/lib/format";
import { useToday } from "@/lib/use-today";
import type { Income, MonthSummary, SummaryResponse } from "@/lib/types";

function MetricTile({ label, value, icon, caption, tone }: { label: string; value: string; icon: ReactNode; caption?: string; tone?: "good" | "bad" }) {
  return (
    <div className="rounded-3xl border border-outline bg-surface p-5">
      <div className="flex items-center justify-between text-ink-soft">
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em]">{label}</span>
        <span className={cx(tone === "good" && "text-good", tone === "bad" && "text-bad")}>{icon}</span>
      </div>
      <p className={cx("mt-2 truncate font-display text-3xl", tone === "good" && "text-good", tone === "bad" && "text-bad")}>{value}</p>
      {caption && <p className="mt-1 text-xs text-ink-soft">{caption}</p>}
    </div>
  );
}

function IncomeDialog({ income, month, open, onClose }: { income?: Income; month: string; open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title={income ? "Editar ingreso" : "Registrar ingreso"}>
      {open && <IncomeForm key={income?.id ?? "new"} income={income} month={month} onDone={onClose} />}
    </Modal>
  );
}

function IncomeForm({ income, month, onDone }: { income?: Income; month: string; onDone: () => void }) {
  const today = localToday();
  const [amount, setAmount] = useState(income ? String(income.amount) : "");
  const [source, setSource] = useState(income?.source ?? "Sueldo");
  const [date, setDate] = useState(income?.date ?? (monthOf(today) === month ? today : dateInMonth(month, 1)));
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const valid = Number(amount.replace(",", ".")) > 0 && date !== "";

  async function save() {
    setSaving(true);
    const body = { amount: Number(amount.replace(",", ".")), source, date };
    try {
      if (income) await api(`/api/v1/incomes/${income.id}`, { method: "PUT", body });
      else await api("/api/v1/incomes", { method: "POST", body });
      await refreshAll();
      onDone();
    } catch (e) {
      if (e instanceof ApiClientError) setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) save();
      }}
    >
      <Field label="Monto (S/)">
        <TextInput autoFocus inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))} placeholder="0.00" />
      </Field>
      <Field label="Fuente">
        <div className="mb-2 flex flex-wrap gap-2">
          {INCOME_SOURCES.map((option) => (
            <Chip key={option} selected={source === option} onClick={() => setSource(option)}>
              {option}
            </Chip>
          ))}
        </div>
        <TextInput maxLength={100} value={source} onChange={(e) => setSource(e.target.value)} />
      </Field>
      <Field label="Fecha">
        <TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      {error && <p className="rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">{error}</p>}
      <div className="flex justify-end border-t border-outline pt-4">
        <Button type="submit" loading={saving} disabled={!valid}>
          Guardar
        </Button>
      </div>
    </form>
  );
}

function HistoryRow({ summary, selected, onClick }: { summary: MonthSummary; selected: boolean; onClick: () => void }) {
  const positive = summary.saved >= 0;
  const spentShare = summary.totalIncome > 0 ? Math.min(summary.totalSpent / summary.totalIncome, 1) : summary.totalSpent > 0 ? 1 : 0;
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className={cx("w-full rounded-2xl border p-4 text-left transition", selected ? "border-accent bg-accent-soft" : "border-outline bg-surface hover:bg-surface-high")}
      >
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-semibold">{monthTitle(summary.month)}</span>
          <span className={cx("text-sm font-semibold tabular-nums", positive ? "text-good" : "text-bad")}>
            {positive ? "+" : "−"}
            {money(Math.abs(summary.saved))}
          </span>
        </div>
        <div className="mt-2 h-1.5 rounded-full bg-track">
          <div className="h-full rounded-full" style={{ width: `${spentShare * 100}%`, background: positive ? "var(--series-2)" : "var(--bad)" }} />
        </div>
        <p className="mt-2 text-xs text-ink-soft">
          Gastos {money(summary.totalSpent)} · Ingresos {money(summary.totalIncome)}
          {summary.savingsRate !== null && ` · Ahorro ${percent(summary.savingsRate)}`}
        </p>
      </button>
    </li>
  );
}

export default function SummaryPage() {
  const today = useToday();
  const [selectedMonth, setMonth] = useState<string | null>(null);
  const month = selectedMonth ?? (today ? monthOf(today) : null);
  const [incomeDialog, setIncomeDialog] = useState<{ income?: Income } | null>(null);
  const toast = useToast();
  const { data, error, isLoading, mutate } = useApi<SummaryResponse>(month && today ? `/api/v1/stats/summary?month=${month}&today=${today}` : null);
  const summary = data?.summary;

  async function deleteIncome(income: Income) {
    await api(`/api/v1/incomes/${income.id}`, { method: "DELETE" });
    await refreshAll();
    toast({
      message: "Ingreso eliminado",
      actionLabel: "Deshacer",
      onAction: async () => {
        await api(`/api/v1/incomes/${income.id}/restore`, { method: "POST" });
        await refreshAll();
      },
    });
  }

  return (
    <>
      <PageHeader overline="Balance mensual" title="Resumen" action={month && <MonthSelector month={month} onChange={setMonth} />} />

      {error && <ErrorNotice message="No pudimos cargar el resumen." onRetry={() => mutate()} />}
      {(isLoading || !month) && !data && <Skeleton className="h-64" />}

      {summary && month && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_380px]">
          <div className="flex flex-col gap-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <MetricTile label="Consumo total" value={money(summary.totalSpent)} icon={<ShoppingCart className="size-5" />} caption={`${summary.expenseCount} movimientos`} />
              <MetricTile
                label="Promedio diario"
                value={money(summary.dailyAverage)}
                icon={<CalendarDays className="size-5" />}
                caption={`sobre ${summary.daysCounted} días del mes`}
              />
              <MetricTile label="Ingresos" value={money(summary.totalIncome)} icon={<Wallet className="size-5" />} />
              <MetricTile
                label={summary.saved >= 0 ? "Ahorrado" : "Déficit"}
                value={money(Math.abs(summary.saved))}
                icon={summary.saved >= 0 ? <TrendingUp className="size-5" /> : <TrendingDown className="size-5" />}
                tone={summary.saved >= 0 ? "good" : "bad"}
              />
            </div>

            <Panel>
              <SavingsMeter rate={summary.savingsRate} />
            </Panel>

            <Panel>
              <PanelTitle
                title="Ingresos del mes"
                action={
                  <Button variant="secondary" onClick={() => setIncomeDialog({})}>
                    <Plus className="size-4" /> Agregar
                  </Button>
                }
              />
              {data.incomes.length === 0 ? (
                <p className="text-sm text-ink-soft">Aún no registras ingresos en {monthTitle(month).toLowerCase()}.</p>
              ) : (
                <ul className="-mx-3 flex flex-col">
                  {data.incomes.map((income) => (
                    <li key={income.id} className="group flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIncomeDialog({ income })}
                        className="flex flex-1 items-center gap-3 rounded-2xl px-3 py-3 text-left hover:bg-surface-high"
                      >
                        <span className="flex size-10 items-center justify-center rounded-full bg-good-soft text-good">
                          <Wallet className="size-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{income.source || "Ingreso"}</span>
                          <span className="block text-xs text-ink-soft">{shortDate(income.date)}</span>
                        </span>
                        <span className="text-sm font-semibold tabular-nums">{money(income.amount)}</span>
                      </button>
                      <button
                        type="button"
                        aria-label="Eliminar ingreso"
                        onClick={() => deleteIncome(income)}
                        className="flex size-8 items-center justify-center rounded-full text-ink-soft hover:bg-bad-soft hover:text-bad md:opacity-0 md:group-hover:opacity-100"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <div>
            <h2 className="font-display text-xl">Mes a mes</h2>
            <p className="mb-3 text-sm text-ink-soft">Haz clic en un mes para ver su detalle</p>
            <ul className="flex flex-col gap-2">
              {data.history.map((item) => (
                <HistoryRow key={item.month} summary={item} selected={item.month === month} onClick={() => setMonth(item.month)} />
              ))}
            </ul>
          </div>
        </div>
      )}

      {month && <IncomeDialog open={incomeDialog !== null} income={incomeDialog?.income} month={month} onClose={() => setIncomeDialog(null)} />}
    </>
  );
}
