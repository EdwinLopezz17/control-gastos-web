import "server-only";
import type { PoolConnection } from "mysql2/promise";
import type { Card, CardMonthStatus, CustomCategory, Expense, Income } from "@/lib/types";
import type { SyncRequest } from "@/lib/validation";
import { execute, select, transaction } from "./db";
import { cardValues, detachCardDependents } from "./repos/cards";
import {
  toCard,
  toCategory,
  toExpense,
  toIncome,
  toStatus,
  type CardRow,
  type CategoryRow,
  type ExpenseRow,
  type IncomeRow,
  type StatusRow,
} from "./repos/mappers";

// Transactions that started before `serverTime` may commit after the pull query runs;
// handing back a slightly earlier cursor makes the next pull pick them up (duplicates are idempotent).
const CURSOR_OVERLAP_MS = 5_000;

type Rejection = { entity: string; id: string; reason: string };

export type SyncResponse = {
  serverTime: number;
  applied: Record<keyof SyncRequest["changes"], number>;
  rejected: Rejection[];
  changes: {
    cards: Card[];
    expenses: Expense[];
    incomes: Income[];
    cardMonthStatuses: CardMonthStatus[];
    customCategories: CustomCategory[];
  };
};

type Existing = { user_id: string; updated_at: number; deleted_at: number | null };

async function lockExisting(db: PoolConnection, table: string, where: string, params: unknown[]) {
  const [row] = await select<Existing>(`SELECT user_id, updated_at, deleted_at FROM ${table} WHERE ${where} FOR UPDATE`, params, db);
  return row ?? null;
}

function isNewer(existing: Existing | null, updatedAt: number) {
  return !existing || Number(existing.updated_at) < updatedAt;
}

