import { ApiError, authedRoute, json } from "@/lib/server/http";
import { findUserById } from "@/lib/server/repos/users";

export const GET = authedRoute(async (_request, { userId }) => {
  const user = await findUserById(userId);
  if (!user) throw new ApiError(401, "La cuenta ya no existe");
  return json({ user });
});
