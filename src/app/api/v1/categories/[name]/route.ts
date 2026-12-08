import { authedRoute, json } from "@/lib/server/http";
import { deleteCustomCategory } from "@/lib/server/repos/categories";
import { categoryInputSchema } from "@/lib/validation";

export const DELETE = authedRoute(async (_request, { userId, params }) => {
  const { name } = categoryInputSchema.parse({ name: params.name });
  await deleteCustomCategory(userId, name);
  return json({ ok: true });
});
