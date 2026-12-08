import { REST_CATEGORY, UNCATEGORIZED, CASH_LABEL } from "@/lib/catalog";
import { addMonths, daysInMonth, monthOf, weekdayIndex } from "@/lib/dates";
import { EXPENSE_KINDS, type CardTotal, type CategoryTotal, type Expense, type ExpenseKind, type MonthSummary } from "@/lib/types";
import { round2 } from "./overview";

export type MonthTotals = { spent: number; income: number; count: number };

export function buildMonthSummary(month: string, totals?: MonthTotals): MonthSummary {
  const totalSpent = round2(totals?.spent ?? 0);
  const totalIncome = round2(totals?.income ?? 0);
  const daysCounted = daysInMonth(month);
  const saved = round2(totalIncome - totalSpent);
  return {
    month,
    totalSpent,
    totalIncome,
    daysCounted,
    expenseCount: totals?.count ?? 0,
    saved,
    dailyAverage: round2(totalSpent / daysCounted),
    savingsRate: totalIncome > 0 ? saved / totalIncome : null,
  };
}

export function trailingMonths(endMonth: string, count: number, totals: Map<string, MonthTotals>) {
  return Array.from({ length: count }, (_, i) => {
    const month = addMonths(endMonth, i - (count - 1));
    return buildMonthSummary(month, totals.get(month));
  });
}

export function history(currentMonth: string, totals: Map<string, MonthTotals>) {
  const earliest = [...totals.keys()].sort()[0] ?? currentMonth;
  const months: MonthSummary[] = [];
  for (let month = currentMonth; month >= earliest; month = addMonths(month, -1)) {
    months.push(buildMonthSummary(month, totals.get(month)));
  }
  return months;
}

export function byKind(expenses: Expense[]): Record<ExpenseKind, number> {
  const result = Object.fromEntries(EXPENSE_KINDS.map((kind) => [kind, 0])) as Record<ExpenseKind, number>;
  for (const expense of expenses) result[expense.kind] += expense.amount;
  for (const kind of EXPENSE_KINDS) result[kind] = round2(result[kind]);
  return result;
}

function groupTotals(expenses: Expense[], keyOf: (expense: Expense) => string): CategoryTotal[] {
  const map = new Map<string, CategoryTotal>();
  for (const expense of expenses) {
    const key = keyOf(expense);
    const current = map.get(key) ?? { category: key, amount: 0, count: 0 };
    current.amount += expense.amount;
    current.count += 1;
    map.set(key, current);
  }
  return [...map.values()]
    .map((total) => ({ ...total, amount: round2(total.amount) }))
    .sort((a, b) => b.amount - a.amount);
}

export function byCategory(expenses: Expense[], limit: number): CategoryTotal[] {
  const sorted = groupTotals(expenses, (e) => e.category.trim() || UNCATEGORIZED);
  if (sorted.length <= limit) return sorted;
  const rest = sorted.slice(limit - 1);
  return [
    ...sorted.slice(0, limit - 1),
    {
      category: REST_CATEGORY,
      amount: round2(rest.reduce((sum, t) => sum + t.amount, 0)),
      count: rest.reduce((sum, t) => sum + t.count, 0),
    },
  ];
}

export function bySubcategory(expenses: Expense[], limit: number): CategoryTotal[] {
  return groupTotals(
    expenses.filter((e) => e.subcategory.trim()),
    (e) => `${e.category.trim() || UNCATEGORIZED} · ${e.subcategory.trim()}`,
  ).slice(0, limit);
}

export function byCard(expenses: Expense[], aliases: Map<string, string>): CardTotal[] {
  const map = new Map<string, CardTotal>();
  for (const expense of expenses) {
    const cardId = expense.cardId && aliases.has(expense.cardId) ? expense.cardId : null;
    const key = cardId ?? "";
    const current = map.get(key) ?? { cardId, alias: cardId ? aliases.get(cardId)! : CASH_LABEL, amount: 0, count: 0 };
    current.amount += expense.amount;
    current.count += 1;
    map.set(key, current);
  }
  return [...map.values()].map((t) => ({ ...t, amount: round2(t.amount) })).sort((a, b) => b.amount - a.amount);
}

export function daily(month: string, expenses: Expense[]) {
  const totals = new Array<number>(daysInMonth(month)).fill(0);
  for (const expense of expenses) {
    if (monthOf(expense.date) !== month) continue;
    totals[Number(expense.date.slice(8, 10)) - 1] += expense.amount;
  }
  return totals.map(round2);
}

export function byWeekday(expenses: Expense[]) {
  const totals = new Array<number>(7).fill(0);
  for (const expense of expenses) totals[weekdayIndex(expense.date)] += expense.amount;
  return totals.map(round2);
}

export function topDay(dailyTotals: number[]): { day: number; amount: number } | null {
  let bestIndex = -1;
  for (let i = 0; i < dailyTotals.length; i++) {
    if (dailyTotals[i] > 0 && (bestIndex < 0 || dailyTotals[i] > dailyTotals[bestIndex])) bestIndex = i;
  }
  return bestIndex < 0 ? null : { day: bestIndex + 1, amount: dailyTotals[bestIndex] };
}
