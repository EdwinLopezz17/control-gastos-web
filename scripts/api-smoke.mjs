import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const BASE = process.env.API_URL ?? "http://localhost:3000";

async function call(method, path, { token, body, expect = 200 } = {}) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body ? { "content-type": "application/json" } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => null);
  assert.equal(response.status, expect, `${method} ${path} → ${response.status} ${JSON.stringify(data)}`);
  return data;
}

async function step(name, fn) {
  await fn();
  console.log(`✔ ${name}`);
}

const email = `smoke+${Date.now()}@example.com`;
const password = "contraseña-segura";
let token;
let otherToken;
let cardId;
let expenseId;

await step("health", async () => {
  const health = await call("GET", "/api/health");
  assert.equal(health.database, "up");
});

await step("registro y login", async () => {
  const registered = await call("POST", "/api/v1/auth/register", { body: { email, password, name: "Smoke" }, expect: 201 });
  assert.ok(registered.token);
  await call("POST", "/api/v1/auth/register", { body: { email, password }, expect: 409 });
  await call("POST", "/api/v1/auth/login", { body: { email, password: "incorrecta" }, expect: 401 });
  token = (await call("POST", "/api/v1/auth/login", { body: { email: email.toUpperCase(), password } })).token;
  const me = await call("GET", "/api/v1/auth/me", { token });
  assert.equal(me.user.email, email);
  await call("GET", "/api/v1/cards", { expect: 401 });
  otherToken = (await call("POST", "/api/v1/auth/register", { body: { email: `other+${email}`, password }, expect: 201 })).token;
});

await step("tarjetas", async () => {
  await call("POST", "/api/v1/cards", { token, body: { alias: "", statementDay: 40, paymentDueDay: 5 }, expect: 400 });
  const { card } = await call("POST", "/api/v1/cards", {
    token,
    body: { alias: "Visa Oro", bank: "BCP", lastDigits: "1234", creditLimit: 5000, statementDay: 20, paymentDueDay: 5, membershipMonth: 3, membershipDay: 15 },
    expect: 201,
  });
  cardId = card.id;
  assert.equal(card.requiresMonthlyUse, true);
  const updated = await call("PUT", `/api/v1/cards/${cardId}`, { token, body: { ...card, creditLimit: 6000 } });
  assert.equal(updated.card.creditLimit, 6000);
  await call("GET", `/api/v1/cards/${cardId}`, { token: otherToken, expect: 404 });
});

await step("gastos", async () => {
  const { expense } = await call("POST", "/api/v1/expenses", {
    token,
    body: { amount: 120.5, date: "2026-12-03", kind: "NECESIDAD", category: "Alimentación", subcategory: "Supermercado", cardId },
    expect: 201,
  });
  expenseId = expense.id;
  await call("POST", "/api/v1/expenses", { token, body: { amount: 80, date: "2026-12-05", kind: "GUSTO", category: "Entretenimiento" }, expect: 201 });
  await call("POST", "/api/v1/expenses", { token, body: { amount: 40, date: "2026-11-10", kind: "OTRO", category: "Otros" }, expect: 201 });
  await call("POST", "/api/v1/expenses", { token: otherToken, body: { amount: 1, date: "2026-12-01", category: "Otros", cardId }, expect: 400 });
  const { expenses } = await call("GET", "/api/v1/expenses?month=2026-12", { token });
  assert.equal(expenses.length, 2);
  const gustos = await call("GET", "/api/v1/expenses?month=2026-12&kind=GUSTO", { token });
  assert.equal(gustos.expenses.length, 1);
  await call("DELETE", `/api/v1/expenses/${expenseId}`, { token: otherToken, expect: 404 });
});

await step("ingresos y estado de tarjeta", async () => {
  await call("POST", "/api/v1/incomes", { token, body: { amount: 3000, source: "Sueldo", date: "2026-12-01" }, expect: 201 });
  const { status } = await call("PUT", `/api/v1/cards/${cardId}/status`, { token, body: { month: "2026-12", markedAsUsed: true } });
  assert.equal(status.markedAsUsed, true);
  assert.equal(status.paid, false);
  const paid = await call("PUT", `/api/v1/cards/${cardId}/status`, { token, body: { month: "2026-12", paid: true } });
  assert.equal(paid.status.markedAsUsed, true);
});

