# API v1: Control de Gastos

Backend compartido por la web y la app Android. Todas las rutas devuelven JSON.

- Base: `https://<tu-dominio>/api/v1`
- Autenticación: `Authorization: Bearer <token>` (móvil) o la cookie `cg_session` (web).
- Montos en soles como número (`120.5`). Fechas `YYYY-MM-DD`, meses `YYYY-MM`.
  Marcas de tiempo (`createdAt`, `updatedAt`, `deletedAt`) en **milisegundos epoch**.
- Ids: UUID v4. La app puede generarlos (`UUID.randomUUID()`) para crear registros sin conexión.
- Errores: `{ "error": "mensaje", "details": [{ "path": "amount", "message": "..." }] }`
  con 400 (validación), 401 (sin sesión), 404, 409 (duplicado) o 500.

## Autenticación

| Método | Ruta | Body | Respuesta |
|---|---|---|---|
| POST | `/auth/register` | `{ email, password (8–72), name? }` | `201 { user, token, expiresAt }` |
| POST | `/auth/login` | `{ email, password }` | `{ user, token, expiresAt }` |
| POST | `/auth/logout` | — | `{ ok }` (borra la cookie web) |
| GET | `/auth/me` | — | `{ user: { id, email, name } }` |

El token dura `SESSION_DAYS` días (30 por defecto). Guárdalo en `EncryptedSharedPreferences`
y, cuando recibas un 401, vuelve a pedir el login.

## Recursos

### Tarjetas
| Método | Ruta | Notas |
|---|---|---|
| GET | `/cards` | `{ cards: Card[] }` (solo activas) |
| POST | `/cards` | Body `CardInput` (+ `id` opcional) → `201 { card }` |
| GET/PUT/DELETE | `/cards/{id}` | El DELETE deja los gastos de la tarjeta como "Efectivo / débito" (`cardId = null`) |
| PUT | `/cards/{id}/status` | `{ month, markedAsUsed?, paid? }` → `{ status }` |
| GET | `/cards/overview?today=YYYY-MM-DD` | Las tarjetas con consumo del mes, próximas fechas, `tone` y `alerts` |

`CardInput`: `alias*`, `bank`, `lastDigits` (0–4 dígitos), `creditLimit`, `statementDay*` (1–31),
`paymentDueDay*` (1–31), `requiresMonthlyUse` (true), `reminderDaysBefore` (3),
`membershipMonth` + `membershipDay` (ambos o ninguno), `membershipReminderDays` (7).

### Gastos
| Método | Ruta | Notas |
|---|---|---|
| GET | `/expenses?month=&from=&to=&kind=&cardId=&limit=` | `cardId=none` devuelve los gastos sin tarjeta |
| POST | `/expenses` | `{ id?, amount*, date*, category*, kind (NECESIDAD\|GUSTO\|OTRO), subcategory, description, cardId }` |
| GET/PUT/DELETE | `/expenses/{id}` | DELETE es lógico |
| POST | `/expenses/{id}/restore` | Deshace un borrado |

### Ingresos
`GET /incomes?month=`, `POST /incomes { id?, amount*, source, date* }`, `GET/PUT/DELETE /incomes/{id}`,
`POST /incomes/{id}/restore`.

### Categorías personalizadas
`GET /categories` → `{ catalog: { "Alimentación": ["Supermercado", …], … }, custom: ["Hobbies"] }`,
`POST /categories { name }` (409 si ya existe, sin distinguir mayúsculas ni tildes),
`DELETE /categories/{name}`.

### Estadísticas
| Ruta | Devuelve |
|---|---|
| `GET /stats/summary?month=&today=` | La pantalla **Resumen**: `summary` (totalSpent, totalIncome, saved, dailyAverage, savingsRate, expenseCount), `incomes` del mes y `history` mes a mes |
| `GET /stats/analytics?month=` | La pantalla **Análisis**: `summary`, `previous`, `byKind`, `byCategory` (top 6 + "Resto"), `bySubcategory`, `byCard`, `byWeekday` (lun→dom), `daily`, `topDay`, `largest`, `trend` (6 meses) |

Las fórmulas son las mismas de `MonthlyAnalytics.kt` (promedio diario sobre los días del mes,
ahorro = ingresos − gastos, tasa = ahorro / ingresos).

## Sincronización offline (`POST /sync`)

Pensado para que Room siga siendo la fuente local y se sincronice cuando haya conexión.

```json
{
  "lastSyncAt": 1765000000000,
  "changes": {
    "cards":            [{ "id": "uuid", "alias": "Visa", "statementDay": 20, "paymentDueDay": 5, "updatedAt": 1765..., "deletedAt": null }],
    "expenses":         [{ "id": "uuid", "cardId": "uuid|null", "amount": 12.5, "date": "2026-12-07", "category": "Alimentación", "kind": "GUSTO", "updatedAt": 1765..., "deletedAt": null }],
    "incomes":          [],
    "cardMonthStatuses":[{ "cardId": "uuid", "month": "2026-12", "markedAsUsed": true, "paid": false, "updatedAt": 1765... }],
    "customCategories": [{ "name": "Hobbies", "updatedAt": 1765..., "deletedAt": null }]
  }
}
```

Respuesta:

```json
{
  "serverTime": 1765000123000,
  "applied":  { "cards": 1, "expenses": 3, "incomes": 0, "cardMonthStatuses": 1, "customCategories": 0 },
  "rejected": [{ "entity": "expenses", "id": "…", "reason": "id en uso" }],
  "changes":  { "cards": [...], "expenses": [...], "incomes": [...], "cardMonthStatuses": [...], "customCategories": [...] }
}
```

Reglas:
1. **Envía** cada registro creado, editado o borrado desde la última sincronización. Un borrado es el
   registro con `deletedAt` (no lo elimines físicamente de Room hasta que se haya sincronizado).
2. **Gana la última escritura**: el servidor aplica un cambio solo si su `updatedAt` es mayor al guardado.
3. **Recibe** en `changes` todo lo modificado en el servidor desde `lastSyncAt`, incluidos los borrados
   (`deletedAt != null`). Aplícalos con la misma regla de `updatedAt` y guarda `serverTime` como el próximo
   `lastSyncAt`. Con `lastSyncAt: null` recibes todos los datos activos (primer inicio de sesión).
4. Puede llegar de vuelta un registro que acabas de enviar. Como su `updatedAt` es igual al local, ignóralo.
5. Un `cardId` desconocido en un gasto se guarda como `null`. Un estado de tarjeta inexistente se rechaza.

### Cambios necesarios en la app Android

- Room: cambiar los ids `Long autoGenerate` por `String` UUID, y agregar `updatedAt`, `deletedAt`
  (y `createdAt` donde aplique) en `cards`, `expenses`, `incomes`, `card_month_status` y `custom_categories`.
  `epochDay` se convierte a/desde `date` con `LocalDate.ofEpochDay(...).toString()`.
- Los DAOs deben filtrar `deletedAt IS NULL` y hacer soft-delete en lugar de `@Delete`.
- Para migrar los datos existentes, asigna un UUID a cada fila y haz una primera sincronización con
  `lastSyncAt: null` y todos los registros en `changes`.
- Un `WorkManager` periódico, o lanzado al reconectarse, llama a `/sync`.
