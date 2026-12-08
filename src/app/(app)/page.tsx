"use client";

import { ArrowRight, CreditCard, Plus } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { useForms } from "@/components/app-shell";
import { AlertsList } from "@/components/card-visual";
import { CategoryAvatar } from "@/components/category-icon";
import { BarList, IncomeExpenseChart, KindSplitChart } from "@/components/charts";
import { ExpenseRow } from "@/components/expense-row";
import { Button, cx, Panel, PanelTitle, Skeleton } from "@/components/ui";
import { useApi } from "@/lib/api-client";
import { money, monthTitle, percent } from "@/lib/format";
import type { AnalyticsResponse, Card, CardsOverviewResponse, Expense, User } from "@/lib/types";
import { useGreeting, useToday } from "@/lib/use-today";

function Kpi({ label, value, caption, tone }: { label: string; value: string; caption?: ReactNode; tone?: "good" | "bad" }) {
  return (
    <div className="rounded-3xl border border-outline bg-surface p-5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft">{label}</p>
      <p className={cx("mt-1 truncate font-display text-[28px]", tone === "good" && "text-good", tone === "bad" && "text-bad")}>{value}</p>
      {caption && <p className="mt-0.5 text-xs text-ink-soft">{caption}</p>}
    </div>
  );
}

function SeeAll({ href }: { href: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline">
      Ver todo <ArrowRight className="size-4" />
    </Link>
  );
}

export default function HomePage() {
  const today = useToday();
  const greeting = useGreeting();
  const month = today?.slice(0, 7) ?? null;
  const { openExpense, openCard } = useForms();
  const me = useApi<{ user: User }>("/api/v1/auth/me");
  const overview = useApi<CardsOverviewResponse>(today ? `/api/v1/cards/overview?today=${today}` : null);
  const analytics = useApi<AnalyticsResponse>(month ? `/api/v1/stats/analytics?month=${month}` : null);
  const recent = useApi<{ expenses: Expense[] }>("/api/v1/expenses?limit=6");
  const cards = useApi<{ cards: Card[] }>("/api/v1/cards");
  const cardNames = new Map(cards.data?.cards.map((c) => [c.id, c.alias]));

  const summary = analytics.data?.summary;
  const previous = analytics.data?.previous;
  const change = summary && previous && previous.totalSpent > 0 ? (summary.totalSpent - previous.totalSpent) / previous.totalSpent : null;
  const pending = overview.data?.overviews.filter((o) => o.card.requiresMonthlyUse && !o.status.markedAsUsed).length ?? 0;
  const firstName = me.data?.user.name.split(" ")[0];

  return (
    <>
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">{month ? monthTitle(month) : "\u00a0"}</p>
          <h1 className="font-display text-4xl tracking-tight md:text-[42px]">
            {greeting ?? "Hola"}
            {firstName ? `, ${firstName}` : ""}
          </h1>
        </div>
        <Button onClick={() => openExpense()} className="hidden md:inline-flex">
          <Plus className="size-4" /> Registrar gasto
        </Button>
      </header>

      {overview.data && overview.data.alerts.length > 0 && (
        <div className="mb-6">
          <AlertsList alerts={overview.data.alerts} />
        </div>
      )}

      {!summary ? (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Kpi
            label="Gastado este mes"
            value={money(summary.totalSpent)}
            caption={
              change === null ? (
                `${summary.expenseCount} movimientos`
              ) : (
                <span className={change > 0 ? "text-bad" : "text-good"}>
                  {change > 0 ? "+" : "−"}
                  {percent(Math.abs(change))} vs. mes anterior
                </span>
              )
            }
          />
          <Kpi label="Ingresos" value={money(summary.totalIncome)} caption={summary.totalIncome === 0 ? "Regístralos en Resumen" : undefined} />
          <Kpi
            label={summary.saved >= 0 ? "Ahorro" : "Déficit"}
            value={money(Math.abs(summary.saved))}
            tone={summary.saved >= 0 ? "good" : "bad"}
            caption={summary.savingsRate !== null ? `${percent(summary.savingsRate)} de tus ingresos` : undefined}
          />
          <Kpi label="Promedio diario" value={money(summary.dailyAverage)} caption={`${pending} tarjetas por consumir`} />
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Panel>
          <PanelTitle title="Últimos movimientos" action={<SeeAll href="/gastos" />} />
          {recent.data?.expenses.length === 0 && <p className="text-sm text-ink-soft">Aún no registras gastos.</p>}
          <ul className="-mx-3 flex flex-col">
            {recent.data?.expenses.map((expense) => (
              <ExpenseRow key={expense.id} expense={expense} paymentLabel={expense.cardId ? cardNames.get(expense.cardId) : undefined} showDate />
            ))}
          </ul>
        </Panel>

        <Panel>
          <PanelTitle title="Top categorías" subtitle="Este mes" action={<SeeAll href="/analisis" />} />
          <BarList
            emptyText="Sin gastos este mes."
            items={(analytics.data?.byCategory ?? []).slice(0, 5).map((c) => ({
              key: c.category,
              label: c.category,
              value: c.amount,
              icon: <CategoryAvatar category={c.category} className="size-9" />,
            }))}
          />
        </Panel>

        {analytics.data && summary && summary.totalSpent > 0 && (
          <Panel className="lg:col-span-2">
            <PanelTitle title="¿En qué se va tu dinero?" subtitle="Necesidades, gustos y otros gastos" />
            <KindSplitChart byKind={analytics.data.byKind} />
          </Panel>
        )}

        {analytics.data && (
          <Panel className="lg:col-span-2">
            <PanelTitle title="Ingresos vs. gastos" subtitle="Últimos 6 meses" action={<SeeAll href="/resumen" />} />
            <IncomeExpenseChart months={analytics.data.trend} selected={month ?? undefined} />
          </Panel>
        )}

        {overview.data && overview.data.overviews.length === 0 && (
          <Panel className="flex flex-col items-start gap-3 lg:col-span-2">
            <CreditCard className="size-6 text-accent" />
            <h2 className="font-display text-xl">Agrega tus tarjetas</h2>
            <p className="text-sm text-ink-soft">Te recordaremos sus fechas de corte, de pago y el cobro de membresía.</p>
            <Button variant="secondary" onClick={() => openCard()}>
              Agregar tarjeta
            </Button>
          </Panel>
        )}
      </div>
    </>
  );
}
