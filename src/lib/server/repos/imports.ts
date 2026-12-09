import "server-only";
import type { PoolConnection } from "mysql2/promise";
import { CATALOG_CATEGORIES } from "@/lib/catalog";
import { normalizeKey } from "@/lib/text";
import type { ImportOutcome, ImportResult } from "@/lib/types";
import type { ImportExpense, ImportIncome, ImportRequest } from "@/lib/validation";
import { execute, select, transaction } from "../db";
import { ApiError } from "../http";

const INSERT_CHUNK = 500;
const CUSTOM_CATEGORY_MAX = 30;

type ExpenseKeyFields = Pick<ImportExpense, "date" | "amount" | "category" | "description">;
type IncomeKeyFields = Pick<ImportIncome, "date" | "amount" | "source">;

const cents = (amount: number) => Math.round(amount * 100);
const expenseKey = (expense: ExpenseKeyFields) =>
  [expense.date, cents(expense.amount), normalizeKey(expense.category), normalizeKey(expense.description)].join("|");
const incomeKey = (income: IncomeKeyFields) => [income.date, cents(income.amount), normalizeKey(income.source)].join("|");

function dateRange(rows: { date: string }[]) {
  const dates = rows.map((row) => row.date).sort();
  return [dates[0], dates[dates.length - 1]] as const;
}

// Matching is a multiset: a file with two identical coffees on the same day only skips as many as already exist.
function findDuplicates<T>(rows: T[], existingKeys: string[], keyOf: (row: T) => string) {
  const available = new Map<string, number>();
  for (const key of existingKeys) available.set(key, (available.get(key) ?? 0) + 1);
  const duplicates: number[] = [];
  rows.forEach((row, index) => {
    const key = keyOf(row);
    const remaining = available.get(key) ?? 0;
    if (remaining > 0) {
      available.set(key, remaining - 1);
      duplicates.push(index);
    }
  });
  return duplicates;
}

async function existingExpenseKeys(db: PoolConnection, userId: string, expenses: ImportExpense[]) {
  if (expenses.length === 0) return [];
  const [from, to] = dateRange(expenses);
  const rows = await select<ExpenseKeyFields>(
    `SELECT expense_date AS date, amount, category, description FROM expenses
     WHERE user_id = ? AND deleted_at IS NULL AND expense_date BETWEEN ? AND ?`,
    [userId, from, to],
    db,
  );
  return rows.map(expenseKey);
}

async function existingIncomeKeys(db: PoolConnection, userId: string, incomes: ImportIncome[]) {
  if (incomes.length === 0) return [];
  const [from, to] = dateRange(incomes);
  const rows = await select<IncomeKeyFields>(
    `SELECT income_date AS date, amount, source FROM incomes
     WHERE user_id = ? AND deleted_at IS NULL AND income_date BETWEEN ? AND ?`,
    [userId, from, to],
    db,
  );
  return rows.map(incomeKey);
}

async function assertCardsOwned(db: PoolConnection, userId: string, expenses: ImportExpense[]) {
  const cardIds = [...new Set(expenses.map((expense) => expense.cardId).filter((id): id is string => id !== null))];
  if (cardIds.length === 0) return;
  const rows = await select<{ id: string }>(
    "SELECT id FROM cards WHERE user_id = ? AND deleted_at IS NULL AND id IN (?)",
    [userId, cardIds],
    db,
  );
  if (rows.length !== cardIds.length) throw new ApiError(400, "Alguna de las tarjetas indicadas no existe");
}

async function canonicalizeCategories(db: PoolConnection, userId: string, expenses: ImportExpense[]) {
  const custom = await select<{ name: string }>(
    "SELECT name FROM custom_categories WHERE user_id = ? AND deleted_at IS NULL",
    [userId],
    db,
  );
  const known = new Map([...CATALOG_CATEGORIES, ...custom.map((row) => row.name)].map((name) => [normalizeKey(name), name]));
  const created: string[] = [];
  const issues: { path: string; message: string }[] = [];

  const canonical = expenses.map((expense, index) => {
    const key = normalizeKey(expense.category);
    const existing = known.get(key);
    if (existing) return { ...expense, category: existing };
    if (expense.category.length > CUSTOM_CATEGORY_MAX) {
      issues.push({ path: `expenses.${index}.category`, message: `Una categoría nueva admite máximo ${CUSTOM_CATEGORY_MAX} caracteres` });
      return expense;
    }
    known.set(key, expense.category);
    created.push(expense.category);
    return expense;
  });

  if (issues.length > 0) throw new ApiError(400, "Datos inválidos", issues);
  return { expenses: canonical, created };
}

