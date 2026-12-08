"use client";

import { Trash2 } from "lucide-react";
import { api, refreshAll } from "@/lib/api-client";
import { money, shortDate } from "@/lib/format";
import { EXPENSE_KIND_LABELS, type Expense } from "@/lib/types";
import { UNCATEGORIZED } from "@/lib/catalog";
import { useForms } from "./app-shell";
import { CategoryAvatar } from "./category-icon";
import { useToast } from "./toast";
import { cx } from "./ui";

const KIND_DOT = { NECESIDAD: "var(--series-1)", GUSTO: "var(--series-2)", OTRO: "var(--series-3)" } as const;

export function useDeleteExpense() {
  const toast = useToast();
  return async (expense: Expense) => {
    await api(`/api/v1/expenses/${expense.id}`, { method: "DELETE" });
    await refreshAll();
    toast({
      message: "Gasto eliminado",
      actionLabel: "Deshacer",
      onAction: async () => {
        await api(`/api/v1/expenses/${expense.id}/restore`, { method: "POST" });
        await refreshAll();
      },
    });
  };
}

export function ExpenseRow({ expense, paymentLabel, showDate }: { expense: Expense; paymentLabel?: string; showDate?: boolean }) {
  const { openExpense } = useForms();
  const deleteExpense = useDeleteExpense();
  const category = expense.category || UNCATEGORIZED;
  const title = expense.description || expense.subcategory || category;
  const meta = [expense.description ? [category, expense.subcategory].filter(Boolean).join(" · ") : expense.subcategory ? category : null, paymentLabel, showDate ? shortDate(expense.date) : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <li className="group relative">
      <button
        type="button"
        onClick={() => openExpense({ expense })}
        className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition hover:bg-surface-high"
      >
        <CategoryAvatar category={category} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{title}</p>
          <p className="flex items-center gap-1.5 truncate text-xs text-ink-soft">
            <span className="inline-block size-2 shrink-0 rounded-full" style={{ background: KIND_DOT[expense.kind] }} />
            {EXPENSE_KIND_LABELS[expense.kind]}
            {meta && ` · ${meta}`}
          </p>
        </div>
        <span className="shrink-0 text-sm font-semibold tabular-nums">{money(expense.amount)}</span>
        <span className="w-8 shrink-0" />
      </button>
      <button
        type="button"
        aria-label="Eliminar gasto"
        onClick={() => deleteExpense(expense)}
        className={cx(
          "absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-ink-soft transition hover:bg-bad-soft hover:text-bad",
          "md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100",
        )}
      >
        <Trash2 className="size-4" />
      </button>
    </li>
  );
}
