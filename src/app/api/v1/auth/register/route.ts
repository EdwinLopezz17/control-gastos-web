import bcrypt from "bcryptjs";
import { createToken, setSessionCookie } from "@/lib/server/auth";
import { ApiError, json, readJson, route } from "@/lib/server/http";
import { createUser, findUserByEmail } from "@/lib/server/repos/users";
import { registerSchema } from "@/lib/validation";

export const POST = route(async (request) => {
  const input = registerSchema.parse(await readJson(request));
  if (await findUserByEmail(input.email)) throw new ApiError(409, "Ya existe una cuenta con ese correo");

  const passwordHash = await bcrypt.hash(input.password, 12);
  const user = await createUser({ email: input.email, name: input.name, passwordHash });
  const { token, expiresAt } = await createToken(user.id);

  const response = json({ user, token, expiresAt: expiresAt.getTime() }, 201);
  setSessionCookie(response, token, expiresAt);
  return response;
});
