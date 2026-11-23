# Фаза 80: TerenDesk — карта паттернов

**Составлено:** 2026-11-23
**Файлов проанализировано:** 24 (бэкенд CalYo и каркас TerenDesk)
**Аналогов найдено:** 17 / 24

Репозиторий `/Users/smatov/GitLab/TerenDesk` пуст (каркас генерируют `create-next-app` и `shadcn`). Аналогов для его файлов нет, брать паттерны из RESEARCH.md.

## Классификация файлов

| Новый/изменяемый файл | Роль | Поток данных | Ближайший аналог | Качество |
|---|---|---|---|---|
| `convex/doctor/gateway.ts` | middleware (wrapper) | request-response | `convex/utils/observerAuth.ts` (+ `convex-helpers/validators` как единственное использование библиотеки) | role-match |
| `convex/doctor/auth/*.ts` (getMyStage, completeRegistration, beginTotpEnrollment, confirmTotpEnrollment, verifyTotp) | controller (mutation/query) | request-response | `convex/observers/redeemCode.ts` | exact (по лимитам и `{ok:false}`) |
| `convex/doctor/*` (будущие, Фазы 81+) | controller | CRUD + аудит | `convex/observers/logAccess.ts`, `getPatientToday.ts` | role-match |
| `convex/admin/*.ts` (listPending, verifyDoctor, rejectDoctor, resetTotp, linkClinic, setRole, createClinic) | controller | CRUD | `convex/doctors/createDoctor.ts` | role-match |
| `convex/admin/createPlatformAdmin.ts` (internal) | controller | CRUD | `convex/doctors/createDoctor.ts` | exact |
| `convex/tables/clinics.ts`, `doctorTotp.ts`, `doctorSessions.ts`, `platformAdmins.ts`, `auditEvents.ts` | model | CRUD | `convex/tables/accessLogs.ts`, `doctors.ts` | exact |
| `convex/tables/doctors.ts` (изменение) | model | CRUD | сам файл | exact |
| `convex/tables/accessLogs.ts` (изменение: `channel`, `outcome`) | model | CRUD | сам файл | exact |
| `convex/schema.ts` (изменение) | config | — | сам файл | exact |
| `convex/auth.ts` (изменение: Password, `createOrUpdateUser`, пропуск `profiles`) | config | request-response | сам файл | exact |
| `convex/doctor/ResendDoctorOTP.ts` (verify + reset) | service (email) | event-driven | `convex/ResendOTP.ts` | exact |
| `convex/rateLimit.ts` (изменение: лимиты signUp, TOTP) | config | — | сам файл | exact |
| `convex/utils/totpCrypto.ts` | utility | transform | `convex/utils/otp.ts` | partial |
| `convex/users/deleteUser.ts`, `purgeUserRows.ts` (каскад новых таблиц) | service | batch | сами файлы | exact |
| `convex/migrations.ts` (при необходимости) | migration | batch | сам файл | exact |
| `scripts/checks/doctorGate.check.mjs` | test (статика) | transform | `scripts/checks/observerGate.check.mjs` | exact |
| `package.json` (скрипт `check:doctorGate`, vitest) | config | — | сам файл | exact |
| `vitest.config.ts`, `convex/**/*.test.ts` | test | — | нет (unit-тестов в CalYo нет) | нет |
| TerenDesk: каркас Next.js, `proxy.ts`/`middleware.ts`, `app/**`, `lib/convexApi.ts`, shadcn | component/config | request-response | нет (репозиторий пуст) | нет |

## Назначение паттернов

### `convex/tables/{clinics,doctorTotp,doctorSessions,platformAdmins,auditEvents}.ts` (model, CRUD)

**Аналог:** `convex/tables/accessLogs.ts` (журнал, только id, тип, время) и `convex/tables/doctors.ts`.

**Паттерн** (accessLogs.ts, целиком):
```typescript
import { defineTable } from "convex/server";
import { v } from "convex/values";

export const accessSectionValidator = v.union(v.literal("meals"), /* ... */);

export const accessLogsFields = {
  observerId: v.id("users"),
  patientId: v.id("users"),
  section: accessSectionValidator,
  accessedAt: v.number(),
};

export const accessLogs = defineTable(accessLogsFields)
  .index("byObserverIdAndPatientIdAndSectionAndAccessedAt", ["observerId","patientId","section","accessedAt"])
  .index("byPatientIdAndAccessedAt", ["patientId", "accessedAt"])
  .index("byObserverId", ["observerId"]);
```
Соглашения: экспорт `xxxFields` и `defineTable(...)`, комментарий-ссылка на решение (D-xx) в шапке, имена индексов `byFieldAndField`. Для `auditEvents` индексы `byActorAndAt`/`byTargetAndAt`; для `doctorSessions` `bySessionId`; для `doctorTotp` `byUserId` (как `doctors.byUserId`).

