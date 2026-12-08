import { connection } from "next/server";
import { select } from "@/lib/server/db";
import { json, route } from "@/lib/server/http";

export const GET = route(async () => {
  await connection();
  try {
    await select("SELECT 1");
    return json({ status: "ok", database: "up" });
  } catch {
    return json({ status: "degraded", database: "down" }, 503);
  }
});
