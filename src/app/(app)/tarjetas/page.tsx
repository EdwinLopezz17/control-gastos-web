"use client";

import { CreditCard, Plus } from "lucide-react";
import { useForms } from "@/components/app-shell";
import { AlertsList, CardTile } from "@/components/card-visual";
import { Button, EmptyState, ErrorNotice, PageHeader, Skeleton } from "@/components/ui";
import { api, useApi } from "@/lib/api-client";
import { monthTitle, relativeDays } from "@/lib/format";
import type { CardOverview, CardsOverviewResponse } from "@/lib/types";
import { useToday } from "@/lib/use-today";

function sections(overviews: CardOverview[]) {
  const byAlias = (a: CardOverview, b: CardOverview) => a.card.alias.localeCompare(b.card.alias, "es");
  return {
    pending: overviews.filter((o) => !o.status.markedAsUsed && o.card.requiresMonthlyUse).sort((a, b) => a.daysToStatement - b.daysToStatement),
    consumed: overviews.filter((o) => o.status.markedAsUsed).sort(byAlias),
    optional: overviews.filter((o) => !o.status.markedAsUsed && !o.card.requiresMonthlyUse).sort(byAlias),
  };
}

function Section({ title, subtitle, dot, children, count }: { title: string; subtitle: string; dot: string; count: number; children: React.ReactNode }) {
  if (count === 0) return null;
  return (
    <section className="mb-10">
      <div className="mb-4 flex items-center gap-3">
        <span className="size-2.5 rounded-full" style={{ background: dot }} />
        <div>
          <h2 className="font-display text-xl">
            {title} <span className="text-sm text-ink-soft">({count})</span>
          </h2>
          <p className="text-sm text-ink-soft">{subtitle}</p>
        </div>
      </div>
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{children}</div>
    </section>
  );
}

export default function CardsPage() {
  const today = useToday();
  const { data, error, isLoading, mutate } = useApi<CardsOverviewResponse>(today ? `/api/v1/cards/overview?today=${today}` : null);
  const { openCard } = useForms();

  async function toggle(overview: CardOverview, field: "markedAsUsed" | "paid") {
    const value = !overview.status[field];
    await mutate(
      async (current) => {
        await api(`/api/v1/cards/${overview.card.id}/status`, { method: "PUT", body: { month: current?.month, [field]: value } });
        return undefined;
      },
      {
        optimisticData: (current) => ({
          ...current!,
          overviews: current!.overviews.map((o) =>
            o.card.id === overview.card.id
              ? { ...o, status: { ...o.status, [field]: value }, tone: field === "markedAsUsed" ? (value ? "CONSUMED" : o.card.requiresMonthlyUse ? "PENDING" : "NEUTRAL") : o.tone }
              : o,
          ),
        }),
        populateCache: false,
        revalidate: true,
      },
    );
  }

  const groups = data ? sections(data.overviews) : null;
  const nextPending = groups?.pending[0];

  return (
    <>
      <PageHeader
        overline={data ? monthTitle(data.month) : "Este mes"}
        title="Mis tarjetas"
        action={
          <Button onClick={() => openCard()}>
            <Plus className="size-4" /> Nueva tarjeta
          </Button>
        }
      />

      {groups && data!.overviews.length > 0 && (
        <p className={`-mt-4 mb-6 text-sm font-medium ${nextPending ? "text-bad" : "text-good"}`}>
          {nextPending
            ? `${groups.pending.length} por consumir · ${nextPending.card.alias} corta ${relativeDays(nextPending.daysToStatement)}`
            : "Todas tus tarjetas están al día"}
        </p>
      )}

      {error && <ErrorNotice message="No pudimos cargar tus tarjetas." onRetry={() => mutate()} />}

      {(isLoading || !today) && !data && (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-64" />
          ))}
        </div>
      )}

      {data && data.overviews.length === 0 && (
        <EmptyState
          icon={<CreditCard className="size-6" />}
          title="Tu cartera está vacía"
          description="Agrega tus tarjetas para recordar sus fechas de corte y pago, y no olvidar usarlas cada mes."
          action={<Button onClick={() => openCard()}>Agregar mi primera tarjeta</Button>}
        />
      )}

      {data && data.alerts.length > 0 && (
        <div className="mb-8">
          <AlertsList alerts={data.alerts} />
        </div>
      )}

      {groups && (
        <>
          <Section title="Por consumir" subtitle="Úsalas antes de su fecha de corte" dot="var(--bad)" count={groups.pending.length}>
            {groups.pending.map((o) => (
              <CardTile key={o.card.id} overview={o} today={data!.today} onToggleUsed={() => toggle(o, "markedAsUsed")} onTogglePaid={() => toggle(o, "paid")} />
            ))}
          </Section>
          <Section title="Consumidas" subtitle="Ya tienen movimiento este mes" dot="var(--good)" count={groups.consumed.length}>
            {groups.consumed.map((o) => (
              <CardTile key={o.card.id} overview={o} today={data!.today} onToggleUsed={() => toggle(o, "markedAsUsed")} onTogglePaid={() => toggle(o, "paid")} />
            ))}
          </Section>
          <Section title="Sin consumo obligatorio" subtitle="No necesitan movimiento mensual" dot="#22324f" count={groups.optional.length}>
            {groups.optional.map((o) => (
              <CardTile key={o.card.id} overview={o} today={data!.today} onToggleUsed={() => toggle(o, "markedAsUsed")} onTogglePaid={() => toggle(o, "paid")} />
            ))}
          </Section>
        </>
      )}
    </>
  );
}