**Изменение `doctors.ts`** (строки 5-10): сейчас
```typescript
export const doctorsFields = {
  userId: v.id("users"), fullName: v.string(), clinic: v.string(),
  status: v.union(v.literal("pending"), v.literal("verified")),
};
```
Новые поля только `v.optional`; в union `status` добавить `rejected`. Внимание: `observerSummary.ts:43-50` передаёт `{ status, clinic }` в `resolveDoctorBadge`; проверить тип `resolveDoctorBadge` на exhaustive-обработку нового литерала (метка только при `verified`).

**Подключение в `schema.ts`** (строки 1-30): импорт `import { x } from "./tables/x"` и запись в алфавитном порядке внутри `defineSchema({ ...authTables, ... })`.

### `convex/doctor/gateway.ts` (middleware, request-response)

**Аналог:** `convex/utils/observerAuth.ts` (единственная точка проверки, actor из сессии).

**Паттерн шлюза** (строки 20-37):
```typescript
export async function assertObserverAccess(
  ctx: QueryCtx | MutationCtx,
  targetUserId: Id<"users">
): Promise<Id<"users">> {
  const observerId = await getAuthUserId(ctx);
  if (observerId === null) throw new Error("Unauthorized");

  const links = await ctx.db
    .query("observerLinks")
    .withIndex("byObserverAndPatient", (q) =>
      q.eq("observerId", observerId).eq("patientId", targetUserId)
    )
    .collect();
  if (!links.some(isActiveLink)) throw new Error("Forbidden");
  return observerId;
}
```
Правила для переноса: `userId` только из сессии, `collect` вместо `first` по связям, wrapper вызывает `assertObserverAccess` до первого `ctx.db` по данным пациента. Но отказ врача по D-14/RESEARCH Pitfall 1 возвращается значением `{ ok:false, code }` после записи аудита, а не `throw` (иначе аудит откатится); `throw Unauthorized` допустим только при отсутствии JWT.

**Важно:** `convex-helpers` `customQuery/customMutation/customCtx` в коде CalYo ещё не используются (только `partial` из `convex-helpers/validators`, например `convex/mealItems/updateMealItem.ts:4`). Готового аналога wrapper-а нет, использовать RESEARCH.md Pattern 2 и Code Examples, проверить сигнатуры прототипом в Wave 0.

**Паттерн получения sessionId** (RESEARCH): `getAuthSessionId` из `@convex-dev/auth/server` (0.0.90), рядом с `getAuthUserId` (как в `observerAuth.ts:1`).

### `convex/doctor/auth/*.ts` (controller, request-response)

**Аналог:** `convex/observers/redeemCode.ts` (rate limit + возврат `{ok:false}` вместо `throw` после списания лимитов).

**Импорты** (строки 1-6, 13):
```typescript
import { getAuthUserId } from "@convex-dev/auth/server";
import { mutation, type MutationCtx } from "../_generated/server";
import { v } from "convex/values";
import logError from "@/lib/utils/logError";
import { rateLimiter } from "../rateLimit";
```

**Результат с кодами** (строки 22-60): тип `RedeemResult = { ok:true,... } | { ok:false; error: Code }`; функция `failureCharged(...)` возвращает значение, не бросает, "чтобы счётчики лимитеров остались". Тот же приём для TOTP-ошибок и аудита отказов.

**Структура мутации** (строки 95-110):
```typescript
const redeemCode = mutation({
  args: { code: v.string(), supportsPending: v.optional(v.boolean()) },
  handler: async (ctx, args): Promise<RedeemResult> => {
    try {
      const observerId = await getAuthUserId(ctx);
      if (observerId === null) throw new Error("Unauthorized");
      ...
```
Каждая функция: `export default`, `try { ... } catch (error) { logError("name error", error); throw error; }`. Не логировать `otpauth://` URI и коды (RESEARCH Pitfall 7).

