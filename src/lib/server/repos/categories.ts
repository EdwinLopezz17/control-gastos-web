import "server-only";
import { CATALOG_CATEGORIES } from "@/lib/catalog";
import { execute, select } from "../db";
import { ApiError, notFound } from "../http";
import { toCategory, type CategoryRow } from "./mappers";

export async function listCustomCategories(userId: string) {
  const rows = await select<CategoryRow>(
    "SELECT name, updated_at, deleted_at FROM custom_categories WHERE user_id = ? AND deleted_at IS NULL ORDER BY name",
    [userId],
  );
  return rows.map(toCategory);
}

export async function addCustomCategory(userId: string, name: string) {
  const existing = [...CATALOG_CATEGORIES, ...(await listCustomCategories(userId)).map((c) => c.name)];
  if (existing.some((category) => category.localeCompare(name, "es", { sensitivity: "base" }) === 0)) {
    throw new ApiError(409, "Esa categoría ya existe");
  }
  const now = Date.now();
  await execute(
    `INSERT INTO custom_categories (user_id, name, updated_at, deleted_at, server_updated_at) VALUES (?, ?, ?, NULL, ?)
     ON DUPLICATE KEY UPDATE deleted_at = NULL, updated_at = ?, server_updated_at = ?`,
    [userId, name, now, now, now, now],
  );
  return { name, updatedAt: now, deletedAt: null };
}

export async function deleteCustomCategory(userId: string, name: string) {
  const now = Date.now();
  const result = await execute(
    "UPDATE custom_categories SET deleted_at = ?, updated_at = ?, server_updated_at = ? WHERE user_id = ? AND name = ? AND deleted_at IS NULL",
    [now, now, now, userId, name],
  );
  if (result.affectedRows === 0) throw notFound("Categoría");
}
