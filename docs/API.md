# Guía de integración: app Android ↔ API Control de Gastos

Esta guía es todo lo que necesitas para conectar la app Android al backend compartido con la web.
Cubre la URL, la autenticación, el formato de cada endpoint, el protocolo de sincronización offline
y la migración de Room.

| | |
|---|---|
| **URL base de la API** | `https://64-181-171-77.nip.io/api/v1` |
| **Web** | https://64-181-171-77.nip.io |
| **Salud** | `GET https://64-181-171-77.nip.io/api/health` → `{"status":"ok","database":"up"}` |
| **Protocolo** | HTTPS con certificado válido de Let's Encrypt. No hace falta `usesCleartextTraffic`. |

> La URL puede cambiar si se compra un dominio o cambia la IP. Ponla en `BuildConfig.API_BASE_URL`
> (ver [§9](#9-implementación-android-sugerida)), nunca escrita a mano en el código.

---

## 1. Qué cambia en la app

Hoy la app guarda todo en Room con ids `Long` autoincrementales. Para compartir datos con la web:

1. **Login obligatorio** con correo y contraseña. El token se guarda cifrado.
2. **Los ids pasan a ser UUID (`String`)**, generados en el teléfono con `UUID.randomUUID()`. Así se
   puede crear un registro sin conexión sin chocar con los creados en la web.
3. **Cada fila lleva `updatedAt`, `deletedAt` y `pendingSync`.** Los borrados pasan a ser lógicos: se marcan
   con `deletedAt` en vez de eliminar la fila.
4. **Room sigue siendo la fuente de verdad local.** La app funciona sin internet, y un `SyncWorker` llama
   a `POST /sync` para enviar los cambios locales y recibir los remotos.
5. Las pantallas, estadísticas, alertas y notificaciones **siguen calculándose localmente** como ahora.
   El servidor usa las mismas fórmulas (`MonthlyAnalytics`, `PaymentSchedule`, `buildAlerts`), así que
   la web y la app muestran los mismos números.

---

## 2. Convenciones

| Concepto | Formato | Ejemplo | En Kotlin |
|---|---|---|---|
| Ids | UUID v4 en minúsculas | `"3f0c1c1e-7a5d-4b8e-9a51-2c7f4e0b9d12"` | `UUID.randomUUID().toString()` |
| Montos | número en soles, se redondea a 2 decimales | `120.5` | `Double` |
| Fechas | `YYYY-MM-DD` | `"2026-12-07"` | `LocalDate.ofEpochDay(epochDay).toString()` / `LocalDate.parse(s).toEpochDay()` |
| Meses | `YYYY-MM` | `"2026-12"` | `YearMonth.toString()` / `YearMonth.parse(s)` |
| Marcas de tiempo | milisegundos epoch (UTC) | `1796708301143` | `Long`, `System.currentTimeMillis()` |
| Tipo de gasto | `NECESIDAD` \| `GUSTO` \| `OTRO` | `"GUSTO"` | `ExpenseKind.name` |

- Todas las peticiones y respuestas son JSON (`Content-Type: application/json`).
- Ignora los campos desconocidos al deserializar, porque la API puede agregar campos nuevos.
- Los textos se recortan con `trim()` en el servidor.

### Errores

```json
{ "error": "Datos inválidos", "details": [{ "path": "amount", "message": "Debe ser mayor a 0" }] }
```

| Código | Significado | Qué hacer en la app |
|---|---|---|
| 400 | Validación. `details[].path` indica el campo | Mostrar `message` junto al campo |
| 401 | Token ausente, vencido o inválido | Borrar el token e ir al login |
| 404 | El recurso no existe o es de otro usuario | Refrescar los datos |
| 409 | Duplicado (correo ya registrado, id o categoría repetidos) | Mostrar `error` |
| 500 / 503 | Error del servidor o base caída | Reintentar más tarde con backoff |

### Límites de validación (aplícalos también en los formularios)

| Campo | Regla |
|---|---|
| `email` | correo válido, hasta 255 caracteres; se guarda en minúsculas |
| `password` | 8–72 caracteres |
| `alias` (tarjeta) | obligatorio, hasta 60 |
| `bank` | hasta 60 |
| `lastDigits` | 0 a 4 dígitos (`^\d{0,4}$`) |
| `creditLimit` | ≥ 0 |
| `statementDay`, `paymentDueDay` | entero 1–31 |
| `reminderDaysBefore` | 0–60 |
| `membershipMonth` / `membershipDay` | 1–12 / 1–31, **los dos o ninguno** |
| `membershipReminderDays` | 0–90 |
| `amount` (gasto, ingreso) | > 0 |
| `category` (gasto) | obligatoria, hasta 60 |
| `subcategory` | hasta 60 |
| `description` | hasta 255 |
| `source` (ingreso) | hasta 100 |
| nombre de categoría personalizada | 1–30. No distingue mayúsculas ni tildes: `"Café"` = `"cafe"` |

---

## 3. Autenticación

| Método | Ruta | Body | Respuesta |
|---|---|---|---|
| POST | `/auth/register` | `{ "email", "password", "name"? }` | `201 { user, token, expiresAt }` |
| POST | `/auth/login` | `{ "email", "password" }` | `200 { user, token, expiresAt }` |
| GET | `/auth/me` | — | `200 { user }` |

```json
{
  "user": { "id": "b2f1…", "email": "ana@correo.com", "name": "Ana" },
  "token": "eyJhbGciOiJIUzI1NiJ9…",
  "expiresAt": 1799300000000
}
```

- Envía el token en **todas** las demás peticiones: `Authorization: Bearer <token>`.
- Dura 30 días. Con un 401, o al pasar `expiresAt`, pide el login otra vez.
- Guárdalo en `EncryptedSharedPreferences`, nunca en Room ni en `SharedPreferences` sin cifrar.
- Con correo o contraseña incorrectos, la respuesta es `401 "Correo o contraseña incorrectos"`, sin decir
  cuál de los dos falló.
- **Al cerrar sesión**, borra el token, **vacía las tablas de Room** y borra `lastSyncAt`. Si no,
  los datos de una cuenta se mezclarían con los de la siguiente.

---

## 4. Modelos JSON

### Card
```json
{
  "id": "uuid", "alias": "Visa Oro", "bank": "BCP", "lastDigits": "4821",
  "creditLimit": 8000, "statementDay": 9, "paymentDueDay": 28,
  "requiresMonthlyUse": true, "reminderDaysBefore": 3,
  "membershipMonth": 12, "membershipDay": 12, "membershipReminderDays": 7,
  "createdAt": 1796700000000, "updatedAt": 1796700000000, "deletedAt": null
}
```

### Expense
```json
{
  "id": "uuid", "cardId": "uuid | null", "amount": 120.5, "description": "Wong",
  "date": "2026-12-03", "kind": "NECESIDAD", "category": "Alimentación", "subcategory": "Supermercado",
  "createdAt": 1796700000000, "updatedAt": 1796700000000, "deletedAt": null
}
```
`cardId = null` significa "Efectivo / débito".

### Income
```json
{ "id": "uuid", "amount": 4200, "source": "Sueldo", "date": "2026-12-01",
  "createdAt": 1796700000000, "updatedAt": 1796700000000, "deletedAt": null }
```

### CardMonthStatus (sin id; la clave es `cardId` + `month`)
```json
{ "cardId": "uuid", "month": "2026-12", "markedAsUsed": true, "paid": false,
  "updatedAt": 1796700000000, "deletedAt": null }
```

### CustomCategory (sin id; la clave es `name`)
```json
{ "name": "Hobbies", "updatedAt": 1796700000000, "deletedAt": null }
```

### DTOs en Kotlin (kotlinx.serialization)

```kotlin
@Serializable
data class CardDto(
    val id: String,
    val alias: String,
    val bank: String = "",
    val lastDigits: String = "",
    val creditLimit: Double = 0.0,
    val statementDay: Int,
    val paymentDueDay: Int,
    val requiresMonthlyUse: Boolean = true,
    val reminderDaysBefore: Int = 3,
    val membershipMonth: Int? = null,
    val membershipDay: Int? = null,
    val membershipReminderDays: Int = 7,
    val createdAt: Long? = null,
    val updatedAt: Long,
    val deletedAt: Long? = null,
)

@Serializable
data class ExpenseDto(
    val id: String,
    val cardId: String? = null,
    val amount: Double,
    val description: String = "",
    val date: String,
    val kind: String = "OTRO",
    val category: String,
    val subcategory: String = "",
    val createdAt: Long? = null,
    val updatedAt: Long,
    val deletedAt: Long? = null,
)

@Serializable
data class IncomeDto(
    val id: String,
    val amount: Double,
    val source: String = "",
    val date: String,
    val createdAt: Long? = null,
    val updatedAt: Long,
    val deletedAt: Long? = null,
)

@Serializable
data class CardMonthStatusDto(
    val cardId: String,
    val month: String,
    val markedAsUsed: Boolean,
    val paid: Boolean,
    val updatedAt: Long,
    val deletedAt: Long? = null,
)

@Serializable
data class CustomCategoryDto(val name: String, val updatedAt: Long, val deletedAt: Long? = null)

@Serializable
data class UserDto(val id: String, val email: String, val name: String)

@Serializable
data class AuthResponse(val user: UserDto, val token: String, val expiresAt: Long)

@Serializable
data class ApiErrorDto(val error: String, val details: List<FieldError> = emptyList()) {
    @Serializable data class FieldError(val path: String, val message: String)
}

val ApiJson = Json {
    ignoreUnknownKeys = true
    encodeDefaults = true
}
```

---

## 5. Sincronización: `POST /sync`

Es **el único endpoint que la app necesita** para mantener los datos al día. Con una sola llamada envía
los cambios locales y recibe los del servidor.

### Request

```json
{
  "lastSyncAt": 1796700000000,
  "changes": {
    "cards": [CardDto, …],
    "expenses": [ExpenseDto, …],
    "incomes": [IncomeDto, …],
    "cardMonthStatuses": [CardMonthStatusDto, …],
    "customCategories": [CustomCategoryDto, …]
  }
}
```

- `lastSyncAt`: el `serverTime` que devolvió la sincronización anterior, o `null` la primera vez.
- `changes`: **solo** las filas con `pendingSync = 1`, incluidas las borradas (con `deletedAt`). Cada lista
  es opcional.
- Máximo por petición: 1000 tarjetas, 5000 gastos, 5000 ingresos, 5000 estados y 500 categorías. Si tienes
  más, divídelos en varias llamadas con el mismo `lastSyncAt`.

### Response

```json
{
  "serverTime": 1796700123000,
  "applied":  { "cards": 1, "expenses": 3, "incomes": 0, "cardMonthStatuses": 1, "customCategories": 0 },
  "rejected": [{ "entity": "expenses", "id": "…", "reason": "id en uso" }],
  "changes":  { "cards": [...], "expenses": [...], "incomes": [...], "cardMonthStatuses": [...], "customCategories": [...] }
}
```

- `changes`: todo lo que cambió en el servidor desde `lastSyncAt`, **incluidos los borrados**
  (`deletedAt != null`) y los cambios que hiciste desde la web. Con `lastSyncAt: null` llegan todos los
  datos activos del usuario.
- `serverTime`: guárdalo como el próximo `lastSyncAt`. Lleva un margen de seguridad de 5 s, así que es
  normal recibir otra vez algunos registros. Aplicarlos dos veces no causa problemas.

### Reglas del servidor
1. **Gana la última escritura**: un cambio se aplica solo si su `updatedAt` es **mayor** al guardado.
   Si no, se ignora en silencio: no aparece en `rejected` y lo verás corregido en `changes`.
2. Si un gasto trae un `cardId` que no existe o fue borrado, se guarda como `null` (efectivo).
3. Si un estado mensual trae una tarjeta inexistente, va a `rejected` con `"tarjeta inexistente"`.
4. Si se borra una tarjeta, el servidor pone `cardId = null` en sus gastos y borra sus estados. Esos
   cambios te llegan en `changes`.
5. `"id en uso"` en `rejected` significa que ese UUID pertenece a otro usuario. En la práctica no ocurre
   con `UUID.randomUUID()`.

### Algoritmo en la app

```
sync():
  since   = prefs.lastSyncAt           // null la primera vez
  pending = filas con pendingSync = 1 en las 5 tablas (incluye borradas)
  resp    = POST /sync { lastSyncAt: since, changes: pending }

  en UNA transacción de Room:
    1. aplicar resp.changes, en este orden: cards → customCategories → incomes → expenses → cardMonthStatuses
       para cada registro remoto R:
         L = fila local con la misma clave
         si L == null:
             si R.deletedAt == null → insertar R con pendingSync = 0
         si no, si R.updatedAt > L.updatedAt → sobrescribir L con R, pendingSync = 0
         si no, si R.updatedAt == L.updatedAt → pendingSync = 0 (es el eco de tu propio cambio)
         si no → no tocar (tu versión local es más nueva y saldrá en la próxima sync)
    2. por cada fila enviada en pending:
         UPDATE … SET pendingSync = 0 WHERE clave = ? AND updatedAt = <updatedAt enviado>
         (si el usuario la editó mientras tanto, su updatedAt cambió y sigue pendiente)
    3. opcional: borrar físicamente las filas con deletedAt != null AND pendingSync = 0

  prefs.lastSyncAt = resp.serverTime
  registrar resp.rejected en logs
```

### Cuándo sincronizar
- Justo después del login, con `lastSyncAt = null` y todos los datos locales como pendientes.
- Al abrir la app.
- Unos segundos después de cada cambio local: `OneTimeWorkRequest` con la restricción
  `NetworkType.CONNECTED` y `ExistingWorkPolicy.REPLACE`.
- Cada 15 minutos con `PeriodicWorkRequest` (el mínimo de WorkManager).
- Si la llamada falla por red o con 5xx, devuelve `Result.retry()` para que WorkManager reintente con
  backoff exponencial. Con un 401, desloguea.

### Escrituras locales: siempre así

```kotlin
val now = System.currentTimeMillis()

expenseDao.upsert(expense.copy(updatedAt = now, pendingSync = true))

expenseDao.upsert(expense.copy(deletedAt = now, updatedAt = now, pendingSync = true))

cardDao.upsert(card.copy(deletedAt = now, updatedAt = now, pendingSync = true))
expenseDao.detachCard(cardId, now)
statusDao.deleteForCard(cardId, now)
```

En orden: crear o editar un gasto, borrarlo, y borrar una tarjeta. Al borrar una tarjeta hay que
replicar en local lo que hace el servidor.

```sql
-- expenseDao.detachCard
UPDATE expenses SET cardId = NULL, updatedAt = :now, pendingSync = 1 WHERE cardId = :cardId AND deletedAt IS NULL;
-- statusDao.deleteForCard
UPDATE card_month_status SET deletedAt = :now, updatedAt = :now, pendingSync = 1 WHERE cardId = :cardId AND deletedAt IS NULL;
```

Todas las consultas que alimentan la UI deben filtrar con `WHERE deletedAt IS NULL`.

> La regla "gana la última escritura" usa el reloj del dispositivo. Si la hora del teléfono está muy
> desfasada, sus cambios pueden ganar o perder contra la web cuando no deberían. Con hora automática
> no es un problema.

---

## 6. Endpoints REST (opcionales)

La app puede funcionar solo con `/sync`. Estos endpoints sirven para operaciones en línea puntuales o
para depurar. Todos requieren `Authorization: Bearer`.

### Tarjetas
| Método | Ruta | Body | Respuesta |
|---|---|---|---|
| GET | `/cards` | — | `{ cards: Card[] }` (solo activas, por alias) |
| POST | `/cards` | campos de Card (+ `id` opcional) | `201 { card }` |
| GET | `/cards/{id}` | — | `{ card }` |
| PUT | `/cards/{id}` | **todos** los campos de Card | `{ card }` |
| DELETE | `/cards/{id}` | — | `{ ok: true }` |
| PUT | `/cards/{id}/status` | `{ month, markedAsUsed?, paid? }` | `{ status }` (solo cambia lo enviado) |
| GET | `/cards/overview?today=YYYY-MM-DD` | — | ver abajo |

> `PUT` reemplaza el registro completo: un campo opcional que no envíes vuelve a su valor por defecto.

`/cards/overview` devuelve lo que muestra la pestaña Tarjetas:
```json
{
  "month": "2026-12", "today": "2026-12-07",
  "overviews": [{
    "card": Card, "status": { "markedAsUsed": false, "paid": false },
    "spentThisMonth": 328.7, "availableCredit": 7671.3,
    "nextStatementDate": "2026-12-09", "nextPaymentDate": "2026-12-28", "nextMembershipDate": "2026-12-12",
    "daysToStatement": 2, "daysToPayment": 21,
    "tone": "URGENT | PENDING | CONSUMED | NEUTRAL"
  }],
  "alerts": [{ "type": "PENDING_USAGE | PAYMENT_DUE | MEMBERSHIP_FEE", "cardId": "uuid", "cardAlias": "Visa", "date": "2026-12-09", "daysLeft": 2 }]
}
```

### Gastos
| Método | Ruta | Notas |
|---|---|---|
| GET | `/expenses?month=YYYY-MM&kind=GUSTO&cardId=<uuid\|none>&from=&to=&limit=` | Todos los filtros son opcionales. `cardId=none` = efectivo. Orden: fecha descendente |
| POST | `/expenses` | `{ id?, amount, date, category, kind?, subcategory?, description?, cardId? }` → `201 { expense }` |
| GET / PUT / DELETE | `/expenses/{id}` | DELETE es lógico |
| POST | `/expenses/{id}/restore` | Deshace un borrado |

### Ingresos
`GET /incomes?month=YYYY-MM` · `POST /incomes { id?, amount, source?, date }` · `GET/PUT/DELETE /incomes/{id}` ·
`POST /incomes/{id}/restore`

### Categorías
| Método | Ruta | Respuesta |
|---|---|---|
| GET | `/categories` | `{ catalog: { "Alimentación": ["Supermercado", …], … }, custom: ["Hobbies"] }` |
| POST | `/categories` `{ name }` | `201 { category }` · `409` si existe en el catálogo o en las personalizadas |
| DELETE | `/categories/{name}` | `{ ok: true }` (codifica el nombre con `Uri.encode`) |

### Estadísticas
| Ruta | Devuelve |
|---|---|
| `GET /stats/summary?month=YYYY-MM&today=YYYY-MM-DD` | `{ month, summary, incomes, history }`, igual que la pantalla Resumen |
| `GET /stats/analytics?month=YYYY-MM` | `{ month, summary, previous, byKind, byCategory, bySubcategory, byCard, byWeekday, daily, topDay, largest, trend }`, igual que la pantalla Análisis y lo extra de la web |

`summary` / `MonthSummary`:
```json
{ "month": "2026-12", "totalSpent": 1093.1, "totalIncome": 5371, "daysCounted": 31, "expenseCount": 14,
  "saved": 4277.9, "dailyAverage": 35.26, "savingsRate": 0.796 }
```
`savingsRate` es `null` si no hay ingresos. `byKind` = `{ "NECESIDAD": n, "GUSTO": n, "OTRO": n }`.
`byCategory` trae el top 6 y agrupa el resto en `"Resto"`. `byWeekday` son 7 valores de lunes a domingo.
`daily` es un valor por día del mes.

### Importación masiva (la usa la web: Perfil → Importar desde Excel, con una tabla donde Tipo = «Ingreso» marca los ingresos)
`POST /import` con `{ dryRun, expenses: [...], incomes: [...] }`. Cada gasto o ingreso tiene los mismos campos que en
`POST /expenses` / `POST /incomes`, pero sin `id`. Admite hasta 5000 de cada tipo.

- Omite las filas que ya existen: gastos con la misma fecha, monto, categoría y descripción, e ingresos con la misma fecha,
  monto y fuente. Por eso subir el mismo archivo dos veces no crea duplicados.
- Crea las categorías personalizadas que falten (máx. 30 caracteres).
- Con `dryRun: true` no guarda nada; solo devuelve lo que pasaría.

Respuesta: `{ dryRun, expenses: { received, created, duplicates: [índices] }, incomes: { … }, newCategories: [...] }`.
Los registros importados llegan a la app en el siguiente `/sync`, como cualquier otro cambio. **La app no necesita
llamar a este endpoint.**

---

## 7. Migración de Room (versión 4 → 5)

### 7.1 Cambios en las entidades

| Entidad | Antes | Después |
|---|---|---|
| `CardEntity` | `id: Long` autogenerado | `id: String` (UUID), + `createdAt: Long`, `updatedAt: Long`, `deletedAt: Long?`, `pendingSync: Boolean` |
| `ExpenseEntity` | `id: Long`, `cardId: Long?` | `id: String`, `cardId: String?`, + los 4 campos anteriores |
| `IncomeEntity` | `id: Long` | `id: String`, + los 4 campos |
| `CardMonthStatusEntity` | PK `(cardId: Long, yearMonth)` | `cardId: String`, + `updatedAt`, `deletedAt`, `pendingSync` |
| `CustomCategoryEntity` | PK `name` | + `updatedAt`, `deletedAt`, `pendingSync` |

- `epochDay` se queda igual en Room. Se convierte a `date` solo en el mapper del DTO.
- `pendingSync` con `@ColumnInfo(defaultValue = "0")`. Agrega un índice en `pendingSync` para las
  consultas de sincronización.
- Los modelos de dominio (`CreditCard`, `Expense`…) pasan a `id: String` y las rutas de navegación usan
  `NavType.StringType`.
- Cambiar el tipo de la clave primaria no se puede hacer con `AutoMigration`: hace falta una `Migration`
  manual.

### 7.2 SQL de la migración

1. Cambia las entidades, sube `version = 5` y compila. Room genera
   `app/schemas/com.edwin.controltarjetas.data.local.AppDatabase/5.json`.
2. Copia de ese archivo los `createSql` de cada tabla y de cada índice, reemplazando `${TABLE_NAME}` por el
   nombre real. Así el esquema coincide exactamente con lo que Room valida.
3. La migración pasa los datos a tablas temporales, recrea las tablas y los copia de vuelta, asignando un
   UUID a cada fila y marcándolas como pendientes de sincronizar:

```kotlin
private const val UUID_SQL =
    "lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || " +
        "substr('89ab', 1 + (abs(random()) % 4), 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))"

val MIGRATION_4_5 = object : Migration(4, 5) {
    override fun migrate(db: SupportSQLiteDatabase) {
        val now = System.currentTimeMillis()

        db.execSQL("CREATE TEMP TABLE card_ids AS SELECT id AS oldId, $UUID_SQL AS newId FROM cards")

        db.execSQL(
            """CREATE TEMP TABLE tmp_cards AS SELECT m.newId AS id, alias, bank, lastDigits, creditLimit, statementDay,
               paymentDueDay, requiresMonthlyUse, reminderDaysBefore, membershipMonth, membershipDay, membershipReminderDays
               FROM cards c JOIN card_ids m ON m.oldId = c.id""",
        )
        db.execSQL(
            """CREATE TEMP TABLE tmp_expenses AS SELECT $UUID_SQL AS id, m.newId AS cardId, amount, description, epochDay,
               kind, category, subcategory FROM expenses e LEFT JOIN card_ids m ON m.oldId = e.cardId""",
        )
        db.execSQL("CREATE TEMP TABLE tmp_incomes AS SELECT $UUID_SQL AS id, amount, source, epochDay FROM incomes")
        db.execSQL(
            """CREATE TEMP TABLE tmp_status AS SELECT m.newId AS cardId, yearMonth, markedAsUsed, paid
               FROM card_month_status s JOIN card_ids m ON m.oldId = s.cardId""",
        )
        db.execSQL("CREATE TEMP TABLE tmp_categories AS SELECT name FROM custom_categories")

        listOf("expenses", "card_month_status", "cards", "incomes", "custom_categories")
            .forEach { db.execSQL("DROP TABLE `$it`") }

        // Pega aquí los createSql de 5.json: primero las tablas `cards` e `incomes`, luego `expenses`,
        // `card_month_status` y `custom_categories`, y al final sus índices.
        CREATE_STATEMENTS_FROM_SCHEMA_5.forEach(db::execSQL)

        db.execSQL(
            """INSERT INTO cards (id, alias, bank, lastDigits, creditLimit, statementDay, paymentDueDay, requiresMonthlyUse,
               reminderDaysBefore, membershipMonth, membershipDay, membershipReminderDays, createdAt, updatedAt, deletedAt, pendingSync)
               SELECT id, alias, bank, lastDigits, creditLimit, statementDay, paymentDueDay, requiresMonthlyUse,
               reminderDaysBefore, membershipMonth, membershipDay, membershipReminderDays, $now, $now, NULL, 1 FROM tmp_cards""",
        )
        db.execSQL(
            """INSERT INTO expenses (id, cardId, amount, description, epochDay, kind, category, subcategory, createdAt, updatedAt, deletedAt, pendingSync)
               SELECT id, cardId, amount, description, epochDay, kind, category, subcategory, $now, $now, NULL, 1 FROM tmp_expenses""",
        )
        db.execSQL(
            """INSERT INTO incomes (id, amount, source, epochDay, createdAt, updatedAt, deletedAt, pendingSync)
               SELECT id, amount, source, epochDay, $now, $now, NULL, 1 FROM tmp_incomes""",
        )
        db.execSQL(
            """INSERT INTO card_month_status (cardId, yearMonth, markedAsUsed, paid, updatedAt, deletedAt, pendingSync)
               SELECT cardId, yearMonth, markedAsUsed, paid, $now, NULL, 1 FROM tmp_status""",
        )
        db.execSQL(
            """INSERT INTO custom_categories (name, updatedAt, deletedAt, pendingSync)
               SELECT name, $now, NULL, 1 FROM tmp_categories""",
        )

        listOf("card_ids", "tmp_cards", "tmp_expenses", "tmp_incomes", "tmp_status", "tmp_categories")
            .forEach { db.execSQL("DROP TABLE temp.`$it`") }
    }
}
```

Regístrala con `Room.databaseBuilder(…).addMigrations(MIGRATION_4_5)` y escribe un test con
`MigrationTestHelper` que cree la versión 4 con datos, migre y verifique las relaciones gasto → tarjeta.
La expresión `UUID_SQL` ya se verificó: 2000 de 2000 UUID generados fueron aceptados por el servidor.

### 7.3 Primer inicio de sesión tras actualizar
Todas las filas quedan con `pendingSync = 1` y `lastSyncAt = null`. La primera sincronización sube todo el
historial del teléfono y baja lo que el usuario ya tuviera en la web: las dos fuentes se combinan sin
duplicar, porque cada registro tiene su propio UUID.

---

## 8. Probar la API con curl

```bash
API=https://64-181-171-77.nip.io/api/v1

TOKEN=$(curl -s -X POST $API/auth/login -H 'content-type: application/json' \
  -d '{"email":"tu@correo.com","password":"tu-contraseña"}' | jq -r .token)

curl -s $API/cards -H "authorization: Bearer $TOKEN" | jq

curl -s -X POST $API/expenses -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"amount":12.5,"date":"2026-12-07","category":"Alimentación","subcategory":"Cafetería","kind":"GUSTO"}' | jq

curl -s -X POST $API/sync -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"lastSyncAt":null}' | jq '.serverTime, (.changes | map_values(length))'
```

**Usa una cuenta de prueba propia.** Este servidor es producción y guarda datos reales.

---

## 9. Implementación Android sugerida

**Dependencias:** Retrofit + `retrofit2-kotlinx-serialization-converter`, OkHttp con
`logging-interceptor` (solo en debug), `androidx.security:security-crypto` y `androidx.work:work-runtime-ktx`.

```kotlin
// app/build.gradle.kts
android {
    buildFeatures { buildConfig = true }
    defaultConfig { buildConfigField("String", "API_BASE_URL", "\"https://64-181-171-77.nip.io/api/v1/\"") }
}
```

```kotlin
interface ControlGastosApi {
    @POST("auth/register") suspend fun register(@Body body: RegisterRequest): AuthResponse
    @POST("auth/login") suspend fun login(@Body body: LoginRequest): AuthResponse
    @GET("auth/me") suspend fun me(): MeResponse
    @POST("sync") suspend fun sync(@Body body: SyncRequest): SyncResponse
}

@Serializable data class RegisterRequest(val email: String, val password: String, val name: String = "")
@Serializable data class LoginRequest(val email: String, val password: String)
@Serializable data class MeResponse(val user: UserDto)

@Serializable
data class SyncChanges(
    val cards: List<CardDto> = emptyList(),
    val expenses: List<ExpenseDto> = emptyList(),
    val incomes: List<IncomeDto> = emptyList(),
    val cardMonthStatuses: List<CardMonthStatusDto> = emptyList(),
    val customCategories: List<CustomCategoryDto> = emptyList(),
)

@Serializable data class SyncRequest(val lastSyncAt: Long?, val changes: SyncChanges)

@Serializable data class Rejection(val entity: String, val id: String, val reason: String)

@Serializable
data class SyncResponse(
    val serverTime: Long,
    val applied: Map<String, Int>,
    val rejected: List<Rejection>,
    val changes: SyncChanges,
)

class AuthInterceptor(private val tokens: TokenStore) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val token = tokens.current()
        val request = if (token == null) chain.request()
        else chain.request().newBuilder().header("Authorization", "Bearer $token").build()
        val response = chain.proceed(request)
        if (response.code == 401 && token != null) tokens.onUnauthorized()
        return response
    }
}

val api: ControlGastosApi = Retrofit.Builder()
    .baseUrl(BuildConfig.API_BASE_URL)
    .client(OkHttpClient.Builder().addInterceptor(AuthInterceptor(tokenStore)).build())
    .addConverterFactory(ApiJson.asConverterFactory("application/json".toMediaType()))
    .build()
    .create(ControlGastosApi::class.java)
```

`tokens.onUnauthorized()` debe borrar el token, vaciar Room y `lastSyncAt`, y llevar al login.

Mappers entre Room y DTO (la única conversión no trivial es la fecha):

```kotlin
fun ExpenseEntity.toDto() = ExpenseDto(
    id = id, cardId = cardId, amount = amount, description = description,
    date = LocalDate.ofEpochDay(epochDay).toString(), kind = kind, category = category, subcategory = subcategory,
    createdAt = createdAt, updatedAt = updatedAt, deletedAt = deletedAt,
)

fun ExpenseDto.toEntity() = ExpenseEntity(
    id = id, cardId = cardId, amount = amount, description = description,
    epochDay = LocalDate.parse(date).toEpochDay(), kind = kind, category = category, subcategory = subcategory,
    createdAt = createdAt ?: updatedAt, updatedAt = updatedAt, deletedAt = deletedAt, pendingSync = false,
)
```

---

## 10. Checklist para el equipo móvil

- [ ] `API_BASE_URL` en `BuildConfig`
- [ ] Pantallas de login y registro, con los mensajes de error de la API en cada campo
- [ ] Token en `EncryptedSharedPreferences`; ante un 401, logout completo (token, Room y `lastSyncAt`)
- [ ] Entidades con UUID + `createdAt`/`updatedAt`/`deletedAt`/`pendingSync`, `MIGRATION_4_5` y su test
- [ ] Los DAOs filtran `deletedAt IS NULL`; los borrados son lógicos; borrar una tarjeta desvincula sus gastos
- [ ] Cada escritura local pone `updatedAt = now` y `pendingSync = 1`
- [ ] `SyncWorker` con el algoritmo de §5: al iniciar sesión, al abrir la app, tras cambios y cada 15 min
- [ ] Validaciones de formulario de §2 (por ejemplo, `lastDigits` solo dígitos y membresía con mes y día)
- [ ] Prueba completa: un gasto creado en la app aparece en la web, y al revés; un borrado en la web desaparece en la app
