import { monthOf } from "@/lib/dates";
import { authedRoute, json } from "@/lib/server/http";
import { requestMonth, requestToday } from "@/lib/server/params";
import { summary } from "@/lib/server/stats";

export const GET = authedRoute(async (request, { userId }) => {
  const today = requestToday(request);
  return json(await summary(userId, requestMonth(request, today), monthOf(today)));
});
