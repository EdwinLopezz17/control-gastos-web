import { authedRoute, json, readJson } from "@/lib/server/http";
import { createCard, listCards } from "@/lib/server/repos/cards";
import { cardInputSchema } from "@/lib/validation";

export const GET = authedRoute(async (_request, { userId }) => json({ cards: await listCards(userId) }));

export const POST = authedRoute(async (request, { userId }) => {
  const input = cardInputSchema.parse(await readJson(request));
  return json({ card: await createCard(userId, input) }, 201);
});
