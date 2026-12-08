"use client";

import { ChartPie, Lightbulb, TrendingDown, TrendingUp } from "lucide-react";
import { useState } from "react";
import { CategoryAvatar } from "@/components/category-icon";
import { BarList, DailyChart, IncomeExpenseChart, KindSplitChart, WeekdayChart } from "@/components/charts";
import { ExpenseRow } from "@/components/expense-row";
import { cx, EmptyState, ErrorNotice, MonthSelector, PageHeader, Panel, PanelTitle, Skeleton } from "@/components/ui";
import { useApi } from "@/lib/api-client";
import { monthOf } from "@/lib/dates";
import { dayMonth, money, monthTitle, percent, WEEKDAYS_SHORT } from "@/lib/format";
import type { AnalyticsResponse } from "@/lib/types";
import { useToday } from "@/lib/use-today";

function insights(data: AnalyticsResponse) {
  const { summary, byKind, byCategory, topDay, previous, byWeekday } = data;
  const total = summary.totalSpent;
  const messages = [`Gastas en promedio ${money(summary.dailyAverage)} por día.`];
  if (byCategory[0]) messages.push(`Tu mayor rubro es ${byCategory[0].category}: ${money(byCategory[0].amount)}.`);
  messages.push(`El ${total > 0 ? Math.round((byKind.GUSTO / total) * 100) : 0}% de tu gasto fue en gustos.`);
  if (topDay) messages.push(`Tu día más caro fue el ${dayMonth(`${data.month}-${String(topDay.day).padStart(2, "0")}`)} con ${money(topDay.amount)}.`);
  const busiest = byWeekday.indexOf(Math.max(...byWeekday));
  if (byWeekday[busiest] > 0) messages.push(`Los ${WEEKDAYS_SHORT[busiest].toLowerCase()} son el día de la semana en que más gastas.`);
  if (previous.totalSpent > 0) {
    const change = (total - previous.totalSpent) / previous.totalSpent;
    messages.push(
      change >= 0
        ? `Gastaste ${percent(change)} más que en ${monthTitle(previous.month).toLowerCase()}.`
        : `Gastaste ${percent(-change)} menos que en ${monthTitle(previous.month).toLowerCase()}.`,
    );
  }
  return messages;
}

function Comparison({ label, current, previous, invert }: { label: string; current: number; previous: number; invert?: boolean }) {
  const change = previous > 0 ? (current - previous) / previous : null;
  const up = change !== null && change > 0;
  const good = change === null || change === 0 ? null : invert ? !up : up;
  return (
    <div className="rounded-2xl bg-surface-low p-4">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft">{label}</p>
      <p className="mt-1 font-display text-2xl">{money(current)}</p>
      <p className={cx("mt-1 flex items-center gap-1 text-xs font-medium", good === null ? "text-ink-soft" : good ? "text-good" : "text-bad")}>
        {change === null ? (
          "Sin datos del mes anterior"
        ) : (
          <>
            {up ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}
            {up ? "+" : ""}
            {percent(change)} vs. {money(previous)}
          </>
        )}
      </p>
    </div>
  );
}

