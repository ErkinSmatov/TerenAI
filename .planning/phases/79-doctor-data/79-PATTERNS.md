# Phase 79: doctor-data - Pattern Map

**Mapped:** 2026-11-22
**Files analyzed:** 27 (новых и изменяемых)
**Analogs found:** 25 / 27

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match |
|---|---|---|---|---|
| `convex/tables/weightEntries.ts` | model | CRUD | `convex/tables/glucoseReadings.ts` | exact |
| `convex/tables/accessLogs.ts` | model | CRUD | `convex/tables/observerLinks.ts` | exact |
| `convex/tables/dailyAggregates.ts` | model | batch | `convex/tables/movementData.ts` | role-match |
| `convex/tables/aggregateRecalcQueue.ts` | model | event-driven | `convex/tables/movementData.ts` | role-match |
| `convex/tables/bloodPressureReadings.ts` (mod) | model | CRUD | `convex/tables/glucoseReadings.ts` | exact |
| `convex/schema.ts` (mod) | config | - | сам файл | exact |
| `convex/utils/resolveRecordedAt.ts` | utility | transform | `convex/utils/resolveEatenAt.ts` | exact |
| `convex/utils/recordWeightEntry.ts` | utility | CRUD | `convex/profiles/updateProfile.ts` (контекст вызова) | partial |
| `convex/aggregates/scheduleDayRecalc.ts` | utility | event-driven | `convex/observers/expirePendingLinks.ts` (scheduler) | partial |
| `convex/aggregates/recalcDay.ts` | service | batch | `convex/observers/expirePendingLinks.ts` + логика `getPatientHistory.ts` | role-match |
| `convex/aggregates/resolveUserTimezone.ts` | utility | request-response | `convex/tables/pushTokens.ts` (источник пояса) | partial |
| `lib/aggregates/computeDayAggregate.ts` | utility | transform | блок агрегации в `convex/observers/getPatientHistory.ts` | exact |
| `lib/observers/shouldLogAccess.ts`, `accessSections.ts` | utility | transform | `lib/observers/linkStatus.ts` | role-match |
| `convex/observers/logAccess.ts` | controller | request-response | `convex/observers/getPatientHistory.ts` (шлюз) + `bloodPressure/createReading.ts` | role-match |
| `convex/observers/getPatientHistory.ts` (mod) | controller | request-response | сам файл | exact |
| `convex/observers/getPatientToday.ts` (mod) | controller | request-response | сам файл | exact |
| `convex/bloodPressure/createReading.ts` (mod) | controller | CRUD | `convex/glucose/createReading.ts` | exact |
| `convex/bloodPressure/deleteReading.ts` (mod) | controller | CRUD | сам файл | exact |
| `convex/bloodPressure/get{Week,Month,All}Readings.ts` (mod) | controller | request-response | `convex/glucose/getWeekReadings.ts` | exact |
| `convex/profiles/updateProfile.ts`, `completeOnboarding.ts` (mod) | controller | CRUD | сами файлы | exact |
| `convex/weights/getHistory.ts` | controller | request-response | `convex/bloodPressure/getAllReadings.ts` | role-match |
| `convex/migrations.ts` (mod) | migration | batch | `backfillMealEatenAt`, `backfillObserverLinkStatus` в нём | exact |
| `convex/users/deleteUser.ts` (mod) | controller | CRUD | сам файл | exact |
| `convex/meals/*`, `glucose/*`, `movement/syncDays.ts` (mod, писатели) | controller | CRUD | `convex/meals/confirmMeal.ts` (scheduler) | role-match |
| `app/app/(add)/bloodPressure.tsx` (mod) + выбор времени | component | request-response | `components/meal/MealTimePicker.tsx` | role-match |
| `app/app/(settings)/weeklyWeighIn.tsx` + график веса | component | request-response | `components/charts/BloodPressureLineChart.tsx` | role-match |
| `app/app/(settings)/observedPatient/[patientId].tsx`, `observedHistory/[patientId].tsx` (mod: вызов logAccess) | component | request-response | `observedPatient/[patientId].tsx` | exact |
| `scripts/verify*.ts` (4 шт.), `package.json` | test | transform | `scripts/verifyEatenAt.ts`, `scripts/verifyLinkStatus.ts` | exact |
| `scripts/checks/doctorData.check.mjs` | test | transform | `scripts/checks/observerGate.check.mjs` | exact |