async function pushCards(db: PoolConnection, userId: string, cards: SyncRequest["changes"]["cards"], now: number, rejected: Rejection[]) {
  let applied = 0;
  const newlyDeleted: string[] = [];
  for (const card of cards) {
    const existing = await lockExisting(db, "cards", "id = ?", [card.id]);
    if (existing && existing.user_id !== userId) {
      rejected.push({ entity: "cards", id: card.id, reason: "id en uso" });
      continue;
    }
    if (!isNewer(existing, card.updatedAt)) continue;

    if (existing) {
      await execute(
        `UPDATE cards SET alias = ?, bank = ?, last_digits = ?, credit_limit = ?, statement_day = ?, payment_due_day = ?,
           requires_monthly_use = ?, reminder_days_before = ?, membership_month = ?, membership_day = ?,
           membership_reminder_days = ?, updated_at = ?, deleted_at = ?, server_updated_at = ?
         WHERE id = ?`,
        [...cardValues(card), card.updatedAt, card.deletedAt, now, card.id],
        db,
      );
    } else {
      await execute(
        `INSERT INTO cards (id, user_id, alias, bank, last_digits, credit_limit, statement_day, payment_due_day,
           requires_monthly_use, reminder_days_before, membership_month, membership_day, membership_reminder_days,
           created_at, updated_at, deleted_at, server_updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [card.id, userId, ...cardValues(card), card.createdAt ?? card.updatedAt, card.updatedAt, card.deletedAt, now],
        db,
      );
    }
    if (card.deletedAt && existing && existing.deleted_at == null) newlyDeleted.push(card.id);
    applied++;
  }
  return { applied, newlyDeleted };
}

async function ownedCardIds(db: PoolConnection, userId: string) {
  const rows = await select<{ id: string }>("SELECT id FROM cards WHERE user_id = ? AND deleted_at IS NULL", [userId], db);
  return new Set(rows.map((row) => row.id));
}

async function pushExpenses(
  db: PoolConnection,
  userId: string,
  expenses: SyncRequest["changes"]["expenses"],
  cardIds: Set<string>,
  now: number,
  rejected: Rejection[],
) {
  let applied = 0;
  for (const expense of expenses) {
    const existing = await lockExisting(db, "expenses", "id = ?", [expense.id]);
    if (existing && existing.user_id !== userId) {
      rejected.push({ entity: "expenses", id: expense.id, reason: "id en uso" });
      continue;
    }
    if (!isNewer(existing, expense.updatedAt)) continue;
    const cardId = expense.cardId && cardIds.has(expense.cardId) ? expense.cardId : null;
    const values = [cardId, expense.amount, expense.description, expense.date, expense.kind, expense.category, expense.subcategory];
    if (existing) {
      await execute(
        `UPDATE expenses SET card_id = ?, amount = ?, description = ?, expense_date = ?, kind = ?, category = ?, subcategory = ?,
           updated_at = ?, deleted_at = ?, server_updated_at = ?
         WHERE id = ?`,
        [...values, expense.updatedAt, expense.deletedAt, now, expense.id],
        db,
      );
    } else {
      await execute(
        `INSERT INTO expenses (id, user_id, card_id, amount, description, expense_date, kind, category, subcategory,
           created_at, updated_at, deleted_at, server_updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [expense.id, userId, ...values, expense.createdAt ?? expense.updatedAt, expense.updatedAt, expense.deletedAt, now],
        db,
      );
    }
    applied++;
  }
  return applied;
}

async function pushIncomes(db: PoolConnection, userId: string, incomes: SyncRequest["changes"]["incomes"], now: number, rejected: Rejection[]) {
  let applied = 0;
  for (const income of incomes) {
    const existing = await lockExisting(db, "incomes", "id = ?", [income.id]);
    if (existing && existing.user_id !== userId) {
      rejected.push({ entity: "incomes", id: income.id, reason: "id en uso" });
      continue;
    }
    if (!isNewer(existing, income.updatedAt)) continue;
    if (existing) {
      await execute(
        "UPDATE incomes SET amount = ?, source = ?, income_date = ?, updated_at = ?, deleted_at = ?, server_updated_at = ? WHERE id = ?",
        [income.amount, income.source, income.date, income.updatedAt, income.deletedAt, now, income.id],
        db,
      );
    } else {
      await execute(
        `INSERT INTO incomes (id, user_id, amount, source, income_date, created_at, updated_at, deleted_at, server_updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [income.id, userId, income.amount, income.source, income.date, income.createdAt ?? income.updatedAt, income.updatedAt, income.deletedAt, now],
        db,
      );
    }
    applied++;
  }
  return applied;
}

async function pushStatuses(
  db: PoolConnection,
  userId: string,
  statuses: SyncRequest["changes"]["cardMonthStatuses"],
  cardIds: Set<string>,
  now: number,
  rejected: Rejection[],
) {
  let applied = 0;
  for (const status of statuses) {
    const key = `${status.cardId}:${status.month}`;
    if (!cardIds.has(status.cardId)) {
      rejected.push({ entity: "cardMonthStatuses", id: key, reason: "tarjeta inexistente" });
      continue;
    }
    const existing = await lockExisting(db, "card_month_status", "card_id = ? AND month_key = ?", [status.cardId, status.month]);
    if (!isNewer(existing, status.updatedAt)) continue;
    await execute(
      `INSERT INTO card_month_status (user_id, card_id, month_key, marked_as_used, paid, updated_at, deleted_at, server_updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE marked_as_used = ?, paid = ?, updated_at = ?, deleted_at = ?, server_updated_at = ?`,
      [
        userId,
        status.cardId,
        status.month,
        status.markedAsUsed,
        status.paid,
        status.updatedAt,
        status.deletedAt,
        now,
        status.markedAsUsed,
        status.paid,
        status.updatedAt,
        status.deletedAt,
        now,
      ],
      db,
    );
    applied++;
  }
  return applied;
}

async function pushCategories(db: PoolConnection, userId: string, categories: SyncRequest["changes"]["customCategories"], now: number) {
  let applied = 0;
  for (const category of categories) {
    const existing = await lockExisting(db, "custom_categories", "user_id = ? AND name = ?", [userId, category.name]);
    if (!isNewer(existing, category.updatedAt)) continue;
    await execute(
      `INSERT INTO custom_categories (user_id, name, updated_at, deleted_at, server_updated_at) VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE updated_at = ?, deleted_at = ?, server_updated_at = ?`,
      [userId, category.name, category.updatedAt, category.deletedAt, now, category.updatedAt, category.deletedAt, now],
      db,
    );
    applied++;
  }
  return applied;
}

async function pull(userId: string, since: number | null) {
  const filter = since == null ? "user_id = ? AND deleted_at IS NULL" : "user_id = ? AND server_updated_at > ?";
  const params = since == null ? [userId] : [userId, since];
  const [cards, expenses, incomes, statuses, categories] = await Promise.all([
    select<CardRow>(
      `SELECT id, alias, bank, last_digits, credit_limit, statement_day, payment_due_day, requires_monthly_use, reminder_days_before,
         membership_month, membership_day, membership_reminder_days, created_at, updated_at, deleted_at
       FROM cards WHERE ${filter}`,
      params,
    ),
    select<ExpenseRow>(
      `SELECT id, card_id, amount, description, expense_date, kind, category, subcategory, created_at, updated_at, deleted_at
       FROM expenses WHERE ${filter}`,
      params,
    ),
    select<IncomeRow>(`SELECT id, amount, source, income_date, created_at, updated_at, deleted_at FROM incomes WHERE ${filter}`, params),
    select<StatusRow>(
      `SELECT card_id, month_key, marked_as_used, paid, updated_at, deleted_at FROM card_month_status WHERE ${filter}`,
      params,
    ),
    select<CategoryRow>(`SELECT name, updated_at, deleted_at FROM custom_categories WHERE ${filter}`, params),
  ]);
  return {
    cards: cards.map(toCard),
    expenses: expenses.map(toExpense),
    incomes: incomes.map(toIncome),
    cardMonthStatuses: statuses.map(toStatus),
    customCategories: categories.map(toCategory),
  };
}

export async function sync(userId: string, request: SyncRequest): Promise<SyncResponse> {
  const now = Date.now();
  const rejected: Rejection[] = [];
  const { changes } = request;

  const applied = await transaction(async (db) => {
    const cards = await pushCards(db, userId, changes.cards, now, rejected);
    const cardIds = await ownedCardIds(db, userId);
    const counts = {
      cards: cards.applied,
      expenses: await pushExpenses(db, userId, changes.expenses, cardIds, now, rejected),
      incomes: await pushIncomes(db, userId, changes.incomes, now, rejected),
      cardMonthStatuses: await pushStatuses(db, userId, changes.cardMonthStatuses, cardIds, now, rejected),
      customCategories: await pushCategories(db, userId, changes.customCategories, now),
    };
    for (const cardId of cards.newlyDeleted) await detachCardDependents(userId, cardId, now, db);
    return counts;
  });

  return {
    serverTime: now - CURSOR_OVERLAP_MS,
    applied,
    rejected,
    changes: await pull(userId, request.lastSyncAt),
  };
}
