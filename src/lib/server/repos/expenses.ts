import "server-only";
import type { ExpenseKind } from "@/lib/types";
import type { ExpenseInput } from "@/lib/validation";
import { execute, select } from "../db";
import { ApiError, notFound } from "../http";
import { assertCardOwned } from "./cards";
import { toExpense, type ExpenseRow } from "./mappers";

const COLUMNS = "id, card_id, amount, description, expense_date, kind, category, subcategory, created_at, updated_at, deleted_at";

export type ExpenseFilter = { from?: string; to?: string; kind?: ExpenseKind; cardId?: string | null; limit?: number };

export async function listExpenses(userId: string, filter: ExpenseFilter = {}) {
  const where = ["user_id = ?", "deleted_at IS NULL"];
  const params: unknown[] = [userId];
  if (filter.from) {
    where.push("expense_date >= ?");
    params.push(filter.from);
  }
  if (filter.to) {
    where.push("expense_date <= ?");
    params.push(filter.to);
  }
  if (filter.kind) {
    where.push("kind = ?");
    params.push(filter.kind);
  }
  if (filter.cardId === null) {
    where.push("card_id IS NULL");
  } else if (filter.cardId) {
    where.push("card_id = ?");
    params.push(filter.cardId);
  }
  const limit = filter.limit ? `LIMIT ${Math.min(Math.max(1, Math.trunc(filter.limit)), 5000)}` : "";
  const rows = await select<ExpenseRow>(
    `SELECT ${COLUMNS} FROM expenses WHERE ${where.join(" AND ")} ORDER BY expense_date DESC, created_at DESC ${limit}`,
    params,
  );
  return rows.map(toExpense);
}

export async function getExpense(userId: string, id: string) {
  const [row] = await select<ExpenseRow>(
    `SELECT ${COLUMNS} FROM expenses WHERE user_id = ? AND id = ? AND deleted_at IS NULL`,
    [userId, id],
  );
  if (!row) throw notFound("Gasto");
  return toExpense(row);
}

export async function createExpense(userId: string, input: ExpenseInput) {
  await assertCardOwned(userId, input.cardId);
  const id = input.id ?? crypto.randomUUID();
  const now = Date.now();
  try {
    await execute(
      `INSERT INTO expenses (id, user_id, card_id, amount, description, expense_date, kind, category, subcategory,
        created_at, updated_at, server_updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, userId, input.cardId, input.amount, input.description, input.date, input.kind, input.category, input.subcategory, now, now, now],
    );
  } catch (error) {
    if ((error as { code?: string }).code === "ER_DUP_ENTRY") throw new ApiError(409, "Ya existe un gasto con ese id");
    throw error;
  }
  return getExpense(userId, id);
}

export async function updateExpense(userId: string, id: string, input: ExpenseInput) {
  await assertCardOwned(userId, input.cardId);
  const now = Date.now();
  const result = await execute(
    `UPDATE expenses SET card_id = ?, amount = ?, description = ?, expense_date = ?, kind = ?, category = ?, subcategory = ?,
       updated_at = ?, server_updated_at = ?
     WHERE user_id = ? AND id = ? AND deleted_at IS NULL`,
    [input.cardId, input.amount, input.description, input.date, input.kind, input.category, input.subcategory, now, now, userId, id],
  );
  if (result.affectedRows === 0) throw notFound("Gasto");
  return getExpense(userId, id);
}

export async function deleteExpense(userId: string, id: string) {
  const now = Date.now();
  const result = await execute(
    "UPDATE expenses SET deleted_at = ?, updated_at = ?, server_updated_at = ? WHERE user_id = ? AND id = ? AND deleted_at IS NULL",
    [now, now, now, userId, id],
  );
  if (result.affectedRows === 0) throw notFound("Gasto");
}

export async function restoreExpense(userId: string, id: string) {
  const now = Date.now();
  const result = await execute(
    "UPDATE expenses SET deleted_at = NULL, updated_at = ?, server_updated_at = ? WHERE user_id = ? AND id = ? AND deleted_at IS NOT NULL",
    [now, now, userId, id],
  );
  if (result.affectedRows === 0) throw notFound("Gasto");
  return getExpense(userId, id);
}

export async function monthlyExpenseTotals(userId: string) {
  return select<{ month: string; spent: number; count: number }>(
    `SELECT DATE_FORMAT(expense_date, '%Y-%m') AS month, SUM(amount) AS spent, COUNT(*) AS count
     FROM expenses WHERE user_id = ? AND deleted_at IS NULL GROUP BY month`,
    [userId],
  );
}
