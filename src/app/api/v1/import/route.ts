import { authedRoute, json, readJson } from "@/lib/server/http";
import { importRecords } from "@/lib/server/repos/imports";
import { importSchema } from "@/lib/validation";

export const POST = authedRoute(async (request, { userId }) => {
  const input = importSchema.parse(await readJson(request));
  const result = await importRecords(userId, input);
  return json(result, input.dryRun ? 200 : 201);
});
