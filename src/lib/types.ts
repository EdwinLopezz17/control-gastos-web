export const EXPENSE_KINDS = ["NECESIDAD", "GUSTO", "OTRO"] as const;
export type ExpenseKind = (typeof EXPENSE_KINDS)[number];

export const EXPENSE_KIND_LABELS: Record<ExpenseKind, string> = {
  NECESIDAD: "Necesidad",
  GUSTO: "Gusto",
  OTRO: "Otro",
};

export type SyncMeta = {
  updatedAt: number;
  deletedAt: number | null;
};

export type Card = SyncMeta & {
  id: string;
  alias: string;
  bank: string;
  lastDigits: string;
  creditLimit: number;
  statementDay: number;
  paymentDueDay: number;
  requiresMonthlyUse: boolean;
  reminderDaysBefore: number;
  membershipMonth: number | null;
  membershipDay: number | null;
  membershipReminderDays: number;
  createdAt: number;
};

export type Expense = SyncMeta & {
  id: string;
  cardId: string | null;
  amount: number;
  description: string;
  date: string;
  kind: ExpenseKind;
  category: string;
  subcategory: string;
  createdAt: number;
};

export type Income = SyncMeta & {
  id: string;
  amount: number;
  source: string;
  date: string;
  createdAt: number;
};

export type CardMonthStatus = SyncMeta & {
  cardId: string;
  month: string;
  markedAsUsed: boolean;
  paid: boolean;
};

export type CustomCategory = SyncMeta & {
  name: string;
};

export type User = {
  id: string;
  email: string;
  name: string;
};

export type MonthSummary = {
  month: string;
  totalSpent: number;
  totalIncome: number;
  daysCounted: number;
  expenseCount: number;
  saved: number;
  dailyAverage: number;
  savingsRate: number | null;
};

export type CategoryTotal = { category: string; amount: number; count: number };

export type CardTone = "URGENT" | "PENDING" | "CONSUMED" | "NEUTRAL";

export type CardOverview = {
  card: Card;
  status: { markedAsUsed: boolean; paid: boolean };
  spentThisMonth: number;
  availableCredit: number;
  nextStatementDate: string;
  nextPaymentDate: string;
  nextMembershipDate: string | null;
  daysToStatement: number;
  daysToPayment: number;
  tone: CardTone;
};

export type CardAlertType = "PENDING_USAGE" | "PAYMENT_DUE" | "MEMBERSHIP_FEE";

export type CardAlert = {
  type: CardAlertType;
  cardId: string;
  cardAlias: string;
  date: string;
  daysLeft: number;
};

export type CardsOverviewResponse = {
  month: string;
  today: string;
  overviews: CardOverview[];
  alerts: CardAlert[];
};

export type SummaryResponse = {
  month: string;
  summary: MonthSummary;
  incomes: Income[];
  history: MonthSummary[];
};

export type ImportOutcome = { received: number; created: number; duplicates: number[] };

export type ImportResult = {
  dryRun: boolean;
  expenses: ImportOutcome;
  incomes: ImportOutcome;
  newCategories: string[];
};

export type CardTotal ={ cardId: string | null; alias: string; amount: number; count: number };

export type AnalyticsResponse = {
  month: string;
  summary: MonthSummary;
  previous: MonthSummary;
  byKind: Record<ExpenseKind, number>;
  byCategory: CategoryTotal[];
  bySubcategory: CategoryTotal[];
  byCard: CardTotal[];
  byWeekday: number[];
  daily: number[];
  topDay: { day: number; amount: number } | null;
  largest: Expense[];
  trend: MonthSummary[];
};