**Статическая гарантия:** `observerGate.check.mjs:48-56` проверяет, что между `rateLimiter.limit` и `} catch` нет `throw new Error(`. Аналогичную проверку заложить для `gateway.ts` (между записью аудита отказа и `return`).

### `convex/admin/createPlatformAdmin.ts` (internal controller)

**Аналог:** `convex/doctors/createDoctor.ts` (целиком, 52 строки).

```typescript
import { v } from "convex/values";
import { internalMutation } from "../_generated/server";
import logError from "@/lib/utils/logError";

// Вызывается только вручную администратором, клиенту недоступна (internal), D-11:
// npx convex run doctors/createDoctor:default '{...}'
const MAX_LEN = 200;

const createDoctor = internalMutation({
  args: { userId: v.id("users"), fullName: v.string(), ... },
  handler: async (ctx, args) => {
    try {
      const fullName = args.fullName.trim();
      if (fullName.length === 0 || fullName.length > MAX_LEN) throw new Error("Invalid doctor data");
      const user = await ctx.db.get(args.userId);
      if (!user) throw new Error("User not found");
      const existing = await ctx.db.query("doctors")
        .withIndex("byUserId", (q) => q.eq("userId", args.userId)).first();
      if (existing) { await ctx.db.patch(existing._id, data); return existing._id; }
      return await ctx.db.insert("doctors", data);
    } catch (error) { logError("createDoctor error", error); throw error; }
  },
});
export default createDoctor;
```
Паттерны: upsert по индексу `byUserId`, `MAX_LEN` и trim для валидации (ASVS V5), комментарий с командой `npx convex run`. Существующий `createDoctor` расширить аргументами (или оставить для Фаз 78-79 без изменений, так как те строки живут на пациентских аккаунтах, RESEARCH Q2). Тот же шаблон для `createClinic`, но публичные админские мутации идут через `adminFunction` wrapper.

### `convex/doctor/ResendDoctorOTP.ts` (service, event-driven)

**Аналог:** `convex/ResendOTP.ts` (целиком).

```typescript
import { Email } from "@convex-dev/auth/providers/Email";
import { Resend as ResendAPI } from "resend";
import generateNumericToken from "./utils/otp";

export const ResendOTP = Email({
  id: "resend-otp",
  apiKey: process.env.AUTH_RESEND_KEY,
  maxAge: 60 * 15,
  generateVerificationToken() { return generateNumericToken(4); },
  async sendVerificationRequest({ identifier: email, provider, token }) {
    const resend = new ResendAPI(provider.apiKey);
    const { error } = await resend.emails.send({
      from: "TerenAI <sign-in@terenaiapp.com>", to: [email],
      subject: `Вход в TerenAI`, text: "Ваш код: " + token,
    });
    if (error) throw new Error(JSON.stringify(error));
  },
});
```
Отличия для врача: `id: "doctor-verify"` / `"doctor-reset"`, `generateNumericToken(8)` из `convex/utils/otp.ts` (параметр `length` уже есть), русский текст письма, отправитель по решению Q3. Импорт `../utils/otp` из `convex/doctor/`.

### `convex/auth.ts` (изменение, config)

**Провайдеры** (строки 23-76): добавить `Password({ id: "doctor-password", verify, reset, profile, validatePasswordRequirements })` в массив `providers`. Занятые id: `"password"` и `"phone-review"` (оба `ConvexCredentials`, строки 44, 65), `resend-otp`.

**Callbacks** (строки 77-91): сейчас только `afterUserCreatedOrUpdated`, создающий пустой `profiles` каждому пользователю:
```typescript
async afterUserCreatedOrUpdated(ctx: MutationCtx, { userId }) {
  const profile = await ctx.db.query("profiles").filter((q) => q.eq(q.field("userId"), userId)).first();
  if (profile === null) await ctx.db.insert("profiles", { userId, ...profilesConfig.defaultValues });
},
```
Решение Pitfall 4: пропуск для `args.provider.id` врача. Обратите внимание: в `afterUserCreatedOrUpdated` аргумент `provider` доступен в `args`. `createOrUpdateUser` (Pattern 1) в проекте отсутствует: аналога нет, дефолтную логику линковки нужно воспроизвести по `node_modules/@convex-dev/auth/dist/server/implementation/users.js`.