## Pattern Assignments

### `convex/tables/weightEntries.ts`, `accessLogs.ts`, `dailyAggregates.ts`, `aggregateRecalcQueue.ts` (model)

**Analog:** `convex/tables/glucoseReadings.ts` (экспорт `...Fields` + `defineTable` с именованными индексами), `convex/tables/observerLinks.ts` (validator экспортируется отдельно).

```typescript
// glucoseReadings.ts:1-31
import { defineTable } from "convex/server";
import { v } from "convex/values";
export const glucoseReadingsFields = { userId: v.id("users"), /* ... */ recordedAt: v.number(), /* ... */ };
export const glucoseReadings = defineTable(glucoseReadingsFields)
  .index("byUserId", ["userId"])
  .index("byUserIdAndRecordedAt", ["userId", "recordedAt"]);
```
```typescript
// observerLinks.ts:5-12, 31-35 — validator как отдельный экспорт (для accessSectionValidator)
export const observerLinkStatusValidator = v.union(v.literal("pending"), /* ... */);
export const observerLinks = defineTable(observerLinksFields)
  .index("byObserverId", ["observerId"])
  .index("byObserverAndPatient", ["observerId", "patientId"]);
```
Правила: имена индексов `by<Fields>And<Field>`; комментарии на русском; регистрация в `convex/schema.ts` (импорт + ключ в `defineSchema`, по алфавиту, `schema.ts:1-27`).

### `convex/tables/bloodPressureReadings.ts` (mod, шаг 1 миграции)

Сейчас: поля `userId, systolic, diastolic, pulse?`, один индекс `byUserId`. Шаг 1: добавить `recordedAt: v.optional(v.number())` и `.index("byUserIdAndRecordedAt", ["userId","recordedAt"])` (старый `byUserId` оставить). Шаг 2: убрать `optional`. Образец двухшагового комментария: `convex/tables/observerLinks.ts:14-19` ("Обязателен после backfillObserverLinkStatus").

### `convex/utils/resolveRecordedAt.ts` (utility, transform)

**Analog:** `convex/utils/resolveEatenAt.ts` (весь файл, 21 строка). Скопировать 1:1, переименовать, сообщение `"Invalid recordedAt"`, добавить нижнюю границу (год 2000):
```typescript
export const MAX_CLOCK_SKEW_MS = 5 * 60_000;
export function resolveEatenAt(requested: number | undefined, now: number): number {
  if (requested === undefined) return now;
  if (!Number.isFinite(requested) || requested <= 0 || requested > now + MAX_CLOCK_SKEW_MS) {
    throw new Error("Invalid eatenAt");
  }
  return requested;
}
```
Чистый модуль без `convex/server` (комментарий в шапке файла). Не дублировать `MAX_CLOCK_SKEW_MS`, лучше импортировать из `resolveEatenAt`.

### `convex/bloodPressure/createReading.ts` (mod)

**Analog:** сам файл (стр. 1-40) + `convex/glucose/createReading.ts` (recordedAt). Каркас: `getAuthUserId` -> `Unauthorized`, валидация `isBloodPressureValid`, `try/catch` + `logError("... error", error)` + `throw`, default-экспорт. Изменения: аргумент `recordedAt: v.optional(v.number())`; `const recordedAt = resolveRecordedAt(args.recordedAt, Date.now())`; в insert передавать `recordedAt` явно (не `...args`, иначе в БД попадёт `undefined`-ключ); после insert `await scheduleDayRecalc(ctx, userId, <local date>)`.
```typescript
return await ctx.db.insert("bloodPressureReadings", { userId, ...args });  // текущий код, стр. 31-34
```

### `convex/bloodPressure/deleteReading.ts` (mod)

Каркас стр. 8-24: `get` -> `if (!reading) return` -> `reading.userId !== userId` -> `Forbidden` -> `delete`. Добавить `scheduleDayRecalc` для дня удалённого `reading.recordedAt ?? reading._creationTime` (читать до delete).

### `convex/observers/getPatientToday.ts` / `getPatientHistory.ts` (mod)

