import { authedRoute, json, readJson } from "@/lib/server/http";
import { uuidParam } from "@/lib/server/params";
import { patchStatus } from "@/lib/server/repos/cards";
import { statusPatchSchema } from "@/lib/validation";

export const PUT = authedRoute(async (request, { userId, params }) => {
  const patch = statusPatchSchema.parse(await readJson(request));
  return json({ status: await patchStatus(userId, uuidParam(params.id), patch) });
});