**Аналог создания пользователя без email:** `convex/testing/getOrCreateReviewerPhoneUser.ts:15-25` (`ctx.db.insert("users", {...})` плюс `profiles`).

### `convex/rateLimit.ts` (изменение)

**Паттерн** (строки 5-62): запись в объект `new RateLimiter(components.rateLimiter, {...})` с русским комментарием про ключ и защиту от обхода:
```typescript
observerCodeRedeem: { kind: "fixed window", rate: 10, period: HOUR },
observerCodeGlobal: { kind: "fixed window", rate: 300, period: HOUR },  // без key, один счётчик на деплоймент
```
Новые: `doctorSignUp` (ключ email), `doctorSignUpGlobal` (без key, как `otpSendGlobal`), `doctorTotpFail` (ключ `userId`, 5 за 15 минут, `MINUTE` нужно определить рядом с `DAY`), `doctorEmailSend`. Использование: `rateLimiter.limit(ctx, "name", { key })` как в `redeemCode.ts`.

### `convex/tables/accessLogs.ts` (изменение)

Добавить `channel: v.optional(v.union(v.literal("app"), v.literal("web")))` и `outcome: v.optional(...)` в `accessLogsFields`. Существующий `logAccess.ts:30-35` (`ctx.db.insert("accessLogs", {observerId, patientId, section, accessedAt})`) остаётся валидным благодаря optional. Контракт: `accessSectionValidator` синхронизирован с `ACCESS_SECTIONS` в `lib/observers/accessLog.ts` — при новых разделах менять оба места.

### `convex/users/deleteUser.ts`, `purgeUserRows.ts` (изменение, каскад)

**Паттерн удаления по индексу** (`deleteUser.ts:132-138`):
```typescript
const doctorRows = await ctx.db.query("doctors")
  .withIndex("byUserId", (q) => q.eq("userId", userId)).collect();
for (const doctor of doctorRows) await ctx.db.delete(doctor._id);
```
Добавить `doctorTotp`, `doctorSessions`, `platformAdmins` по тому же шаблону. Для больших таблиц (`auditEvents` по актору) использовать батч-механизм `purgeBatch`: тип `PurgeTarget` и `switch` в `purgeUserRows.ts:9-35`, плюс `v.literal` в args (строки 67-73) и массив `purgeTargets` в `deleteUser.ts`. Решение: удалять ли `auditEvents` при удалении аккаунта (журнал безопасности), принять в плане; CI-проверка запрещает `ctx.db.delete` по `auditEvents` и `accessLogs` в `convex/doctor/**` и `convex/admin/**`, `purgeUserRows` в эту область не входит.

### `scripts/checks/doctorGate.check.mjs` (test, static)

**Аналог:** `scripts/checks/observerGate.check.mjs` (121 строка).

**Шаблон** (строки 1-20):
```javascript
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const read = (p) => readFileSync(p, "utf8");

for (const f of [...]) {
  const src = read(f);
  const gate = src.indexOf("await assertObserverAccess(ctx, patientId)");
  assert.ok(gate >= 0, `${f}: нет await assertObserverAccess(ctx, patientId)`);
  const handler = src.indexOf("handler:");
  const firstDb = src.indexOf("ctx.db", handler);
  assert.ok(firstDb === -1 || gate < firstDb, `${f}: шлюз должен быть раньше первого чтения ctx.db`);
}
```
Идиомы для копирования: фильтр комментариев (строки 12-15: `split("\n").filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))`), запрет аргументов актора регулярным выражением (строки 35-43: `/(observerId|patientId):\s*v\./`, добавить `userId|doctorId`), запрет `ctx.db.delete` (строка 28), проверка отсутствия `throw new Error(` между `rateLimiter.limit` и `} catch` (строки 48-56), финальный `console.log("...: OK")`. Для обхода файлов `convex/doctor/**` и `convex/admin/**` использовать `readdirSync(..., { recursive: true })` (в observerGate файлы перечислены вручную). Скрипты запуска в `package.json` для checks не заведены (раздел `scripts` содержит `lint`, `tsc`, `script:*`): заведение `check:doctorGate` — новое, соблюдать префикс `script:` либо добавить `check:*` и описать в плане.

### `convex/utils/totpCrypto.ts` (utility, transform)