**Шлюз (обязателен, первым):**
```typescript
// getPatientHistory.ts:15-20
handler: async (ctx, { patientId, timezoneOffsetMinutes }) => {
  try {
    // Единственная проверка авторизации — до любого чтения данных пациента.
    await assertObserverAccess(ctx, patientId);
```
`getPatientToday.ts:55-61` заменить выборку давления на индекс `byUserIdAndRecordedAt`:
```typescript
.withIndex("byUserId", (q) => q.eq("userId", patientId).gte("_creationTime", startUtc).lt("_creationTime", endUtc))
bloodPressureReadings.sort((a, b) => b._creationTime - a._creationTime);   // -> recordedAt
```
`getPatientHistory.ts:24-117` — текущая логика, которую воспроизводит `computeDayAggregate`; после перевода читает `dailyAggregates` по индексу `byUserIdAndDate`, возвращая тот же shape (`date, mealsCount, calories, steps, distanceMeters, glucose`). Шлюзовая проверка `observerGate.check.mjs` требует, чтобы `await assertObserverAccess(ctx, patientId)` стоял раньше первого `ctx.db`.

### `lib/aggregates/computeDayAggregate.ts` (utility, transform)

**Analog:** `convex/observers/getPatientHistory.ts:68-113` (вынести как есть в чистую функцию).
```typescript
const unit = dayReadings[0].unit;               // dayReadings отсортированы по recordedAt desc
const values = dayReadings.filter((r) => r.unit === unit).map((r) => r.value);
glucose = { unit, average: Math.round((sum / values.length) * 10) / 10,
            min: Math.min(...values), max: Math.max(...values), count: values.length };
calories: Math.round(dayMeals.reduce((sum, meal) => sum + (meal.totalMacros?.calories ?? 0), 0))
```
Фильтр meals: `status` не `error` и не `deleted` (стр. 32-37). Время приёма: `getMealTime` из `@/lib/meals/getMealTime`. Без импортов convex/server.

### `convex/aggregates/scheduleDayRecalc.ts` + `recalcDay.ts`

**Analog scheduler/internal:** `convex/observers/expirePendingLinks.ts`:
```typescript
import { internalMutation } from "../_generated/server";
import { internal } from "../_generated/api";
const expirePendingLinks = internalMutation({
  args: {},
  handler: async (ctx) => {
    try {
      /* ... */
      await ctx.scheduler.runAfter(0, internal.observers.expirePendingLinks.default, {});
      return null;
    } catch (error) {
      logError("expirePendingLinks error", error);
      return null;      // фоновая задача не должна падать повторно
    }
  },
});
```
Ссылка на функцию: `internal.<папка>.<файл>.default`. Ещё примеры `runAfter`: `convex/meals/confirmMeal.ts:58`, `retryProcessDetectedItems.ts:27`. Код `scheduleDayRecalc` (helper с `ctx: MutationCtx`, не функция Convex) приведён в 79-RESEARCH.md Pattern 2. `recalcDay` по Pitfall 3 начинается с `ctx.db.get(userId)`.
Границы дня: `localDayBoundaries(nowMs, tzOffsetMin)` (`convex/utils/localDayBoundaries.ts`) возвращает `{startUtc,endUtc,dateString}`; для даты `dateString` -> `startUtc` использовать то же `Math.floor(localNow/dayMs)`.

### `convex/aggregates/resolveUserTimezone.ts`

Источник пояса сейчас только `convex/tables/pushTokens.ts:5-13` (`timezoneOffsetMinutes: v.number()`, `byUserId` индекс). Профильного поля нет; решение A1 (`profiles.timezoneOffsetMinutes` optional + `syncTimezone`) нуждается в подтверждении. Поля профиля добавляются по образцу `profiles.ts:14-30` (optional, комментарий о трактовке undefined).

### `convex/observers/logAccess.ts` (controller, request-response)

