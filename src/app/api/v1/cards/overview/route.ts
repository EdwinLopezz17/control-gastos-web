import { authedRoute, json } from "@/lib/server/http";
import { requestToday } from "@/lib/server/params";
import { cardsOverview } from "@/lib/server/stats";

export const GET = authedRoute(async (request, { userId }) => json(await cardsOverview(userId, requestToday(request))));
