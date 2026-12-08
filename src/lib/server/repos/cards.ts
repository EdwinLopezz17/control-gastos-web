import "server-only";
import type { CardInput } from "@/lib/validation";
import { execute, select, transaction, type Queryable } from "../db";
import { ApiError, notFound } from "../http";
import { toCard, toStatus, type CardRow, type StatusRow } from "./mappers";

const CARD_COLUMNS = `id, alias, bank, last_digits, credit_limit, statement_day, payment_due_day, requires_monthly_use,
  reminder_days_before, membership_month, membership_day, membership_reminder_days, created_at, updated_at, deleted_at`;

export function cardValues(input: Omit<CardInput, "id">) {
  return [
    input.alias,
    input.bank,
    input.lastDigits,
    input.creditLimit,
    input.statementDay,
    input.paymentDueDay,
    input.requiresMonthlyUse,
    input.reminderDaysBefore,
    input.membershipMonth,
    input.membershipDay,
    input.membershipReminderDays,
  ];
}

export async function listCards(userId: string, db?: Queryable) {
  const rows = await select<CardRow>(
    `SELECT ${CARD_COLUMNS} FROM cards WHERE user_id = ? AND deleted_at IS NULL ORDER BY alias`,
    [userId],
    db,
  );
  return rows.map(toCard);
}

export async function getCard(userId: string, id: string) {
  const [row] = await select<CardRow>(
    `SELECT ${CARD_COLUMNS} FROM cards WHERE user_id = ? AND id = ? AND deleted_at IS NULL`,
    [userId, id],
  );
  if (!row) throw notFound("Tarjeta");
  return toCard(row);
}

export async function assertCardOwned(userId: string, cardId: string | null) {
  if (!cardId) return;
  const [row] = await select<{ id: string }>(
    "SELECT id FROM cards WHERE user_id = ? AND id = ? AND deleted_at IS NULL",
    [userId, cardId],
  );
  if (!row) throw new ApiError(400, "La tarjeta indicada no existe");
}

export async function createCard(userId: string, input: CardInput) {
  const id = input.id ?? crypto.randomUUID();
  const now = Date.now();
  try {
    await execute(
      `INSERT INTO cards (id, user_id, alias, bank, last_digits, credit_limit, statement_day, payment_due_day,
        requires_monthly_use, reminder_days_before, membership_month, membership_day, membership_reminder_days,
        created_at, updated_at, server_updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, userId, ...cardValues(input), now, now, now],
    );
  } catch (error) {
    if ((error as { code?: string }).code === "ER_DUP_ENTRY") throw new ApiError(409, "Ya existe una tarjeta con ese id");
    throw error;
  }
  return getCard(userId, id);
}

export async function updateCard(userId: string, id: string, input: CardInput) {
  const now = Date.now();
  const result = await execute(
    `UPDATE cards SET alias = ?, bank = ?, last_digits = ?, credit_limit = ?, statement_day = ?, payment_due_day = ?,
       requires_monthly_use = ?, reminder_days_before = ?, membership_month = ?, membership_day = ?,
       membership_reminder_days = ?, updated_at = ?, server_updated_at = ?
     WHERE user_id = ? AND id = ? AND deleted_at IS NULL`,
    [...cardValues(input), now, now, userId, id],
  );
  if (result.affectedRows === 0) throw notFound("Tarjeta");
  return getCard(userId, id);
}

export async function detachCardDependents(userId: string, cardId: string, now: number, db: Queryable) {
  await execute(
    "UPDATE expenses SET card_id = NULL, updated_at = ?, server_updated_at = ? WHERE user_id = ? AND card_id = ?",
    [now, now, userId, cardId],
    db,
  );
  await execute(
    "UPDATE card_month_status SET deleted_at = ?, updated_at = ?, server_updated_at = ? WHERE user_id = ? AND card_id = ? AND deleted_at IS NULL",
    [now, now, now, userId, cardId],
    db,
  );
}

export async function deleteCard(userId: string, id: string) {
  const now = Date.now();
  await transaction(async (connection) => {
    const result = await execute(
      "UPDATE cards SET deleted_at = ?, updated_at = ?, server_updated_at = ? WHERE user_id = ? AND id = ? AND deleted_at IS NULL",
      [now, now, now, userId, id],
      connection,
    );
    if (result.affectedRows === 0) throw notFound("Tarjeta");
    await detachCardDependents(userId, id, now, connection);
  });
}

export async function listStatuses(userId: string, month: string) {
  const rows = await select<StatusRow>(
    `SELECT card_id, month_key, marked_as_used, paid, updated_at, deleted_at
     FROM card_month_status WHERE user_id = ? AND month_key = ? AND deleted_at IS NULL`,
    [userId, month],
  );
  return rows.map(toStatus);
}

export async function patchStatus(
  userId: string,
  cardId: string,
  patch: { month: string; markedAsUsed?: boolean; paid?: boolean },
) {
  await assertCardOwned(userId, cardId);
  const now = Date.now();
  await execute(
    `INSERT INTO card_month_status (user_id, card_id, month_key, marked_as_used, paid, updated_at, deleted_at, server_updated_at)
     VALUES (?, ?, ?, ?, ?, ?, NULL, ?)
     ON DUPLICATE KEY UPDATE
       marked_as_used = COALESCE(?, marked_as_used),
       paid = COALESCE(?, paid),
       deleted_at = NULL,
       updated_at = ?,
       server_updated_at = ?`,
    [
      userId,
      cardId,
      patch.month,
      patch.markedAsUsed ?? false,
      patch.paid ?? false,
      now,
      now,
      patch.markedAsUsed ?? null,
      patch.paid ?? null,
      now,
      now,
    ],
  );
  const [row] = await select<StatusRow>(
    "SELECT card_id, month_key, marked_as_used, paid, updated_at, deleted_at FROM card_month_status WHERE card_id = ? AND month_key = ?",
    [cardId, patch.month],
  );
  return toStatus(row);
}