**Analog:** шлюз из `getPatientHistory.ts` + каркас мутации из `bloodPressure/createReading.ts`.
```typescript
// observerAuth.ts:20-35 — единственный шлюз, observerId только из сессии
const observerId = await assertObserverAccess(ctx, patientId);   // первым действием, до ctx.db
```
Вставка по каркасу `mutation({ args, handler: async (ctx, args) => { try {...} catch (error) { logError("logAccess error", error); throw error; } } })`, default-экспорт. Не принимать `observerId`/`patientId` как `v.` в других observer-мутациях (проверка `observerGate.check.mjs:41-48` ищет `(observerId|patientId):\s*v\.` в respond/cancel/revoke; для `logAccess` `patientId: v.id("users")` допустим, как в `getPatientToday`).
Дроссель: чистая `shouldLogAccess` в `lib/observers/shouldLogAccess.ts` (код в RESEARCH), по образцу чистых модулей `lib/observers/linkStatus.ts` (константы времени `*_MS` экспортируются и проверяются в `verifyLinkStatus.ts:15-20`).

### `convex/profiles/updateProfile.ts` / `completeOnboarding.ts` (mod, вес)

```typescript
// updateProfile.ts:10-25
const userId = await getAuthUserId(ctx);
if (userId === null) throw new Error("Unauthorized");
const profile = await ctx.db.query("profiles").filter((q) => q.eq(q.field("userId"), userId)).first();
if (!profile) throw new Error("Profile not found");
await ctx.db.patch(profile._id, args.profile);     // перед patch: recordWeightEntry при смене веса / наличии weightUpdatedAt
```
`completeOnboarding.ts:23-28`: `patch = { hasCompletedOnboarding: true, ...args }`, `ctx.db.patch(profile._id, patch)`; после patch вставить начальную запись веса из `args.data.weight`. Клиентский источник: `weeklyWeighIn.tsx:77-81` шлёт `data: { ...profile.data, weight }` и `weightUpdatedAt: Date.now()`.

### `convex/migrations.ts` (mod)

**Analog:** сам файл, стр. 9-35:
```typescript
export const backfillMealEatenAt = migrations.define({
  table: "meals",
  migrateOne: (_ctx, meal) => {
    if (meal.eatenAt === undefined) return { eatenAt: meal._creationTime };
  },
});
```
Идемпотентность (пропуск уже заполненных), комментарий о фазе/решении перед миграцией, и блок команд `npx convex run migrations:run '{"fn": "migrations:NAME", "dryRun": true}'` в конце файла (стр. 37-49, для prod `--prod`). Для `backfillBloodPressureRecordedAt` после шага 2 схемы нужен `// eslint-disable-next-line @typescript-eslint/no-unnecessary-condition` (стр. 22-23). Счётчик полноты: `convex/meals/countMealsWithoutEatenAt.ts` (клонировать как `countBloodPressureWithoutRecordedAt`).

### `convex/users/deleteUser.ts` (mod)

Повторить блок (стр. 64-70) для каждой новой таблицы; для `accessLogs` два блока (как `observedLinks`/`observingLinks`, стр. 88-103):
```typescript
const observedLinks = await ctx.db.query("observerLinks")
  .withIndex("byObserverId", (q) => q.eq("observerId", userId)).collect();
for (const link of observedLinks) { await ctx.db.delete(link._id); }
```
Вставлять перед `await ctx.db.delete(userId)` (стр. 117). Учесть Pitfall 6 (лимит документов, `take`/пагинация).

### Писатели агрегатов (`meals/*`, `glucose/*`, `movement/syncDays.ts`)

Образец вызова после записи: `convex/movement/syncDays.ts:22-45` (цикл insert/patch по дням; вызвать `scheduleDayRecalc(ctx, userId, day.date)` после ветвления; ключ дня уже локальная строка). `convex/glucose/createReading.ts:34-39` вставка с `recordedAt: Date.now()`. Полный список писателей: RESEARCH Pitfall 4; закрепить статпроверкой.

### Клиент: ввод времени давления (`app/app/(add)/bloodPressure.tsx`)

**Analog:** `components/meal/MealTimePicker.tsx` (Card + WheelPicker + `useThemedStyles(createStyles)`, `useThemeContext`, `getColor`), `buildEatenAt`/`resolveAddDate` из `lib/meals/mealSlots` и `lib/utils/parseLocalDate`.
Текущая форма (`bloodPressure.tsx:19-56`): `useMutation(api.bloodPressure.createReading.default)`, `useState` на поля, `getBloodPressureError`, `void createReading({...}); router.back();`. Добавить `recordedAt` в аргументы. Импорты: `@/components/ui/*`, `@/lib/ui/getColor`, `@/context/ThemeContext`. Места `_creationTime` для замены на `recordedAt ?? _creationTime`: `bloodPressureLog.tsx`, `HomeBloodPressureSummary.tsx`, `BloodPressureLineChart.tsx`.

