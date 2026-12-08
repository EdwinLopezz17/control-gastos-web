import { authedRoute, json } from "@/lib/server/http";
import { uuidParam } from "@/lib/server/params";
import { restoreExpense } from "@/lib/server/repos/expenses";

export const POST = authedRoute(async (_request, { userId, params }) =>
  json({ expense: await restoreExpense(userId, uuidParam(params.id)) }),
);
