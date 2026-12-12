import "server-only";

function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable de entorno ${name}`);
  return value;
}

export const env = {
  get db() {
    return {
      host: process.env.DB_HOST ?? "127.0.0.1",
      port: Number(process.env.DB_PORT ?? 3306),
      database: required("DB_NAME"),
      user: required("DB_USER"),
      password: process.env.DB_PASSWORD ?? "",
      ssl: process.env.DB_SSL === "true",
      sslRejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false",
    };
  },
  get jwtSecret() {
    const secret = required("JWT_SECRET");
    if (secret.length < 32) throw new Error("JWT_SECRET debe tener al menos 32 caracteres");
    return new TextEncoder().encode(secret);
  },
  get sessionDays() {
    return Number(process.env.SESSION_DAYS ?? 30);
  },
  get timeZone() {
    return process.env.APP_TIMEZONE ?? "America/Lima";
  },
};
