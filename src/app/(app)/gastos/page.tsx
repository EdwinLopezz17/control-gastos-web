"use client";

import { Plus, ReceiptText, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { useForms } from "@/components/app-shell";
import { ExpenseRow } from "@/components/expense-row";
import { Button, Chip, EmptyState, ErrorNotice, MonthSelector, PageHeader, Panel, Select, Skeleton, TextInput } from "@/components/ui";
import { useApi } from "@/lib/api-client";
import { CASH_LABEL } from "@/lib/catalog";
import { addDays, monthOf } from "@/lib/dates";
import { dayLabel, money } from "@/lib/format";
import { EXPENSE_KIND_LABELS, EXPENSE_KINDS, type Card, type Expense, type ExpenseKind } from "@/lib/types";
import { useToday } from "@/lib/use-today";

function normalize(text: string) {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export default function ExpensesPage() {
  const today = useToday();
  const [selectedMonth, setMonth] = useState<string | null>(null);
  const month = selectedMonth ?? (today ? monthOf(today) : null);
  const [kind, setKind] = useState<ExpenseKind | null>(null);
  const [cardFilter, setCardFilter] = useState("");
  const [query, setQuery] = useState("");
  const { openExpense } = useForms();

  const params = new URLSearchParams({ month: month ?? "" });
  if (kind) params.set("kind", kind);
  if (cardFilter) params.set("cardId", cardFilter);
  const { data, error, isLoading, mutate } = useApi<{ expenses: Expense[] }>(month ? `/api/v1/expenses?${params}` : null);
  const cards = useApi<{ cards: Card[] }>("/api/v1/cards");
  const cardNames = useMemo(() => new Map(cards.data?.cards.map((c) => [c.id, c.alias])), [cards.data]);

  const visible = useMemo(() => {
    const needle = normalize(query.trim());
    const list = data?.expenses ?? [];
    if (!needle) return list;
    return list.filter((e) => normalize(`${e.description} ${e.category} ${e.subcategory}`).includes(needle));
  }, [data, query]);

  const days = useMemo(() => {
    const groups = new Map<string, Expense[]>();
    for (const expense of visible) groups.set(expense.date, [...(groups.get(expense.date) ?? []), expense]);
    return [...groups.entries()].sort(([a], [b]) => b.localeCompare(a));
  }, [visible]);

  const total = visible.reduce((sum, e) => sum + e.amount, 0);
  const yesterday = today ? addDays(today, -1) : "";

  return (
    <>
      <PageHeader
        overline="Tus movimientos"
        title="Gastos"
        action={
          <Button onClick={() => openExpense()}>
            <Plus className="size-4" /> Registrar gasto
          </Button>
        }
      />

      <div className="mb-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {month ? <MonthSelector month={month} onChange={setMonth} /> : <span />}
          <div className="text-right">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft">Total {kind ? EXPENSE_KIND_LABELS[kind].toLowerCase() : "del mes"}</p>
            <p className="font-display text-3xl">{money(total)}</p>
            <p className="text-xs text-ink-soft">{visible.length} movimientos</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Chip selected={kind === null} onClick={() => setKind(null)}>
            Todos
          </Chip>
          {EXPENSE_KINDS.map((k) => (
            <Chip key={k} selected={kind === k} onClick={() => setKind(kind === k ? null : k)}>
              {EXPENSE_KIND_LABELS[k]}
            </Chip>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_240px]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink-soft" />
            <TextInput value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por descripción o categoría" className="pl-11" />
          </div>
          <Select value={cardFilter} onChange={(e) => setCardFilter(e.target.value)} aria-label="Filtrar por medio de pago">
            <option value="">Todos los medios de pago</option>
            <option value="none">{CASH_LABEL}</option>
            {cards.data?.cards.map((card) => (
              <option key={card.id} value={card.id}>
                {card.alias}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {error && <ErrorNotice message="No pudimos cargar tus gastos." onRetry={() => mutate()} />}
      {(isLoading || !month) && !data && <Skeleton className="h-72" />}

      {data && days.length === 0 && (
        <EmptyState
          icon={<ReceiptText className="size-6" />}
          title={query || kind || cardFilter ? "Sin resultados" : "Sin gastos este mes"}
          description={query || kind || cardFilter ? "Prueba con otros filtros." : "Registra tu primer gasto y empieza a ver a dónde va tu dinero."}
          action={!query && !kind && !cardFilter ? <Button onClick={() => openExpense()}>Registrar gasto</Button> : undefined}
        />
      )}

      <div className="flex flex-col gap-4">
        {days.map(([date, items]) => (
          <Panel key={date} className="p-3 sm:p-4">
            <div className="flex items-baseline justify-between px-3 pb-1 pt-1">
              <h2 className="text-sm font-semibold">{dayLabel(date, today ?? "", yesterday)}</h2>
              <span className="text-sm font-semibold tabular-nums text-ink-soft">{money(items.reduce((s, e) => s + e.amount, 0))}</span>
            </div>
            <ul className="flex flex-col">
              {items.map((expense) => (
                <ExpenseRow key={expense.id} expense={expense} paymentLabel={expense.cardId ? cardNames.get(expense.cardId) ?? CASH_LABEL : CASH_LABEL} />
              ))}
            </ul>
          </Panel>
        ))}
      </div>
    </>
  );
}
