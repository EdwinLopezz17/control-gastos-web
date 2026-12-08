import { EXPENSE_CATALOG } from "@/lib/catalog";
import { authedRoute, json, readJson } from "@/lib/server/http";
import { addCustomCategory, listCustomCategories } from "@/lib/server/repos/categories";
import { categoryInputSchema } from "@/lib/validation";

export const GET = authedRoute(async (_request, { userId }) => {
  const custom = await listCustomCategories(userId);
  return json({ catalog: EXPENSE_CATALOG, custom: custom.map((category) => category.name) });
});

export const POST = authedRoute(async (request, { userId }) => {
  const { name } = categoryInputSchema.parse(await readJson(request));
  return json({ category: await addCustomCategory(userId, name) }, 201);
});
