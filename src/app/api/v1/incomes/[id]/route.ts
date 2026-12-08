import { authedRoute, json, readJson } from "@/lib/server/http";
import { uuidParam } from "@/lib/server/params";
import { deleteIncome, getIncome, updateIncome } from "@/lib/server/repos/incomes";
import { incomeInputSchema } from "@/lib/validation";

export const GET = authedRoute(async (_request, { userId, params }) =>
  json({ income: await getIncome(userId, uuidParam(params.id)) }),
);

export const PUT = authedRoute(async (request, { userId, params }) => {
  const input = incomeInputSchema.parse(await readJson(request));
  return json({ income: await updateIncome(userId, uuidParam(params.id), input) });
});

export const DELETE = authedRoute(async (_request, { userId, params }) => {
  await deleteIncome(userId, uuidParam(params.id));
  return json({ ok: true });
});
