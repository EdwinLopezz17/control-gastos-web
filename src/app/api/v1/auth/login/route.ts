import bcrypt from "bcryptjs";
import { createToken, setSessionCookie } from "@/lib/server/auth";
import { ApiError, json, readJson, route } from "@/lib/server/http";
import { findUserByEmail } from "@/lib/server/repos/users";
import { loginSchema } from "@/lib/validation";

// Compared against when the email does not exist so the response time doesn't reveal registered accounts.
const DUMMY_HASH = "$2b$12$p2cmFAgFPtFKW932Dm9Pzu3M6rO8kFzurs3q20SWHiFE9RRm1/nma";

export const POST = route(async (request) => {
  const input = loginSchema.parse(await readJson(request));
  const user = await findUserByEmail(input.email);
  const valid = await bcrypt.compare(input.password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !valid) throw new ApiError(401, "Correo o contraseña incorrectos");

  const { token, expiresAt } = await createToken(user.id);
  const response = json({ user: { id: user.id, email: user.email, name: user.name }, token, expiresAt: expiresAt.getTime() });
  setSessionCookie(response, token, expiresAt);
  return response;
});
