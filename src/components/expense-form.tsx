"use client";

import { Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { CASH_LABEL, EXPENSE_CATALOG } from "@/lib/catalog";
import { localToday } from "@/lib/dates";
import { api, ApiClientError, refreshAll, useApi } from "@/lib/api-client";
import { EXPENSE_KIND_LABELS, EXPENSE_KINDS, type Card, type Expense, type ExpenseKind } from "@/lib/types";
import { CategoryIcon } from "./category-icon";
import { Modal } from "./modal";
import { useToast } from "./toast";
import { Button, Chip, cx, Field, Select, TextInput } from "./ui";

type CategoriesResponse = { catalog: Record<string, string[]>; custom: string[] };

export type ExpenseDraft = { expense?: Expense; cardId?: string | null };

type FormState = {
  amount: string;
  kind: ExpenseKind;
  category: string;
  subcategory: string;
  description: string;
  date: string;
  cardId: string;
};

function initialState(draft: ExpenseDraft): FormState {
  const expense = draft.expense;
  return {
    amount: expense ? String(expense.amount) : "",
    kind: expense?.kind ?? "NECESIDAD",
    category: expense?.category ?? "",
    subcategory: expense?.subcategory ?? "",
    description: expense?.description ?? "",
    date: expense?.date ?? localToday(),
    cardId: expense?.cardId ?? draft.cardId ?? "",
  };
}

export function ExpenseFormModal({ draft, onClose }: { draft: ExpenseDraft | null; onClose: () => void }) {
  return (
    <Modal open={draft !== null} onClose={onClose} title={draft?.expense ? "Editar gasto" : "Registrar gasto"}>
      {draft && <ExpenseForm key={draft.expense?.id ?? "new"} draft={draft} onDone={onClose} />}
    </Modal>
  );
}

function ExpenseForm({ draft, onDone }: { draft: ExpenseDraft; onDone: () => void }) {
  const [form, setForm] = useState(() => initialState(draft));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [newCategory, setNewCategory] = useState<string | null>(null);
  const [categoryError, setCategoryError] = useState<string>();
  const toast = useToast();
  const cards = useApi<{ cards: Card[] }>("/api/v1/cards");
  const categories = useApi<CategoriesResponse>("/api/v1/categories");
  const editing = draft.expense;

  const custom = categories.data?.custom ?? [];
  const subcategories = EXPENSE_CATALOG[form.category] ?? [];
  const knownCategories = [...Object.keys(EXPENSE_CATALOG), ...custom];
  const orphanCategory = form.category.trim() && !knownCategories.includes(form.category) ? [form.category] : [];
  const update = (patch: Partial<FormState>) => setForm((current) => ({ ...current, ...patch }));

  async function save() {
    setSaving(true);
    setErrors({});
    const body = {
      amount: Number(form.amount.replace(",", ".")),
      kind: form.kind,
      category: form.category,
      subcategory: form.subcategory,
      description: form.description,
      date: form.date,
      cardId: form.cardId || null,
    };
    try {
      if (editing) await api(`/api/v1/expenses/${editing.id}`, { method: "PUT", body });
      else await api("/api/v1/expenses", { method: "POST", body });
      await refreshAll();
      toast({ message: editing ? "Gasto actualizado" : "Gasto registrado" });
      onDone();
    } catch (error) {
      if (error instanceof ApiClientError) setErrors({ form: error.message, ...error.fieldErrors() });
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!editing) return;
    setSaving(true);
    try {
      await api(`/api/v1/expenses/${editing.id}`, { method: "DELETE" });
      await refreshAll();
      onDone();
      toast({
        message: "Gasto eliminado",
        actionLabel: "Deshacer",
        onAction: async () => {
          await api(`/api/v1/expenses/${editing.id}/restore`, { method: "POST" });
          await refreshAll();
        },
      });
    } finally {
      setSaving(false);
    }
  }

  async function addCategory() {
    const name = newCategory?.trim() ?? "";
    try {
      await api("/api/v1/categories", { method: "POST", body: { name } });
      await categories.mutate();
      update({ category: name, subcategory: "" });
      setNewCategory(null);
      setCategoryError(undefined);
    } catch (error) {
      if (error instanceof ApiClientError) setCategoryError(error.fieldErrors().name ?? error.message);
    }
  }

  async function removeCategory(name: string) {
    await api(`/api/v1/categories/${encodeURIComponent(name)}`, { method: "DELETE" });
    await categories.mutate();
    if (form.category === name) update({ category: "", subcategory: "" });
  }

  const amountValid = Number(form.amount.replace(",", ".")) > 0;
  const valid = amountValid && form.category.trim() !== "" && form.date !== "";

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) save();
      }}
    >
      <Field label="Monto" error={errors.amount}>
        <div className="relative">
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-display text-2xl text-ink-soft">S/</span>
          <input
            autoFocus
            inputMode="decimal"
            value={form.amount}
            onChange={(event) => update({ amount: event.target.value.replace(/[^\d.,]/g, "") })}
            placeholder="0.00"
            className="h-16 w-full rounded-2xl border border-outline bg-surface-low pl-14 pr-4 font-display text-3xl outline-none focus:border-accent focus:ring-2 focus:ring-accent/25"
            aria-label="Monto"
          />
        </div>
      </Field>

      <Field label="Tipo de gasto">
        <div className="flex flex-wrap gap-2">
          {EXPENSE_KINDS.map((kind) => (
            <Chip key={kind} selected={form.kind === kind} onClick={() => update({ kind })}>
              {EXPENSE_KIND_LABELS[kind]}
            </Chip>
          ))}
        </div>
      </Field>

      <Field label="Categoría" error={errors.category}>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {[...knownCategories, ...orphanCategory].map((category) => {
            const selected = form.category === category;
            const isCustom = custom.includes(category);
            return (
              <div key={category} className="relative">
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => update(selected ? {} : { category, subcategory: "" })}
                  className={cx(
                    "flex h-20 w-full flex-col items-center justify-center gap-1.5 rounded-2xl border px-1 text-xs font-medium transition",
                    selected ? "border-primary bg-primary text-on-primary" : "border-outline bg-surface-low hover:bg-surface-high",
                  )}
                >
                  <CategoryIcon category={category} className="size-5" />
                  <span className="line-clamp-1 break-all">{category}</span>
                </button>
                {isCustom && (
                  <button
                    type="button"
                    onClick={() => removeCategory(category)}
                    aria-label={`Eliminar categoría ${category}`}
                    className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-bad text-white"
                  >
                    <X className="size-3" />
                  </button>
                )}
              </div>
            );
          })}
          <button
            type="button"
            onClick={() => setNewCategory("")}
            className="flex h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-outline-strong text-xs font-medium text-ink-soft hover:bg-surface-high"
          >
            <Plus className="size-5" aria-hidden />
            Nueva
          </button>
        </div>
        {newCategory !== null && (
          <div className="mt-2 flex gap-2">
            <TextInput
              autoFocus
              maxLength={30}
              value={newCategory}
              onChange={(event) => setNewCategory(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addCategory();
                }
              }}
              placeholder="Nombre de la categoría"
            />
            <Button type="button" variant="secondary" onClick={addCategory} disabled={!newCategory.trim()}>
              Agregar
            </Button>
          </div>
        )}
        {categoryError && <span className="text-xs text-bad">{categoryError}</span>}
      </Field>

      <div className="flex flex-col gap-2">
        <span className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-soft">Subcategoría</span>
        {subcategories.length > 0 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Subcategorías sugeridas">
            {subcategories.map((subcategory) => (
              <Chip
                key={subcategory}
                selected={form.subcategory === subcategory}
                onClick={() => update({ subcategory: form.subcategory === subcategory ? "" : subcategory })}
              >
                {subcategory}
              </Chip>
            ))}
          </div>
        )}
        <TextInput
          maxLength={60}
          value={form.subcategory}
          onChange={(event) => update({ subcategory: event.target.value })}
          placeholder={subcategories.length > 0 ? "Otra subcategoría (opcional)" : "Escribe una subcategoría (opcional)"}
          aria-label={subcategories.length > 0 ? "Otra subcategoría" : "Subcategoría"}
        />
        {errors.subcategory && <span className="text-xs text-bad">{errors.subcategory}</span>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Fecha" error={errors.date}>
          <TextInput type="date" value={form.date} max="2100-12-31" onChange={(event) => update({ date: event.target.value })} />
        </Field>
        <Field label="Medio de pago" error={errors.cardId}>
          <Select value={form.cardId} onChange={(event) => update({ cardId: event.target.value })}>
            <option value="">{CASH_LABEL}</option>
            {cards.data?.cards.map((card) => (
              <option key={card.id} value={card.id}>
                {card.alias}
                {card.lastDigits ? ` ·· ${card.lastDigits}` : ""}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <Field label="Descripción (opcional)" error={errors.description}>
        <TextInput maxLength={255} value={form.description} onChange={(event) => update({ description: event.target.value })} placeholder="¿En qué gastaste?" />
      </Field>

      {errors.form && <p className="rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">{errors.form}</p>}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline pt-4">
        {editing ? (
          <Button type="button" variant="danger" onClick={remove} disabled={saving}>
            <Trash2 className="size-4" /> Eliminar
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" loading={saving} disabled={!valid}>
          {editing ? "Guardar cambios" : "Registrar gasto"}
        </Button>
      </div>
    </form>
  );
}
