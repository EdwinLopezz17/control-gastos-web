import { firstDayOf, lastDayOf } from "@/lib/dates";
import { authedRoute, json, readJson } from "@/lib/server/http";
import { optionalDate } from "@/lib/server/params";
import { createIncome, listIncomes } from "@/lib/server/repos/incomes";
import { incomeInputSchema, monthKey } from "@/lib/validation";

export const GET = authedRoute(async (request, { userId }) => {
  const monthParam = request.nextUrl.searchParams.get("month");
  const month = monthParam ? monthKey.parse(monthParam) : null;
  const incomes = await listIncomes(userId, {
    from: month ? firstDayOf(month) : optionalDate(request, "from"),
    to: month ? lastDayOf(month) : optionalDate(request, "to"),
  });
  return json({ incomes });
});

export const POST = authedRoute(async (request, { userId }) => {
  const input = incomeInputSchema.parse(await readJson(request));
  return json({ income: await createIncome(userId, input) }, 201);
});
