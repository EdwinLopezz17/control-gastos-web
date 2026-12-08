import "server-only";
import type { IncomeInput } from "@/lib/validation";
import { execute, select } from "../db";
import { ApiError, notFound } from "../http";
import { toIncome, type IncomeRow } from "./mappers";

const COLUMNS = "id, amount, source, income_date, created_at, updated_at, deleted_at";

export async function listIncomes(userId: string, filter: { from?: string; to?: string } = {}) {
  const where = ["user_id = ?", "deleted_at IS NULL"];
  const params: unknown[] = [userId];
  if (filter.from) {
    where.push("income_date >= ?");
    params.push(filter.from);
  }
  if (filter.to) {
    where.push("income_date <= ?");
    params.push(filter.to);
  }
  const rows = await select<IncomeRow>(
    `SELECT ${COLUMNS} FROM incomes WHERE ${where.join(" AND ")} ORDER BY income_date DESC, created_at DESC`,
    params,
  );
  return rows.map(toIncome);
}

export async function getIncome(userId: string, id: string) {
  const [row] = await select<IncomeRow>(
    `SELECT ${COLUMNS} FROM incomes WHERE user_id = ? AND id = ? AND deleted_at IS NULL`,
    [userId, id],
  );
  if (!row) throw notFound("Ingreso");
  return toIncome(row);
}

export async function createIncome(userId: string, input: IncomeInput) {
  const id = input.id ?? crypto.randomUUID();
  const now = Date.now();
  try {
    await execute(
      `INSERT INTO incomes (id, user_id, amount, source, income_date, created_at, updated_at, server_updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, userId, input.amount, input.source, input.date, now, now, now],
    );
  } catch (error) {
    if ((error as { code?: string }).code === "ER_DUP_ENTRY") throw new ApiError(409, "Ya existe un ingreso con ese id");
    throw error;
  }
  return getIncome(userId, id);
}

export async function updateIncome(userId: string, id: string, input: IncomeInput) {
  const now = Date.now();
  const result = await execute(
    `UPDATE incomes SET amount = ?, source = ?, income_date = ?, updated_at = ?, server_updated_at = ?
     WHERE user_id = ? AND id = ? AND deleted_at IS NULL`,
    [input.amount, input.source, input.date, now, now, userId, id],
  );
  if (result.affectedRows === 0) throw notFound("Ingreso");
  return getIncome(userId, id);
}

export async function deleteIncome(userId: string, id: string) {
  const now = Date.now();
  const result = await execute(
    "UPDATE incomes SET deleted_at = ?, updated_at = ?, server_updated_at = ? WHERE user_id = ? AND id = ? AND deleted_at IS NULL",
    [now, now, now, userId, id],
  );
  if (result.affectedRows === 0) throw notFound("Ingreso");
}

export async function restoreIncome(userId: string, id: string) {
  const now = Date.now();
  const result = await execute(
    "UPDATE incomes SET deleted_at = NULL, updated_at = ?, server_updated_at = ? WHERE user_id = ? AND id = ? AND deleted_at IS NOT NULL",
    [now, now, userId, id],
  );
  if (result.affectedRows === 0) throw notFound("Ingreso");
  return getIncome(userId, id);
}

export async function monthlyIncomeTotals(userId: string) {
  return select<{ month: string; income: number }>(
    `SELECT DATE_FORMAT(income_date, '%Y-%m') AS month, SUM(amount) AS income
     FROM incomes WHERE user_id = ? AND deleted_at IS NULL GROUP BY month`,
    [userId],
  );
}
