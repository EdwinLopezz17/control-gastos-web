"use client";

import { ArrowLeft, Pencil, Plus, ReceiptText, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useState } from "react";
import { useForms } from "@/components/app-shell";
import { CreditCardVisual, FooterValue } from "@/components/card-visual";
import { ExpenseRow } from "@/components/expense-row";
import { Modal } from "@/components/modal";
import { useToast } from "@/components/toast";
import { Button, EmptyState, ErrorNotice, IconButton, Panel, Skeleton } from "@/components/ui";
import { api, refreshAll, useApi } from "@/lib/api-client";
import { monthOf } from "@/lib/dates";
import { membershipDate } from "@/lib/domain/overview";
import { dayMonth, money, monthTitle } from "@/lib/format";
import type { Card, Expense } from "@/lib/types";
import { useToday } from "@/lib/use-today";

function StatTile({ label, value, caption }: { label: string; value: string; caption?: string }) {
  return (
    <div className="rounded-3xl border border-outline bg-surface p-4">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">{label}</p>
      <p className="mt-1 truncate font-display text-2xl">{value}</p>
      {caption && <p className="text-xs text-ink-soft">{caption}</p>}
    </div>
  );
}

export default function CardDetailPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <CardDetail />
    </Suspense>
  );
}

function CardDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { openExpense, openCard } = useForms();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const card = useApi<{ card: Card }>(id ? `/api/v1/cards/${id}` : null, { keepPreviousData: false });
  const expenses = useApi<{ expenses: Expense[] }>(id ? `/api/v1/expenses?cardId=${id}` : null, { keepPreviousData: false });

  const today = useToday();
  const month = today ? monthOf(today) : null;
  const list = expenses.data?.expenses ?? [];
  const spentThisMonth = list.filter((e) => monthOf(e.date) === month).reduce((sum, e) => sum + e.amount, 0);
  const totalSpent = list.reduce((sum, e) => sum + e.amount, 0);

  async function remove() {
    setDeleting(true);
    try {
      await api(`/api/v1/cards/${id}`, { method: "DELETE" });
      await refreshAll();
      toast({ message: "Tarjeta eliminada" });
      router.replace("/tarjetas");
    } finally {
      setDeleting(false);
    }
  }

  if (card.error) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink />
        <ErrorNotice message="No encontramos esta tarjeta." />
      </div>
    );
  }

  const current = card.data?.card;
  const membership = current && today ? membershipDate(current, today) : null;

  return (
    <>
      <div className="mb-6 flex items-center justify-between gap-3">
        <BackLink />
        {current && (
          <div className="flex gap-1">
            <IconButton label="Editar tarjeta" onClick={() => openCard(current)}>
              <Pencil className="size-4" />
            </IconButton>
            <IconButton label="Eliminar tarjeta" onClick={() => setConfirmDelete(true)} className="hover:bg-bad-soft hover:text-bad">
              <Trash2 className="size-4" />
            </IconButton>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          {current ? (
            <CreditCardVisual
              alias={current.alias}
              bank={current.bank}
              lastDigits={current.lastDigits}
              tone={current.requiresMonthlyUse ? "PENDING" : "NEUTRAL"}
              footer={
                <div className="flex items-end gap-6">
                  <FooterValue label="Corte" value={`Día ${current.statementDay}`} />
                  <FooterValue label="Pago" value={`Día ${current.paymentDueDay}`} />
                  <div className="flex-1" />
                  <FooterValue label="Aviso" value={`${current.reminderDaysBefore} días antes`} end />
                </div>
              }
            />
          ) : (
            <Skeleton className="aspect-[1.75]" />
          )}
          {current && month && (
            <div className="grid grid-cols-2 gap-3">
              <StatTile label="Este mes" value={money(spentThisMonth)} caption={monthTitle(month)} />
              <StatTile label="Disponible" value={money(Math.max(current.creditLimit - spentThisMonth, 0))} />
              <StatTile label="Línea de crédito" value={money(current.creditLimit)} />
              <StatTile label="Membresía" value={membership ? dayMonth(membership) : "Sin cobro"} />
              <div className="col-span-2">
                <StatTile label="Total histórico" value={money(totalSpent)} caption={`${list.length} movimientos registrados`} />
              </div>
            </div>
          )}
        </div>

        <Panel>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="font-display text-2xl">Movimientos</h2>
            <Button variant="secondary" onClick={() => openExpense({ cardId: id })}>
              <Plus className="size-4" /> Registrar gasto
            </Button>
          </div>
          {expenses.isLoading && !expenses.data && <Skeleton className="h-40" />}
          {expenses.data && list.length === 0 && (
            <EmptyState
              icon={<ReceiptText className="size-6" />}
              title="Aún no hay movimientos"
              description="Registra un gasto con esta tarjeta y aparecerá aquí."
            />
          )}
          <ul className="-mx-3 flex flex-col">
            {list.map((expense) => (
              <ExpenseRow key={expense.id} expense={expense} showDate />
            ))}
          </ul>
        </Panel>
      </div>

      <Modal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="¿Eliminar tarjeta?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
              Cancelar
            </Button>
            <Button variant="danger" loading={deleting} onClick={remove}>
              Eliminar
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-soft">
          Sus gastos se conservarán en tu historial como pagos sin tarjeta. Esta acción no se puede deshacer.
        </p>
      </Modal>
    </>
  );
}

function BackLink() {
  return (
    <Link href="/tarjetas" className="inline-flex items-center gap-2 text-sm font-medium text-ink-soft hover:text-ink">
      <ArrowLeft className="size-4" /> Mis tarjetas
    </Link>
  );
}
