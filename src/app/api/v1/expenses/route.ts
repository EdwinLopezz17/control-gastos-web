import { firstDayOf, lastDayOf } from "@/lib/dates";
import { authedRoute, json, readJson } from "@/lib/server/http";
import { optionalDate, optionalKind, uuidParam } from "@/lib/server/params";
import { createExpense, listExpenses } from "@/lib/server/repos/expenses";
import { expenseInputSchema, monthKey } from "@/lib/validation";

export const GET = authedRoute(async (request, { userId }) => {
  const query = request.nextUrl.searchParams;
  const month = query.get("month") ? monthKey.parse(query.get("month")) : null;
  const card = query.get("cardId");
  const limit = query.get("limit");
  const expenses = await listExpenses(userId, {
    from: month ? firstDayOf(month) : optionalDate(request, "from"),
    to: month ? lastDayOf(month) : optionalDate(request, "to"),
    kind: optionalKind(request),
    cardId: card === "none" ? null : card ? uuidParam(card) : undefined,
    limit: limit ? Number(limit) || undefined : undefined,
  });
  return json({ expenses });
});

export const POST = authedRoute(async (request, { userId }) => {
  const input = expenseInputSchema.parse(await readJson(request));
  return json({ expense: await createExpense(userId, input) }, 201);
});
