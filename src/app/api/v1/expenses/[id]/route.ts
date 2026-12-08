import { authedRoute, json, readJson } from "@/lib/server/http";
import { uuidParam } from "@/lib/server/params";
import { deleteExpense, getExpense, updateExpense } from "@/lib/server/repos/expenses";
import { expenseInputSchema } from "@/lib/validation";

export const GET = authedRoute(async (_request, { userId, params }) =>
  json({ expense: await getExpense(userId, uuidParam(params.id)) }),
);

export const PUT = authedRoute(async (request, { userId, params }) => {
  const input = expenseInputSchema.parse(await readJson(request));
  return json({ expense: await updateExpense(userId, uuidParam(params.id), input) });
});

export const DELETE = authedRoute(async (_request, { userId, params }) => {
  await deleteExpense(userId, uuidParam(params.id));
  return json({ ok: true });
});
