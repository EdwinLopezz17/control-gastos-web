import { clearSessionCookie } from "@/lib/server/auth";
import { json, route } from "@/lib/server/http";

export const POST = route(async () => {
  const response = json({ ok: true });
  clearSessionCookie(response);
  return response;
});