### Клиент: logAccess в экранах наблюдателя

**Analog:** `app/app/(settings)/observedPatient/[patientId].tsx:107` (`useQuery(api.observers.getPatientToday.default, {...})`; импорт `useQuery` из `convex/react`). Добавить `useMutation(api.observers.logAccess.default)`, вызов в `useEffect` + `setInterval` 15 мин, ошибки через `tryCatch`/`logError`, не блокировать экран.

### `scripts/verify*.ts` и `scripts/checks/doctorData.check.mjs`

**Analog verify:** `scripts/verifyEatenAt.ts` (`import assert from "node:assert/strict"`, импорт через алиасы `@/convex/utils/...`, `@/lib/...`; без фреймворка; плоские assert-блоки с комментарием-заголовком; `assert.throws(() => ..., /Invalid eatenAt/)`).
**npm-скрипты** (`package.json:22-35`): `"script:verifyX": "ts-node -r tsconfig-paths/register scripts/verifyX.ts"`; для tz-зависимых префикс `TZ=Europe/Berlin` (так у `verifyEatenAt`).
**Analog check:** `scripts/checks/observerGate.check.mjs`: `readFileSync` + `assert.ok(src.includes(...), "файл: сообщение")`, проверка порядка `indexOf("await assertObserverAccess(ctx, patientId)") < indexOf("ctx.db", indexOf("handler:"))`, финальный `console.log("...: OK")`.

## Shared Patterns

### Авторизация мутации/запроса пользователя
**Source:** `convex/bloodPressure/deleteReading.ts:8-16`
**Apply to:** все новые мутации (`getHistory`, `syncTimezone`)
```typescript
const userId = await getAuthUserId(ctx);   // from "@convex-dev/auth/server"
if (userId === null) throw new Error("Unauthorized");
```

### Шлюз наблюдателя
**Source:** `convex/utils/observerAuth.ts:20-35`
**Apply to:** `logAccess`, любые чтения данных пациента (в т.ч. агрегатов)

### Обработка ошибок
**Source:** `convex/bloodPressure/createReading.ts:34-37`; фоновые задачи: `expirePendingLinks.ts` (возврат `null`)
```typescript
} catch (error) { logError("<модуль> <функция> error", error); throw error; }
```
`import logError from "@/lib/utils/logError";`

### Экспорты и ссылки
Функции Convex: `export default`; обращение `api.<папка>.<файл>.default` / `internal.<папка>.<файл>.default`.

### Двухшаговая миграция
**Source:** `convex/migrations.ts` + `convex/tables/observerLinks.ts:14-19` + `convex/meals/countMealsWithoutEatenAt.ts`
**Apply to:** `bloodPressureReadings.recordedAt` (порядок: давление -> вес -> агрегаты).

### Чистые модули для verify
Без импорта `convex/server`/`_generated` (`resolveEatenAt.ts:1-3`), путь через алиас `@/`.

### Язык и качество
Комментарии и тексты UI на русском (CLAUDE.md); `npx tsc --noEmit` и `npx eslint .` должны оставаться чистыми.

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| `convex/aggregates/scheduleDayRecalc.ts` (дебаунс через очередь) | utility | event-driven | Дебаунсящего планировщика нет; есть лишь самопланирование `runAfter(0)` и разовый `runAfter` в `confirmMeal`. Использовать Pattern 2 из RESEARCH |
| `convex/aggregates/resolveUserTimezone.ts` | utility | request-response | Серверного источника пояса пациента нет, кроме `pushTokens`; `profiles.syncTimezone` новый (подтвердить A1) |
| График веса (`weightEntries`) | component | request-response | Аналогов по весу нет; ориентир `BloodPressureLineChart.tsx` (Skia/SVG), планировщик читает его при выполнении |

## Metadata

**Analog search scope:** `convex/` (tables, utils, observers, bloodPressure, glucose, movement, profiles, users, migrations, crons), `scripts/`, `scripts/checks/`, `app/app/(add)`, `app/app/(settings)`, `components/meal`
**Files scanned:** ~35
**Pattern extraction date:** 2026-11-22