**Аналог (частичный):** `convex/utils/otp.ts`:
```typescript
import { RandomReader, generateRandomString } from "@oslojs/crypto/random";
export default function generateNumericToken(length = 4): string {
  const random: RandomReader = { read(bytes) { crypto.getRandomValues(bytes); } };
  return generateRandomString(random, "0123456789", length);
}
```
Паттерн: чистая утилита без `ctx`, `export default`, `crypto.getRandomValues` из WebCrypto (доступен в Convex-рантайме). AES-256-GCM через `crypto.subtle`, ключ из `process.env.TOTP_ENC_KEY`, AAD = userId (RESEARCH Pattern 3).

### `convex/migrations.ts` (при необходимости)

**Паттерн** (строки 9-33): `migrations.define({ table, migrateOne })`, идемпотентность, русский комментарий с номером фазы и D-xx. Нужна только если новое поле `doctors` придётся сделать обязательным; по плану Фазы 80 все поля optional, миграции не требуются.

## Общие паттерны

### Единственная точка авторизации, актор только из сессии
**Источник:** `convex/utils/observerAuth.ts:20-37`, `scripts/checks/observerGate.check.mjs:35-43`
**Применять к:** `gateway.ts`, все функции `convex/doctor/**` и `convex/admin/**`. `userId`, `doctorId`, `observerId` не принимаются аргументами.

### Обработка ошибок и логирование
**Источник:** `convex/observers/logAccess.ts:44-47`
```typescript
} catch (error) {
  logError("logAccess error", error);
  throw error;
}
```
**Применять к:** каждой публичной и internal функции. Исключение: после списания лимитера/записи аудита не бросать, возвращать `{ ok:false, code }` (`redeemCode.ts`).

### Журнал: только id, тип, время
**Источник:** `convex/tables/accessLogs.ts:13-23`, `logAccess.ts:30-35`
**Применять к:** `auditEvents`, расширенный `accessLogs`. Без значений медданных, паролей, кодов, TOTP-URI.

### Экспорт функций
Convex-функции экспортируются через `export default` в файле с именем функции (`createDoctor`, `logAccess`, `redeemCode`), вызов `internal.testing.getOrCreateReviewerPhoneUser.default`. Модули врача и админа в `convex/doctor/` и `convex/admin/` следуют тому же стилю; в `gateway.ts` именованные экспорты билдеров допустимы.

### Валидация
**Источник:** `convex/doctors/createDoctor.ts:7-24`: `v.*` в args плюс `trim()` и `MAX_LEN` в обработчике. Дополнительно zod (RESEARCH) в `profile()` Password-провайдера и в Server Actions TerenDesk.

### Rate limiting
**Источник:** `convex/rateLimit.ts`, `convex/observers/redeemCode.ts` (импорт `rateLimiter`, вызов `rateLimiter.limit`). Ключ не должен быть "сам секрет" (см. комментарий к `observerCodeGuess`, строки 15-20), глобальный лимит без key.

### Пути импорта
`@/lib/...` для общего кода (`@/lib/utils/logError`, `@/lib/observers/linkStatus`), относительные `../_generated/server`, `../utils/...` внутри `convex/`.

## Аналог не найден

| Файл | Роль | Поток | Причина |
|---|---|---|---|
| `convex/doctor/gateway.ts` (сам механизм `customQuery`/`customMutation`) | middleware | request-response | В коде нет ни одного вызова `customQuery/customMutation/customCtx`; брать RESEARCH.md Pattern 2, проверить прототипом (A4) |
| `convex/auth.ts` `createOrUpdateUser` | callback | CRUD | Кастомного callback нет; использовать `users.js` из `@convex-dev/auth@0.0.90` как образец (RESEARCH Pattern 1) |
| `vitest.config.ts`, `*.test.ts` в CalYo | test | — | Unit-тестов нет (только `scripts/checks/*.check.mjs`); Wave 0 создаёт инфраструктуру |
| Все файлы TerenDesk (`app/**`, `proxy.ts`/`middleware.ts`, `lib/convexApi.ts`, server actions, shadcn-компоненты) | component/route | request-response | Репозиторий пуст; RESEARCH Pattern 5 и 6, UI-SPEC фазы (`80-UI-SPEC.md`) |

## Метаданные

**Область поиска аналогов:** `convex/` (auth, observers, doctors, tables, utils, users, testing, migrations), `scripts/checks/`, `package.json`, `/Users/smatov/GitLab/TerenDesk` (пуст)
**Просмотрено файлов:** ~22
**Дата извлечения:** 2026-11-23
