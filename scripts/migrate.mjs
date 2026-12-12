import { readFile } from "node:fs/promises";
import mysql from "mysql2/promise";

const schema = await readFile(new URL("../db/schema.sql", import.meta.url), "utf8");

const connection = await mysql.createConnection({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false" } : undefined,
  allowPublicKeyRetrieval: process.env.DB_SSL !== "true",
  multipleStatements: true,
});

try {
  await connection.query(schema);
  const [tables] = await connection.query("SHOW TABLES");
  console.log(`Esquema aplicado en ${process.env.DB_NAME}: ${tables.map((row) => Object.values(row)[0]).join(", ")}`);
} finally {
  await connection.end();
}
