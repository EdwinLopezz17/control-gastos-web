import { daysBetween, monthOf } from "@/lib/dates";
import type { Card, CardAlert, CardMonthStatus, CardOverview, CardTone, Expense } from "@/lib/types";
import { nextAnnualOccurrence, nextOccurrence } from "./schedule";

const URGENT_THRESHOLD_DAYS = 3;

export function membershipDate(card: Card, today: string) {
  if (card.membershipMonth == null || card.membershipDay == null) return null;
  return nextAnnualOccurrence(card.membershipMonth, card.membershipDay, today);
}

function toneOf(card: Card, used: boolean, daysToStatement: number): CardTone {
  if (used) return "CONSUMED";
  if (!card.requiresMonthlyUse) return "NEUTRAL";
  if (daysToStatement <= Math.max(URGENT_THRESHOLD_DAYS, card.reminderDaysBefore)) return "URGENT";
  return "PENDING";
}

export function buildCardOverviews(
  cards: Card[],
  monthExpenses: Expense[],
  statuses: CardMonthStatus[],
  today: string,
): CardOverview[] {
  const month = monthOf(today);
  const spentByCard = new Map<string, number>();
  for (const expense of monthExpenses) {
    if (!expense.cardId || monthOf(expense.date) !== month) continue;
    spentByCard.set(expense.cardId, (spentByCard.get(expense.cardId) ?? 0) + expense.amount);
  }
  const statusByCard = new Map(statuses.filter((s) => s.month === month).map((s) => [s.cardId, s]));

  return cards.map((card) => {
    const status = statusByCard.get(card.id);
    const markedAsUsed = status?.markedAsUsed ?? false;
    const spentThisMonth = round2(spentByCard.get(card.id) ?? 0);
    const nextStatementDate = nextOccurrence(card.statementDay, today);
    const nextPaymentDate = nextOccurrence(card.paymentDueDay, today);
    const daysToStatement = daysBetween(today, nextStatementDate);
    return {
      card,
      status: { markedAsUsed, paid: status?.paid ?? false },
      spentThisMonth,
      availableCredit: round2(card.creditLimit - spentThisMonth),
      nextStatementDate,
      nextPaymentDate,
      nextMembershipDate: membershipDate(card, today),
      daysToStatement,
      daysToPayment: daysBetween(today, nextPaymentDate),
      tone: toneOf(card, markedAsUsed, daysToStatement),
    };
  });
}

export function buildAlerts(overviews: CardOverview[], today: string): CardAlert[] {
  return overviews.flatMap(({ card, status, nextStatementDate, nextPaymentDate, nextMembershipDate, daysToStatement, daysToPayment }) => {
    const alerts: CardAlert[] = [];
    const base = { cardId: card.id, cardAlias: card.alias };
    if (card.requiresMonthlyUse && !status.markedAsUsed && daysToStatement <= card.reminderDaysBefore) {
      alerts.push({ ...base, type: "PENDING_USAGE", date: nextStatementDate, daysLeft: daysToStatement });
    }
    if (!status.paid && daysToPayment <= card.reminderDaysBefore) {
      alerts.push({ ...base, type: "PAYMENT_DUE", date: nextPaymentDate, daysLeft: daysToPayment });
    }
    if (nextMembershipDate) {
      const daysLeft = daysBetween(today, nextMembershipDate);
      if (daysLeft <= card.membershipReminderDays) {
        alerts.push({ ...base, type: "MEMBERSHIP_FEE", date: nextMembershipDate, daysLeft });
      }
    }
    return alerts;
  });
}

export function round2(value: number) {
  return Math.round(value * 100) / 100;
}
