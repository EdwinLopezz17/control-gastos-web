import { authedRoute, json } from "@/lib/server/http";
import { uuidParam } from "@/lib/server/params";
import { restoreIncome } from "@/lib/server/repos/incomes";

export const POST = authedRoute(async (_request, { userId, params }) =>
  json({ income: await restoreIncome(userId, uuidParam(params.id)) }),
);