await step("resumen, análisis y overview", async () => {
  const summary = await call("GET", "/api/v1/stats/summary?month=2026-12&today=2026-12-07", { token });
  assert.equal(summary.summary.totalSpent, 200.5);
  assert.equal(summary.summary.totalIncome, 3000);
  assert.equal(summary.summary.saved, 2799.5);
  assert.equal(summary.history.length, 2);
  const analytics = await call("GET", "/api/v1/stats/analytics?month=2026-12", { token });
  assert.equal(analytics.byKind.NECESIDAD, 120.5);
  assert.equal(analytics.previous.totalSpent, 40);
  assert.equal(analytics.topDay.day, 3);
  assert.equal(analytics.byCard[0].alias, "Visa Oro");
  const overview = await call("GET", "/api/v1/cards/overview?today=2026-12-07", { token });
  assert.equal(overview.overviews[0].spentThisMonth, 120.5);
  assert.equal(overview.overviews[0].tone, "CONSUMED");
  assert.equal(overview.overviews[0].nextStatementDate, "2026-12-20");
});

await step("categorías personalizadas", async () => {
  await call("POST", "/api/v1/categories", { token, body: { name: "Mascotas premium" }, expect: 201 });
  await call("POST", "/api/v1/categories", { token, body: { name: "alimentacion" }, expect: 409 });
  const { custom } = await call("GET", "/api/v1/categories", { token });
  assert.deepEqual(custom, ["Mascotas premium"]);
  await call("DELETE", `/api/v1/categories/${encodeURIComponent("Mascotas premium")}`, { token });
});

await step("sincronización móvil", async () => {
  const initial = await call("POST", "/api/v1/sync", { token, body: { lastSyncAt: null } });
  assert.equal(initial.changes.cards.length, 1);
  assert.equal(initial.changes.expenses.length, 3);

  const mobileCardId = randomUUID();
  const mobileExpenseId = randomUUID();
  const now = Date.now();
  const pushed = await call("POST", "/api/v1/sync", {
    token,
    body: {
      lastSyncAt: initial.serverTime,
      changes: {
        cards: [{ id: mobileCardId, alias: "Amex", statementDay: 10, paymentDueDay: 28, updatedAt: now }],
        expenses: [
          { id: mobileExpenseId, cardId: mobileCardId, amount: 55, date: "2026-12-06", category: "Transporte", updatedAt: now },
          { id: expenseId, cardId, amount: 999, date: "2026-12-03", category: "Alimentación", updatedAt: 1 },
        ],
        cardMonthStatuses: [{ cardId: mobileCardId, month: "2026-12", markedAsUsed: true, paid: false, updatedAt: now }],
        customCategories: [{ name: "Hobbies", updatedAt: now }],
      },
    },
  });
  assert.deepEqual(pushed.applied, { cards: 1, expenses: 1, incomes: 0, cardMonthStatuses: 1, customCategories: 1 });
  const stale = await call("GET", `/api/v1/expenses/${expenseId}`, { token });
  assert.equal(stale.expense.amount, 120.5, "un cambio más antiguo no debe sobrescribir");

  const hijack = await call("POST", "/api/v1/sync", {
    token: otherToken,
    body: { changes: { expenses: [{ id: mobileExpenseId, amount: 1, date: "2026-12-06", category: "X", updatedAt: now + 10 }] } },
  });
  assert.equal(hijack.rejected.length, 1);

  await call("DELETE", `/api/v1/cards/${mobileCardId}`, { token });
  const afterDelete = await call("POST", "/api/v1/sync", { token, body: { lastSyncAt: pushed.serverTime } });
  const tombstone = afterDelete.changes.cards.find((c) => c.id === mobileCardId);
  assert.ok(tombstone?.deletedAt, "la tarjeta borrada debe llegar como tombstone");
  const detached = afterDelete.changes.expenses.find((e) => e.id === mobileExpenseId);
  assert.equal(detached.cardId, null, "los gastos de una tarjeta borrada quedan sin tarjeta");
});

await step("borrado y restauración", async () => {
  await call("DELETE", `/api/v1/expenses/${expenseId}`, { token });
  await call("GET", `/api/v1/expenses/${expenseId}`, { token, expect: 404 });
  await call("POST", `/api/v1/expenses/${expenseId}/restore`, { token });
});

console.log("\nTodo OK");
