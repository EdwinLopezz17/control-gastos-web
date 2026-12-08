import { authedRoute, json, readJson } from "@/lib/server/http";
import { sync } from "@/lib/server/sync";
import { syncSchema } from "@/lib/validation";

export const POST = authedRoute(async (request, { userId }) => {
  const payload = syncSchema.parse(await readJson(request));
  return json(await sync(userId, payload));
});
