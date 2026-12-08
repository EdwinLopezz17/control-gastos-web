import "server-only";
import {
  buildMonthSummary,
  byCard,
  byCategory,
  byKind,
  bySubcategory,
  byWeekday,
  daily,
  history,
  topDay,
  trailingMonths,
  type MonthTotals,
} from "@/lib/domain/analytics";
import { buildAlerts, buildCardOverviews } from "@/lib/domain/overview";
import { addMonths, firstDayOf, lastDayOf, monthOf } from "@/lib/dates";
import type { AnalyticsResponse, CardsOverviewResponse, SummaryResponse } from "@/lib/types";
import { listCards, listStatuses } from "./repos/cards";
import { listExpenses, monthlyExpenseTotals } from "./repos/expenses";
import { listIncomes, monthlyIncomeTotals } from "./repos/incomes";

const CATEGORY_LIMIT = 6;
const SUBCATEGORY_LIMIT = 6;
const TREND_MONTHS = 6;
const LARGEST_LIMIT = 5;

async function monthTotals(userId: string) {
  const [expenses, incomes] = await Promise.all([monthlyExpenseTotals(userId), monthlyIncomeTotals(userId)]);
  const totals = new Map<string, MonthTotals>();
  for (const row of expenses) totals.set(row.month, { spent: Number(row.spent), income: 0, count: Number(row.count) });
  for (const row of incomes) {
    const current = totals.get(row.month) ?? { spent: 0, income: 0, count: 0 };
    totals.set(row.month, { ...current, income: Number(row.income) });
  }
  return totals;
}

export async function cardsOverview(userId: string, today: string): Promise<CardsOverviewResponse> {
  const month = monthOf(today);
  const [cards, expenses, statuses] = await Promise.all([
    listCards(userId),
    listExpenses(userId, { from: firstDayOf(month), to: lastDayOf(month) }),
    listStatuses(userId, month),
  ]);
  const overviews = buildCardOverviews(cards, expenses, statuses, today);
  return { month, today, overviews, alerts: buildAlerts(overviews, today) };
}

export async function summary(userId: string, month: string, currentMonth: string): Promise<SummaryResponse> {
  const [totals, incomes] = await Promise.all([
    monthTotals(userId),
    listIncomes(userId, { from: firstDayOf(month), to: lastDayOf(month) }),
  ]);
  return {
    month,
    summary: buildMonthSummary(month, totals.get(month)),
    incomes,
    history: history(currentMonth > month ? currentMonth : month, totals),
  };
}

export async function analytics(userId: string, month: string): Promise<AnalyticsResponse> {
  const [totals, expenses, cards] = await Promise.all([
    monthTotals(userId),
    listExpenses(userId, { from: firstDayOf(month), to: lastDayOf(month) }),
    listCards(userId),
  ]);
  const dailyTotals = daily(month, expenses);
  const previousMonth = addMonths(month, -1);
  return {
    month,
    summary: buildMonthSummary(month, totals.get(month)),
    previous: buildMonthSummary(previousMonth, totals.get(previousMonth)),
    byKind: byKind(expenses),
    byCategory: byCategory(expenses, CATEGORY_LIMIT),
    bySubcategory: bySubcategory(expenses, SUBCATEGORY_LIMIT),
    byCard: byCard(expenses, new Map(cards.map((card) => [card.id, card.alias]))),
    byWeekday: byWeekday(expenses),
    daily: dailyTotals,
    topDay: topDay(dailyTotals),
    largest: [...expenses].sort((a, b) => b.amount - a.amount).slice(0, LARGEST_LIMIT),
    trend: trailingMonths(month, TREND_MONTHS, totals),
  };
}
