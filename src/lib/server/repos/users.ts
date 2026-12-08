import "server-only";
import type { User } from "@/lib/types";
import { execute, select } from "../db";

type UserRow = { id: string; email: string; name: string; password_hash: string };

export async function findUserByEmail(email: string) {
  const [row] = await select<UserRow>("SELECT id, email, name, password_hash FROM users WHERE email = ?", [email]);
  return row ?? null;
}

export async function findUserById(id: string): Promise<User | null> {
  const [row] = await select<UserRow>("SELECT id, email, name FROM users WHERE id = ?", [id]);
  return row ? { id: row.id, email: row.email, name: row.name } : null;
}

export async function createUser(input: { email: string; name: string; passwordHash: string }): Promise<User> {
  const id = crypto.randomUUID();
  const now = Date.now();
  await execute(
    "INSERT INTO users (id, email, password_hash, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
    [id, input.email, input.passwordHash, input.name, now, now],
  );
  return { id, email: input.email, name: input.name };
}
