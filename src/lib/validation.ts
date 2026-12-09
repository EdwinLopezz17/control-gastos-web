import { z } from "zod";
import { EXPENSE_KINDS } from "./types";

const isoDate = z.iso.date({ message: "Fecha inválida (YYYY-MM-DD)" });
export const monthKey = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mes inválido (YYYY-MM)");
const money = z.number({ message: "Debe ser un número" }).positive("Debe ser mayor a 0").max(9_999_999_999);
const dayOfMonth = z.number().int().min(1, "Día entre 1 y 31").max(31, "Día entre 1 y 31");
const timestamp = z.number().int().nonnegative();

export const registerSchema = z.object({
  email: z.email("Correo inválido").trim().toLowerCase().max(255),
  password: z.string().min(8, "Mínimo 8 caracteres").max(72, "Máximo 72 caracteres"),
  name: z.string().trim().max(100).default(""),
});

export const loginSchema = z.object({
  email: z.email("Correo inválido").trim().toLowerCase(),
  password: z.string().min(1, "Ingresa tu contraseña"),
});

const cardFields = z.object({
  alias: z.string().trim().min(1, "El alias es obligatorio").max(60),
  bank: z.string().trim().max(60).default(""),
  lastDigits: z.string().trim().regex(/^\d{0,4}$/, "Hasta 4 dígitos").default(""),
  creditLimit: z.number().min(0).max(9_999_999_999).default(0),
  statementDay: dayOfMonth,
  paymentDueDay: dayOfMonth,
  requiresMonthlyUse: z.boolean().default(true),
  reminderDaysBefore: z.number().int().min(0).max(60).default(3),
  membershipMonth: z.number().int().min(1).max(12).nullable().default(null),
  membershipDay: dayOfMonth.nullable().default(null),
  membershipReminderDays: z.number().int().min(0).max(90).default(7),
});

const membershipComplete = (card: { membershipMonth: number | null; membershipDay: number | null }) =>
  (card.membershipMonth == null) === (card.membershipDay == null);
const membershipMessage = { message: "Mes y día de membresía van juntos", path: ["membershipDay"] };

export const cardInputSchema = cardFields.extend({ id: z.uuid().optional() }).refine(membershipComplete, membershipMessage);

export const expenseInputSchema = z.object({
  id: z.uuid().optional(),
  cardId: z.uuid().nullable().default(null),
  amount: money,
  description: z.string().trim().max(255).default(""),
  date: isoDate,
  kind: z.enum(EXPENSE_KINDS).default("OTRO"),
  category: z.string().trim().min(1, "Elige una categoría").max(60),
  subcategory: z.string().trim().max(60).default(""),
});

export const incomeInputSchema = z.object({
  id: z.uuid().optional(),
  amount: money,
  source: z.string().trim().max(100).default(""),
  date: isoDate,
});

export const statusPatchSchema = z.object({
  month: monthKey,
  markedAsUsed: z.boolean().optional(),
  paid: z.boolean().optional(),
});

export const categoryInputSchema = z.object({
  name: z.string().trim().min(1, "Escribe un nombre").max(30, "Máximo 30 caracteres"),
});

const syncMeta = { updatedAt: timestamp, deletedAt: timestamp.nullable().default(null) };

export const syncSchema = z.object({
  lastSyncAt: timestamp.nullable().default(null),
  changes: z
    .object({
      cards: z
        .array(cardFields.extend({ id: z.uuid(), createdAt: timestamp.optional(), ...syncMeta }).refine(membershipComplete, membershipMessage))
        .max(1000)
        .default([]),
      expenses: z
        .array(expenseInputSchema.extend({ id: z.uuid(), createdAt: timestamp.optional(), ...syncMeta }))
        .max(5000)
        .default([]),
      incomes: z
        .array(incomeInputSchema.extend({ id: z.uuid(), createdAt: timestamp.optional(), ...syncMeta }))
        .max(5000)
        .default([]),
      cardMonthStatuses: z
        .array(z.object({ cardId: z.uuid(), month: monthKey, markedAsUsed: z.boolean(), paid: z.boolean(), ...syncMeta }))
        .max(5000)
        .default([]),
      customCategories: z.array(categoryInputSchema.extend(syncMeta)).max(500).default([]),
    })
    .default({ cards: [], expenses: [], incomes: [], cardMonthStatuses: [], customCategories: [] }),
});

export const IMPORT_MAX_ROWS = 5000;

export const importSchema = z.object({
  dryRun: z.boolean().default(false),
  expenses: z.array(expenseInputSchema.omit({ id: true })).max(IMPORT_MAX_ROWS, `Máximo ${IMPORT_MAX_ROWS} gastos por importación`).default([]),
  incomes: z.array(incomeInputSchema.omit({ id: true })).max(IMPORT_MAX_ROWS, `Máximo ${IMPORT_MAX_ROWS} ingresos por importación`).default([]),
});

export type CardInput = z.infer<typeof cardInputSchema>;
export type ExpenseInput = z.infer<typeof expenseInputSchema>;
export type IncomeInput = z.infer<typeof incomeInputSchema>;
export type SyncRequest = z.infer<typeof syncSchema>;
export type ImportRequest = z.infer<typeof importSchema>;
export type ImportExpense = ImportRequest["expenses"][number];
export type ImportIncome = ImportRequest["incomes"][number];
