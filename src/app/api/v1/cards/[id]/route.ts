import { authedRoute, json, readJson } from "@/lib/server/http";
import { uuidParam } from "@/lib/server/params";
import { deleteCard, getCard, updateCard } from "@/lib/server/repos/cards";
import { cardInputSchema } from "@/lib/validation";

export const GET = authedRoute(async (_request, { userId, params }) => json({ card: await getCard(userId, uuidParam(params.id)) }));

export const PUT = authedRoute(async (request, { userId, params }) => {
  const input = cardInputSchema.parse(await readJson(request));
  return json({ card: await updateCard(userId, uuidParam(params.id), input) });
});

export const DELETE = authedRoute(async (_request, { userId, params }) => {
  await deleteCard(userId, uuidParam(params.id));
  return json({ ok: true });
});
