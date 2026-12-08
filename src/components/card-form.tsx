"use client";

import { useState } from "react";
import { api, ApiClientError, refreshAll } from "@/lib/api-client";
import type { Card } from "@/lib/types";
import { Modal } from "./modal";
import { useToast } from "./toast";
import { Button, cx, Field, Select, TextInput } from "./ui";

const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

type FormState = {
  alias: string;
  bank: string;
  lastDigits: string;
  creditLimit: string;
  statementDay: string;
  paymentDueDay: string;
  requiresMonthlyUse: boolean;
  reminderDaysBefore: string;
  membershipMonth: string;
  membershipDay: string;
  membershipReminderDays: string;
};

function initialState(card?: Card): FormState {
  return {
    alias: card?.alias ?? "",
    bank: card?.bank ?? "",
    lastDigits: card?.lastDigits ?? "",
    creditLimit: card ? String(card.creditLimit) : "",
    statementDay: card ? String(card.statementDay) : "",
    paymentDueDay: card ? String(card.paymentDueDay) : "",
    requiresMonthlyUse: card?.requiresMonthlyUse ?? true,
    reminderDaysBefore: String(card?.reminderDaysBefore ?? 3),
    membershipMonth: card?.membershipMonth ? String(card.membershipMonth) : "",
    membershipDay: card?.membershipDay ? String(card.membershipDay) : "",
    membershipReminderDays: String(card?.membershipReminderDays ?? 7),
  };
}

const inRange = (value: string, min: number, max: number) => {
  const number = Number(value);
  return value !== "" && Number.isInteger(number) && number >= min && number <= max;
};

export function CardFormModal({ card, open, onClose, onSaved }: { card?: Card; open: boolean; onClose: () => void; onSaved?: (card: Card) => void }) {
  return (
    <Modal open={open} onClose={onClose} title={card ? "Editar tarjeta" : "Nueva tarjeta"}>
      {open && <CardForm key={card?.id ?? "new"} card={card} onDone={onClose} onSaved={onSaved} />}
    </Modal>
  );
}