export default function AnalyticsPage() {
  const today = useToday();
  const [selectedMonth, setMonth] = useState<string | null>(null);
  const month = selectedMonth ?? (today ? monthOf(today) : null);
  const { data, error, isLoading, mutate } = useApi<AnalyticsResponse>(month ? `/api/v1/stats/analytics?month=${month}` : null);
  const hasExpenses = (data?.summary.totalSpent ?? 0) > 0;
  const hasTrend = data?.trend.some((m) => m.totalIncome > 0 || m.totalSpent > 0);

  return (
    <>
      <PageHeader overline="Tus patrones" title="Análisis" action={month && <MonthSelector month={month} onChange={setMonth} />} />

      {error && <ErrorNotice message="No pudimos cargar el análisis." onRetry={() => mutate()} />}
      {(isLoading || !month) && !data && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Skeleton className="h-56" />
          <Skeleton className="h-56" />
        </div>
      )}

      {data && !hasExpenses && (
        <div className="mb-6">
          <EmptyState
            icon={<ChartPie className="size-6" />}
            title="Aún no hay datos este mes"
            description="Cuando registres gastos verás aquí en qué se va tu dinero."
          />
        </div>
      )}

      {data && hasExpenses && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section className="rounded-3xl bg-accent-soft p-6 lg:row-span-1">
            <div className="mb-3 flex items-center gap-2">
              <Lightbulb className="size-5 text-accent" />
              <h2 className="font-display text-xl">Lo más importante</h2>
            </div>
            <ul className="flex flex-col gap-2 text-sm">
              {insights(data).map((message) => (
                <li key={message} className="flex gap-2">
                  <span className="text-accent">•</span>
                  {message}
                </li>
              ))}
            </ul>
          </section>

          <Panel>
            <PanelTitle
              title="Comparado con el mes anterior"
              subtitle={
                today && monthOf(today) === data.month
                  ? `vs. ${monthTitle(data.previous.month).toLowerCase()} · el mes actual sigue en curso`
                  : `vs. ${monthTitle(data.previous.month).toLowerCase()}`
              }
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <Comparison label="Gastos" current={data.summary.totalSpent} previous={data.previous.totalSpent} invert />
              <Comparison label="Ingresos" current={data.summary.totalIncome} previous={data.previous.totalIncome} />
              <Comparison label="Promedio diario" current={data.summary.dailyAverage} previous={data.previous.dailyAverage} invert />
              <Comparison label="Ahorro" current={data.summary.saved} previous={data.previous.saved} />
            </div>
          </Panel>

          <Panel className="lg:col-span-2">
            <PanelTitle title="¿En qué se va tu dinero?" subtitle="Necesidades, gustos y otros gastos" />
            <KindSplitChart byKind={data.byKind} />
          </Panel>

          <Panel>
            <PanelTitle title="Por categoría" subtitle="Ordenado de mayor a menor" />
            <BarList
              items={data.byCategory.map((c) => ({
                key: c.category,
                label: c.category,
                value: c.amount,
                detail: `${c.count} ${c.count === 1 ? "gasto" : "gastos"}`,
                icon: <CategoryAvatar category={c.category} />,
              }))}
            />
          </Panel>

          <Panel>
            <PanelTitle title="Por medio de pago" subtitle="Cuánto pasó por cada tarjeta" />
            <BarList
              color="var(--series-2)"
              items={data.byCard.map((c) => ({
                key: c.cardId ?? "cash",
                label: c.alias,
                value: c.amount,
                detail: `${c.count} ${c.count === 1 ? "gasto" : "gastos"}`,
              }))}
            />
          </Panel>

          <Panel className="lg:col-span-2">
            <PanelTitle title="Gasto diario" subtitle="La línea punteada es tu promedio diario" />
            <DailyChart month={data.month} daily={data.daily} average={data.summary.dailyAverage} today={today ?? undefined} />
          </Panel>

          <Panel>
            <PanelTitle title="Por día de la semana" subtitle="¿Qué días gastas más?" />
            <WeekdayChart totals={data.byWeekday} />
          </Panel>

          <Panel>
            <PanelTitle title="Subcategorías principales" subtitle="El detalle de tus gastos" />
            <BarList
              color="var(--series-3)"
              emptyText="Aún no usas subcategorías este mes."
              items={data.bySubcategory.map((c) => ({ key: c.category, label: c.category, value: c.amount, detail: `${c.count} ${c.count === 1 ? "gasto" : "gastos"}` }))}
            />
          </Panel>

          <Panel className="lg:col-span-2">
            <PanelTitle title="Tus gastos más grandes" subtitle="Los 5 movimientos de mayor monto del mes" />
            <ul className="-mx-3 grid grid-cols-1 lg:grid-cols-2 lg:gap-x-6">
              {data.largest.map((expense) => (
                <ExpenseRow key={expense.id} expense={expense} showDate />
              ))}
            </ul>
          </Panel>
        </div>
      )}

      {data && hasTrend && (
        <Panel className="mt-5">
          <PanelTitle title="Ingresos vs. gastos" subtitle={`Últimos ${data.trend.length} meses · haz clic en un mes para ver su detalle`} />
          <IncomeExpenseChart months={data.trend} selected={month ?? undefined} onSelect={setMonth} />
        </Panel>
      )}
    </>
  );
}
