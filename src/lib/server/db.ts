import "server-only";
import mysql, { type Pool, type PoolConnection, type ResultSetHeader, type RowDataPacket } from "mysql2/promise";
import { env } from "./env";

const globalForDb = globalThis as unknown as { mysqlPool?: Pool };

function createPool() {
  const config = env.db;
  return mysql.createPool({
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.user,
    password: config.password,
    // OCI HeatWave presents a self-signed certificate: DB_SSL_REJECT_UNAUTHORIZED=false keeps TLS without verifying the CA.
    ssl: config.ssl ? { rejectUnauthorized: config.sslRejectUnauthorized } : undefined,
    // MySQL 8 caching_sha2_password needs the server RSA key on non-TLS connections (private Docker network).
    allowPublicKeyRetrieval: !config.ssl,
    waitForConnections: true,
    connectionLimit: 10,
    decimalNumbers: true,
    dateStrings: ["DATE"],
    supportBigNumbers: true,
    bigNumberStrings: false,
    timezone: "Z",
  });
}

export function pool() {
  globalForDb.mysqlPool ??= createPool();
  return globalForDb.mysqlPool;
}

export type Queryable = Pick<Pool, "query" | "execute"> | PoolConnection;

export async function select<T>(sql: string, params: unknown[] = [], db: Queryable = pool()) {
  const [rows] = await db.query<RowDataPacket[]>(sql, params);
  return rows as T[];
}

export async function execute(sql: string, params: unknown[] = [], db: Queryable = pool()) {
  const [result] = await db.query<ResultSetHeader>(sql, params);
  return result;
}

export async function transaction<T>(work: (connection: PoolConnection) => Promise<T>) {
  const connection = await pool().getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