function chunks<T>(rows: T[]) {
  const result: T[][] = [];
  for (let start = 0; start < rows.length; start += INSERT_CHUNK) result.push(rows.slice(start, start + INSERT_CHUNK));
  return result;
}

async function insertCategories(db: PoolConnection, userId: string, names: string[], now: number) {
  if (names.length === 0) return;
  await execute(
    `INSERT INTO custom_categories (user_id, name, updated_at, deleted_at, server_updated_at) VALUES ?
     ON DUPLICATE KEY UPDATE deleted_at = NULL, updated_at = VALUES(updated_at), server_updated_at = VALUES(server_updated_at)`,
    [names.map((name) => [userId, name, now, null, now])],
    db,
  );
}

async function insertExpenses(db: PoolConnection, userId: string, expenses: ImportExpense[], now: number) {
  for (const chunk of chunks(expenses)) {
    await execute(
      `INSERT INTO expenses (id, user_id, card_id, amount, description, expense_date, kind, category, subcategory,
        created_at, updated_at, server_updated_at) VALUES ?`,
      [
        chunk.map((expense) => [
          crypto.randomUUID(),
          userId,
          expense.cardId,
          expense.amount,
          expense.description,
          expense.date,
          expense.kind,
          expense.category,
          expense.subcategory,
          now,
          now,
          now,
        ]),
      ],
      db,
    );
  }
}

async function insertIncomes(db: PoolConnection, userId: string, incomes: ImportIncome[], now: number) {
  for (const chunk of chunks(incomes)) {
    await execute(
      `INSERT INTO incomes (id, user_id, amount, source, income_date, created_at, updated_at, server_updated_at) VALUES ?`,
      [chunk.map((income) => [crypto.randomUUID(), userId, income.amount, income.source, income.date, now, now, now])],
      db,
    );
  }
}

const withoutIndexes = <T>(rows: T[], skip: number[]) => {
  const skipped = new Set(skip);
  return rows.filter((_, index) => !skipped.has(index));
};

export async function importRecords(userId: string, request: ImportRequest): Promise<ImportResult> {
  return transaction(async (db) => {
    await assertCardsOwned(db, userId, request.expenses);
    const { expenses, created: newCategories } = await canonicalizeCategories(db, userId, request.expenses);
    const expenseDuplicates = findDuplicates(expenses, await existingExpenseKeys(db, userId, expenses), expenseKey);
    const incomeDuplicates = findDuplicates(request.incomes, await existingIncomeKeys(db, userId, request.incomes), incomeKey);
    const newExpenses = withoutIndexes(expenses, expenseDuplicates);
    const newIncomes = withoutIndexes(request.incomes, incomeDuplicates);
    const usedCategories = new Set(newExpenses.map((expense) => normalizeKey(expense.category)));
    const categoriesToCreate = newCategories.filter((name) => usedCategories.has(normalizeKey(name)));

    if (!request.dryRun) {
      const now = Date.now();
      await insertCategories(db, userId, categoriesToCreate, now);
      await insertExpenses(db, userId, newExpenses, now);
      await insertIncomes(db, userId, newIncomes, now);
    }

    const outcome = (received: number, duplicates: number[]): ImportOutcome => ({
      received,
      created: received - duplicates.length,
      duplicates,
    });
    return {
      dryRun: request.dryRun,
      expenses: outcome(expenses.length, expenseDuplicates),
      incomes: outcome(request.incomes.length, incomeDuplicates),
      newCategories: categoriesToCreate,
    };
  });
}
