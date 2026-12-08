import "server-only";
import type { Card, CardMonthStatus, CustomCategory, Expense, ExpenseKind, Income } from "@/lib/types";

export type CardRow = {
  id: string;
  alias: string;
  bank: string;
  last_digits: string;
  credit_limit: number;
  statement_day: number;
  payment_due_day: number;
  requires_monthly_use: number;
  reminder_days_before: number;
  membership_month: number | null;
  membership_day: number | null;
  membership_reminder_days: number;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
};

export type ExpenseRow = {
  id: string;
  card_id: string | null;
  amount: number;
  description: string;
  expense_date: string;
  kind: ExpenseKind;
  category: string;
  subcategory: string;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
};

export type IncomeRow = {
  id: string;
  amount: number;
  source: string;
  income_date: string;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
};

export type StatusRow = {
  card_id: string;
  month_key: string;
  marked_as_used: number;
  paid: number;
  updated_at: number;
  deleted_at: number | null;
};

export type CategoryRow = { name: string; updated_at: number; deleted_at: number | null };

const ms = (value: number | string | null) => (value == null ? null : Number(value));

export const toCard = (row: CardRow): Card => ({
  id: row.id,
  alias: row.alias,
  bank: row.bank,
  lastDigits: row.last_digits,
  creditLimit: Number(row.credit_limit),
  statementDay: row.statement_day,
  paymentDueDay: row.payment_due_day,
  requiresMonthlyUse: Boolean(row.requires_monthly_use),
  reminderDaysBefore: row.reminder_days_before,
  membershipMonth: row.membership_month,
  membershipDay: row.membership_day,
  membershipReminderDays: row.membership_reminder_days,
  createdAt: Number(row.created_at),
  updatedAt: Number(row.updated_at),
  deletedAt: ms(row.deleted_at),
});

export const toExpense = (row: ExpenseRow): Expense => ({
  id: row.id,
  cardId: row.card_id,
  amount: Number(row.amount),
  description: row.description,
  date: row.expense_date,
  kind: row.kind,
  category: row.category,
  subcategory: row.subcategory,
  createdAt: Number(row.created_at),
  updatedAt: Number(row.updated_at),
  deletedAt: ms(row.deleted_at),
});

export const toIncome = (row: IncomeRow): Income => ({
  id: row.id,
  amount: Number(row.amount),
  source: row.source,
  date: row.income_date,
  createdAt: Number(row.created_at),
  updatedAt: Number(row.updated_at),
  deletedAt: ms(row.deleted_at),
});

export const toStatus = (row: StatusRow): CardMonthStatus => ({
  cardId: row.card_id,
  month: row.month_key,
  markedAsUsed: Boolean(row.marked_as_used),
  paid: Boolean(row.paid),
  updatedAt: Number(row.updated_at),
  deletedAt: ms(row.deleted_at),
});

export const toCategory = (row: CategoryRow): CustomCategory => ({
  name: row.name,
  updatedAt: Number(row.updated_at),
  deletedAt: ms(row.deleted_at),
});
