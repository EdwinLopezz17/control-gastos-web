import { authedRoute, json } from "@/lib/server/http";
import { requestMonth } from "@/lib/server/params";
import { analytics } from "@/lib/server/stats";

export const GET = authedRoute(async (request, { userId }) => json(await analytics(userId, requestMonth(request))));