function CardForm({ card, onDone, onSaved }: { card?: Card; onDone: () => void; onSaved?: (card: Card) => void }) {
  const [form, setForm] = useState(() => initialState(card));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  const update = (patch: Partial<FormState>) => setForm((current) => ({ ...current, ...patch }));

  const hasMembership = form.membershipMonth !== "";
  const valid =
    form.alias.trim() !== "" &&
    inRange(form.statementDay, 1, 31) &&
    inRange(form.paymentDueDay, 1, 31) &&
    inRange(form.reminderDaysBefore, 0, 60) &&
    (!hasMembership || (inRange(form.membershipDay, 1, 31) && inRange(form.membershipReminderDays, 0, 90)));

  async function save() {
    setSaving(true);
    setErrors({});
    const body = {
      alias: form.alias,
      bank: form.bank,
      lastDigits: form.lastDigits,
      creditLimit: Number(form.creditLimit || 0),
      statementDay: Number(form.statementDay),
      paymentDueDay: Number(form.paymentDueDay),
      requiresMonthlyUse: form.requiresMonthlyUse,
      reminderDaysBefore: Number(form.reminderDaysBefore),
      membershipMonth: hasMembership ? Number(form.membershipMonth) : null,
      membershipDay: hasMembership ? Number(form.membershipDay) : null,
      membershipReminderDays: Number(form.membershipReminderDays || 7),
    };
    try {
      const result = card
        ? await api<{ card: Card }>(`/api/v1/cards/${card.id}`, { method: "PUT", body })
        : await api<{ card: Card }>("/api/v1/cards", { method: "POST", body });
      await refreshAll();
      toast({ message: card ? "Tarjeta actualizada" : "Tarjeta agregada" });
      onSaved?.(result.card);
      onDone();
    } catch (error) {
      if (error instanceof ApiClientError) setErrors({ form: error.message, ...error.fieldErrors() });
    } finally {
      setSaving(false);
    }
  }

  const digitsOnly = (value: string, max: number) => value.replace(/\D/g, "").slice(0, max);

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) save();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Alias" error={errors.alias}>
          <TextInput autoFocus maxLength={60} value={form.alias} onChange={(e) => update({ alias: e.target.value })} placeholder="Visa Oro" />
        </Field>
        <Field label="Banco" error={errors.bank}>
          <TextInput maxLength={60} value={form.bank} onChange={(e) => update({ bank: e.target.value })} placeholder="BCP, Interbank…" />
        </Field>
        <Field label="Últimos 4 dígitos" error={errors.lastDigits}>
          <TextInput inputMode="numeric" value={form.lastDigits} onChange={(e) => update({ lastDigits: digitsOnly(e.target.value, 4) })} placeholder="1234" />
        </Field>
        <Field label="Línea de crédito (S/)" error={errors.creditLimit}>
          <TextInput
            inputMode="decimal"
            value={form.creditLimit}
            onChange={(e) => update({ creditLimit: e.target.value.replace(/[^\d.]/g, "") })}
            placeholder="5000"
          />
        </Field>
        <Field label="Día de corte" error={errors.statementDay} hint="1 – 31">
          <TextInput inputMode="numeric" value={form.statementDay} onChange={(e) => update({ statementDay: digitsOnly(e.target.value, 2) })} placeholder="20" />
        </Field>
        <Field label="Día de pago" error={errors.paymentDueDay} hint="1 – 31">
          <TextInput inputMode="numeric" value={form.paymentDueDay} onChange={(e) => update({ paymentDueDay: digitsOnly(e.target.value, 2) })} placeholder="5" />
        </Field>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={form.requiresMonthlyUse}
        onClick={() => update({ requiresMonthlyUse: !form.requiresMonthlyUse })}
        className="flex items-center justify-between gap-4 rounded-2xl border border-outline bg-surface-low px-4 py-3 text-left"
      >
        <span>
          <span className="block text-sm font-semibold">Requiere uso mensual</span>
          <span className="block text-xs text-ink-soft">Te avisamos si no la usas antes del corte</span>
        </span>
        <span className={cx("relative h-7 w-12 shrink-0 rounded-full transition", form.requiresMonthlyUse ? "bg-good" : "bg-outline-strong")}>
          <span className={cx("absolute top-1 size-5 rounded-full bg-white shadow transition-all", form.requiresMonthlyUse ? "left-6" : "left-1")} />
        </span>
      </button>

      <Field label="Avisarme con (días de anticipación)" error={errors.reminderDaysBefore}>
        <TextInput inputMode="numeric" value={form.reminderDaysBefore} onChange={(e) => update({ reminderDaysBefore: digitsOnly(e.target.value, 2) })} />
      </Field>

      <fieldset className="rounded-2xl border border-outline p-4">
        <legend className="px-2 text-xs font-semibold uppercase tracking-[0.12em] text-ink-soft">Membresía anual (opcional)</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Mes">
            <Select value={form.membershipMonth} onChange={(e) => update({ membershipMonth: e.target.value, membershipDay: e.target.value ? form.membershipDay : "" })}>
              <option value="">Sin membresía</option>
              {MONTHS.map((name, index) => (
                <option key={name} value={index + 1}>
                  {name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Día" error={errors.membershipDay}>
            <TextInput
              inputMode="numeric"
              disabled={!hasMembership}
              value={form.membershipDay}
              onChange={(e) => update({ membershipDay: digitsOnly(e.target.value, 2) })}
              placeholder="15"
            />
          </Field>
          <Field label="Aviso (días)" error={errors.membershipReminderDays}>
            <TextInput
              inputMode="numeric"
              disabled={!hasMembership}
              value={form.membershipReminderDays}
              onChange={(e) => update({ membershipReminderDays: digitsOnly(e.target.value, 2) })}
            />
          </Field>
        </div>
      </fieldset>

      {errors.form && <p className="rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">{errors.form}</p>}

      <div className="flex justify-end border-t border-outline pt-4">
        <Button type="submit" loading={saving} disabled={!valid}>
          {card ? "Guardar cambios" : "Agregar tarjeta"}
        </Button>
      </div>
    </form>
  );
}
