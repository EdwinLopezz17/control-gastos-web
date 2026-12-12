# Control de Gastos (web + API)

Versión web responsive de la app Android [control-gastos](https://github.com/EdwinLopezz17/control-gastos)
y backend compartido. Next.js 16 (App Router, Cache Components) + MySQL.

- **Web**: Inicio, Tarjetas (corte, pago, uso mensual, membresía), Gastos, Análisis y Resumen.
  Funciona en escritorio y celular, en modo claro y oscuro.
- **API REST** `/api/v1` con registro por correo y contraseña, CRUD, estadísticas y sincronización
  offline para la app móvil. Ver [docs/API.md](docs/API.md).

## Desarrollo local

```bash
cp .env.example .env          # y cambia JWT_SECRET (openssl rand -base64 48)
npm install
npm run db:up                 # MySQL 8.4 en Docker (puerto 3307), crea el esquema
npm run dev                   # http://localhost:3000
npm run test:api              # prueba de humo de la API (con el servidor levantado)
```

`db/schema.sql` se ejecuta automáticamente la primera vez que se crea el volumen de Docker.
Para empezar de cero: `docker compose down -v && npm run db:up`.

## Producción (MySQL en OCI)

Despliegue automático con GitHub Actions + Docker: ver [docs/DEPLOY.md](docs/DEPLOY.md). Manualmente:

1. Crea la base y un usuario en tu MySQL de OCI (HeatWave o MySQL en VM).
2. Configura las variables de `.env.example` en el servidor. Usa `DB_SSL=true` si la conexión lo requiere, y además `DB_SSL_REJECT_UNAUTHORIZED=false` si el certificado es autofirmado (como en OCI HeatWave).
3. Aplica el esquema con `npm run db:migrate`. Es idempotente.
4. `npm run build && npm start`, detrás de HTTPS. La cookie de sesión es `Secure` en producción.
   Si sirves por HTTP mientras pruebas, usa `COOKIE_SECURE=false`.

## Estructura

```
db/schema.sql                 esquema MySQL (UUID, soft-delete, marcas para sincronización)
docker-compose.yml            MySQL local
src/proxy.ts                  redirige a /login si no hay sesión
src/app/api/v1/**             rutas de la API
src/app/(auth)/**             login y registro
src/app/(app)/**              páginas de la app
src/lib/domain/**             lógica portada de la app Android (fechas de corte, alertas, analítica)
src/lib/server/**             BD, auth (bcrypt + JWT), repositorios, estadísticas, sync
src/components/**             UI y gráficos
```
