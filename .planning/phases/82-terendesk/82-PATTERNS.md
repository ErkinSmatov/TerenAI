# Phase 82: TerenDesk (список пациентов и карточка) - Pattern Map

**Mapped:** 2026-11-27
**Files analyzed:** 33 (CalYo 17, TerenDesk 16)
**Analogs found:** 28 / 33 (5 без аналога, см. раздел ниже)

Репозитории: CalYo = `/Users/smatov/GitLab/CalYo` (Convex), TerenDesk = `/Users/smatov/GitLab/TerenDesk` (Next.js 16). Пути без префикса относятся к репозиторию из заголовка группы.

## File Classification

### CalYo (Convex)

| New/Modified File | Role | Data Flow | Closest Analog | Match |
|---|---|---|---|---|
| `lib/doctor/trafficLight.ts` (+ `.test.ts`) | utility (чистый модуль) | transform | `lib/observers/accessLog.ts` | role-match |
| `convex/doctor/gateway.ts` (изменить `accessPatient`, добавить helper дедупа) | middleware | request-response + audit | сам файл + `convex/observers/logAccess.ts` | exact |
| `convex/doctor/patients/list.ts` | controller (мутация) | request-response, read + audit | `convex/doctor/connect/listPending.ts` (список), `connect/cancel.ts` (мутация + writeAudit) | role-match |
| `convex/doctor/patients/get.ts` | controller (мутация) | request-response, read + audit | `convex/observers/getPatientHistory.ts` (выборка), `connect/cancel.ts` (билдер) | role-match |
| `convex/doctor/notes/{list,create,update,remove}.ts` | controller (мутации) | CRUD | `convex/doctor/connect/cancel.ts` | role-match |
| `convex/utils/doctor/*.ts` (хелперы выборок: seriesBuilder, mealFeed, statusInputs) | utility | transform / read | `convex/aggregates/resolveUserTimezone.ts` | role-match |
| `convex/tables/doctorNotes.ts` + правка `convex/schema.ts` | model | CRUD | `convex/tables/weightEntries.ts`, `accessLogs.ts` | exact |
| `convex/tables/auditEvents.ts` (литералы `patient_list_viewed`, `note_*`, `meta.rows`) | model | event-driven | сам файл | exact |
| `convex/tables/accessLogs.ts` и `lib/observers/accessLog.ts` (секция `notes`, если вводится) | model | event-driven | сами файлы | exact |
| `convex/users/purgeUserRows.ts` (target `doctorNotesAsPatient`) | utility | batch | сам файл | exact |
| `convex/users/deleteUser.ts` (добавить target в `purgeTargets`) | service | batch | сам файл (стр. 133-147) | exact |
| `convex/rateLimit.ts` (опц. лимитер `doctorRead`) | config | request-response | записи `connectCodeAttempt`, `connectNewNumbers` | exact |
| `convex/test.fixtures.ts` (сид пациента с данными) | test | - | `seedPatientLink`, `seedAppUser` | exact |
| `convex/doctor/patients/*.test.ts`, `convex/doctor/notes/*.test.ts` | test | request-response | `convex/doctor/connect/list.test.ts` | exact |
| `convex/doctor/patients/noPhoto.test.ts` | test | request-response | `convex/connect/pii.test.ts` | exact |

### TerenDesk (Next.js)

| New/Modified File | Role | Data Flow | Closest Analog | Match |
|---|---|---|---|---|
| `app/(cabinet)/patients/page.tsx` (расширить) | route (RSC) | request-response | сам файл | exact |
| `app/(cabinet)/patients/[id]/page.tsx` | route (RSC) | request-response | `app/(cabinet)/patients/page.tsx` | role-match |
| `app/actions/patients.ts` | controller (Server Actions) | request-response | `app/actions/connect.ts` | exact |
| `lib/convexApi.ts` + `lib/convexApi.manifest.json` + `lib/convexApi.test.ts` | config | - | сами файлы | exact |
| `lib/usePolling.ts` + `lib/pollingSchedule.ts` (+ тест) | hook | polling | `ConnectWizard.tsx` (стр. 82-142) | partial |
| `components/patients/PatientList.tsx`, `PatientRow.tsx` | component | request-response | `components/patients/PendingList.tsx` | role-match |
| `components/patients/StatusBadge.tsx` | component | transform | `STATUS_CLASS` в `PendingList.tsx` | role-match |
| `components/patients/PatientCard.tsx`, `ProfileTile`, `StateTile` | component | request-response | `components/cabinet/VerifiedEmpty.tsx` (плитка) | partial |
| `components/patients/Notes.tsx` | component | CRUD | `PendingList.tsx` (AlertDialog + useTransition + toast) | role-match |
| `components/patients/ChartTile.tsx`, `MealFeed.tsx` | component | transform | нет | none |
| `lib/patientLabels.ts` (русские тексты причин/статусов) | utility | transform | `lib/labels.ts`, `lib/connectErrors.ts` | role-match |
| `components/ui/{chart,textarea,progress,toggle-group}.tsx` | component (shadcn) | - | существующие `components/ui/*` через `shadcn add` | n/a |

## Pattern Assignments

### `convex/doctor/patients/get.ts` и `list.ts` (controller, request-response + audit)

**Аналоги:** билдер и отказ значением: `convex/doctor/connect/cancel.ts`; выборка рядов: `convex/observers/getPatientHistory.ts`; список с `take(MAX+1)`/`truncated`: `convex/doctor/connect/listPending.ts`.

**Билдер и BOLA** (`convex/doctor/connect/cancel.ts` стр. 1-17 + `gateway.ts` 153-169). Для `get`: `await accessPatient(...)` обязан стоять раньше первого `ctx.db` (R5), `patientId: v.id("users")`, актор только `ctx.gate.userId` (R3).
```typescript
import { v } from "convex/values";
import { verifiedDoctorMutation, writeAudit } from "../gateway";

export default verifiedDoctorMutation({
  name: "doctor/connect/cancel",
  args: { connectionId: v.id("phoneConnections") },
  handler: async (ctx, args) => {
    const row = await ctx.db.get(args.connectionId);
    if (row === null || row.doctorUserId !== ctx.gate.userId) {
      return { ok: false as const, code: "not_found" as const };   // нейтральный отказ значением
    }
    ...
    return { ok: true as const };
```
Адаптация для `get`: `const access = await accessPatient(ctx, ctx.gate, args.patientId, ...); if (!access.ok) return access;` первой строкой handler.

**Выборка дневных агрегатов в поясе пациента** (`convex/observers/getPatientHistory.ts` стр. 1-9, 22-40):
```typescript
import { localDateKey } from "@/lib/aggregates/dayKey";
import { resolveUserTimezone } from "../aggregates/resolveUserTimezone";
...
const patientOffset = await resolveUserTimezone(ctx, patientId);
const now = Date.now();
const todayKey = localDateKey(now, patientOffset);
const fromKey = localDateKey(now - (HISTORY_DAYS - 1) * dayMs, patientOffset);
const rows = await ctx.db
  .query("dailyAggregates")
  .withIndex("byUserIdAndDate", (q) => q.eq("userId", patientId).gte("date", fromKey).lte("date", todayKey))
  .order("desc").collect();
return rows.map((r) => ({ date: r.date, mealsCount: r.mealsCount, calories: r.calories,
  steps: r.steps ?? null, glucose: r.glucose ?? null, bloodPressure: r.bloodPressure ?? null, weight: r.weight ?? null }));
```
Это явный белый список полей; копировать стиль для `meals` (D-04: никаких `...doc`, только `name`, `eatenAt` через `getMealTime`, `totalMacros`, `confirmedItems`-вес суммарно; `photoStorageId` и `mealItems` не отдавать). Не копировать: `assertObserverAccess` (бросает `throw`) и `try/catch logError ... throw error` (в шлюзе отказ значением).

**Время приёма** (`lib/meals/getMealTime.ts`): `meal.eatenAt ?? meal._creationTime`. Только `status === "done"`. Тип приёма: `MEAL_SLOTS` из `lib/meals/mealSlots.ts` (breakfast/lunch/dinner/other; подписи Завтрак/Обед/Ужин/Другое, в UI-SPEC «Перекус»; правило окон утвердить, Pitfall 7 RESEARCH).

**Индексы для сырых рядов** (схемы таблиц): `glucoseReadings.byUserIdAndRecordedAt`, `bloodPressureReadings.byUserIdAndRecordedAt`, `weightEntries.byUserIdAndRecordedAt`, `movementData.byUserIdAndDate`, `meals.byUserIdAndEatenAt`. Для окна 24 ч светофора и 7-дневных графиков: `.withIndex(..., q => q.eq("userId", id).gte("recordedAt", from)).take(N)` (потолок против CGM, Pitfall 2). Профиль: `profiles` через индекс `byUserId` (`first()`), цели `profile.targets` {calories, carbs, protein, fat}; поля `data.{sex,birthDate,height,weight,goalTrack}`. Цели шагов в схеме нет.

**Список (`list.ts`)**: активные связи врача без `accessPatient` на строку (аудит D-03 одним событием). Выбор связей по индексу `observerLinks.byObserverId` (`.withIndex("byObserverId", q => q.eq("observerId", ctx.gate.userId))`), группировка по `patientId`, фильтр `isActiveLink` и `pickEffectiveLink` из `lib/observers/linkStatus.ts` (образец: `convex/observers/getObservedPatients.ts`). Потолок и `truncated` как в `listPending.ts`:
```typescript
const MAX_ROWS = 200;
const rows = await ctx.db.query("phoneConnections")
  .withIndex("byDoctorUserId", (q) => q.eq("doctorUserId", ctx.gate.userId))
  .take(MAX_ROWS + 1);
const truncated = rows.length > MAX_ROWS;
...
return { ok: true as const, truncated, connections };
```
Заметка: `listPending` проверяет `ctx.gate.doctor?.status` сам, потому что `doctorQuery`; новые функции используют `verifiedDoctorMutation` (R7 запрещает `verifiedDoctorQuery`), проверка не нужна.

**Аудит** (`writeAudit` из `gateway.ts` 121-131; пример `cancel.ts` стр. 53-58):
```typescript
await writeAudit(ctx, {
  event: "connect_cancelled",
  actorUserId: ctx.gate.userId,
  targetUserId,
  meta: { fn: "doctor/connect/cancel", fromStatus: row.status },
});
return { ok: true as const };
```
R4: после `writeAudit(` до ближайшего `return` нет `throw`. R6: в файлах с `accessLogs`/`auditEvents` запрещены `ctx.db.delete/patch/replace`, только `insert`.

---

### `convex/doctor/gateway.ts`: дедуп аудита (D-02, D-03)

**Аналог:** `convex/observers/logAccess.ts` стр. 25-48 (индекс + `shouldLogAccess`) и `lib/observers/accessLog.ts` (константа 15 минут).

Текущий `accessPatient` (стр. 153-169) пишет `accessLogs` на каждый вызов. Заменить на сигнатуру с массивом секций и дедупом (одна проверка связи, цикл по секциям):
```typescript
// Источник дедупа: convex/observers/logAccess.ts 28-47
const last = await ctx.db
  .query("accessLogs")
  .withIndex("byObserverIdAndPatientIdAndSectionAndAccessedAt", (q) =>
    q.eq("observerId", observerId).eq("patientId", patientId).eq("section", section))
  .order("desc").first();
if (shouldLogAccess(last?.accessedAt, now)) {
  await ctx.db.insert("accessLogs", { observerId, patientId, section, accessedAt: now });
}
```
Импорт: `import { shouldLogAccess } from "@/lib/observers/accessLog";`. В шлюзе писать `channel: "web"`, `outcome: "granted"`. `denied` писать всегда (иначе перебор id не виден) либо со своим дедупом; не `throw` после insert. Существующие вызовы `accessPatient` (`grep -rn accessPatient convex/doctor`) нужно проверить при смене сигнатуры; тест `gateway.test.ts` расширить (два подряд вызова = 1 granted, через 15 мин = 2).

**Событие «открыл список»**: `accessLogs.patientId` обязателен, поэтому идёт в `auditEvents` (`convex/tables/auditEvents.ts`): новый литерал в `auditEventValidator` (стиль стр. 24-29: `v.literal("connect_matched")`) и `rows: v.optional(v.number())` в `auditMetaValidator` (стр. 33-41). Дедуп: по индексу `byActorUserIdAndAt` (`.order("desc").take(k)` и поиск события) или новый индекс `byActorUserIdAndEventAndAt`.

---

### `convex/doctor/notes/{list,create,update,remove}.ts` (controller, CRUD)

**Аналог:** `convex/doctor/connect/cancel.ts` (стр. 1-17, 53-58): `verifiedDoctorMutation`, нейтральный `not_found` для чужой/несуществующей строки, `writeAudit` без текста, отказ значением.

Для каждой операции: `accessPatient(...)` (D-10, активная связь) первой, затем `note.clinicId === ctx.gate.doctor!.clinicId`; update/remove дополнительно `note.authorUserId === ctx.gate.userId`, иначе `{ ok: false, code: "not_author" }`. Аудит: `note_created/updated/deleted`, `targetUserId` = пациент, `meta: { fn }`, текст не писать. Проверка текста на сервере: trim, 1..2000.
Файл `doctorNotes` содержит `ctx.db.delete` (remove) и обращается к `auditEvents`: R6 запрещает delete/patch/replace в файлах, которые работают с `auditEvents`/`accessLogs`. Поэтому `remove.ts` и `update.ts` писать аудит через `writeAudit` (импорт из шлюза не триггерит правило, т.к. строка `auditEvents` не встречается в самом файле; проверить прогоном `npm run check:doctorGate`).

---

### `convex/tables/doctorNotes.ts` (model, CRUD)

**Аналог:** `convex/tables/weightEntries.ts` (полный файл) и `accessLogs.ts` (индексы).
```typescript
import { defineTable } from "convex/server";
import { v } from "convex/values";

export const weightEntriesFields = {
  userId: v.id("users"),
  weight: v.number(),
  recordedAt: v.number(),
};
export const weightEntries = defineTable(weightEntriesFields).index("byUserIdAndRecordedAt", ["userId", "recordedAt"]);
```
Стиль: экспорт `xxxFields` + `xxx = defineTable(xxxFields).index(...)`; регистрация в `convex/schema.ts` (импорт сверху, запись в `defineSchema`, см. стр. 3, 24, 28, 49). Поля: `patientId`, `authorUserId`, `clinicId` (v.id("clinics")), `text`, `createdAt`, `updatedAt` optional. Индексы `byPatientIdAndCreatedAt`, `byAuthorUserId` (имена в стиле `byXAndY`).

---

### `convex/users/purgeUserRows.ts` и `convex/users/deleteUser.ts` (batch)

**Аналог:** сами файлы. Добавить `"doctorNotesAsPatient"` в 3 места: union `PurgeTarget` (стр. 9-14), `switch` в `purgeBatch` (стр. 23-54), `v.union` аргументов `purgeUserRows` (стр. 66-74); и в `purgeTargets` в `deleteUser.ts` (стр. 133-139).
```typescript
case "weightEntries":
  rows = await ctx.db
    .query("weightEntries")
    .withIndex("byUserIdAndRecordedAt", (q) => q.eq("userId", userId))
    .take(PURGE_BATCH);
  break;
```
Для заметок: `.withIndex("byPatientIdAndCreatedAt", q => q.eq("patientId", userId)).take(PURGE_BATCH)`. Решить судьбу заметок, где удаляемый пользователь автор (A7 RESEARCH): минимум пометить, но не удалять заметки чужих пациентов. Расширить `convex/users/deleteUser.test.ts`, если есть.

---

### `lib/doctor/trafficLight.ts` (utility, transform)

**Аналог:** `lib/observers/accessLog.ts` (чистый модуль без convex/react, константы + функция, комментарий-шапка).
```typescript
// Чистый модуль без зависимостей от convex/react-native.
export const ACCESS_LOG_THROTTLE_MS = 15 * 60_000;
export function shouldLogAccess(lastAccessedAt: number | undefined, now: number): boolean {
  return lastAccessedAt === undefined || now - lastAccessedAt >= ACCESS_LOG_THROTTLE_MS;
}
```
Соглашения: время аргументом (детерминизм), импорт в Convex через алиас `@/lib/...`, тест рядом `*.test.ts`. Пороги в одном файле; значения не придумывать (ждут утверждения, RESEARCH раздел «Пороги»). Каркас функции дан в RESEARCH «Code Examples».

---

### `convex/rateLimit.ts` (config, опционально `doctorRead`)

**Аналог:** запись `connectCodeAttempt` (стр. 111-115): ключ doctorUserId, fixed window.
```typescript
connectCodeAttempt: { kind: "fixed window", rate: 30, period: HOUR },
```
Использование (`convex/doctor/connect/startPhone.ts` стр. 59-65): `const res = await rateLimiter.limit(ctx, name, { key }); if (!res.ok) return { ok: false as const, code: "rate_limited" as const };`. R9: без `throws: true`, без `throw` после `rateLimiter.limit(`.

---

### Тесты CalYo

**Аналог для convex-test:** `convex/doctor/connect/list.test.ts` стр. 1-48: `makeTest()`, `seedDoctorAccount(t, { email, twoFactor: "valid", withClinic: true })`, `asSession(t, userId, sessionId)`, хелперы `m`/`q`, `vi.useFakeTimers()` + `vi.setSystemTime(NOW)`, `anyApi.doctor.<group>`.
```typescript
const api = anyApi.doctor.connect;
const m = async (as: Sess, ref: unknown, args: Any): Promise<Any> =>
  (await as.mutation(ref as never, args as never)) as unknown as Any;
async function setup() {
  const t = makeTest();
  const d = await seedDoctorAccount(t, { email: "d@x.kz", twoFactor: "valid", withClinic: true });
  return { t, d, as: asSession(t, d.userId, d.sessionId) };
}
```
Связь «active»: `seedPatientLink(t, d.userId, "active")` из `convex/test.fixtures.ts` стр. 86-104 (возвращает `patientId`); расширить фикстуры для данных пациента (glucose/BP/weight/movement/meals с `photoStorageId`). Для второго врача той же клиники: `seedDoctorAccount` с общей клиникой (проверить опции в `SeedDoctorOpts`, стр. 7-18).

**Тест «фото не утекают» (`noPhoto.test.ts`):** образец `convex/connect/pii.test.ts` стр. 54-58 и 68-76:
```typescript
function expectClean(label: string, value: unknown, needles: string[]) {
  const s = JSON.stringify(value);
  for (const n of needles) expect(s.includes(n), `${label} содержит ${n}`).toBe(false);
}
const dump = async (t: T) =>
  await t.run(async (ctx) => ({ audit: await ctx.db.query("auditEvents").collect() /* ... */ }));
```
Сканировать ответ `get`, `auditEvents`, `accessLogs` на `photoStorageId`, id хранилища, `mealItems`.

---

### `app/actions/patients.ts` (controller, Server Actions)

**Аналог:** `TerenDesk/app/actions/connect.ts` (полностью). Копировать: `"use server"`, zod-валидация, `callMutation(api.x.y, args)`, единый тип исхода и маппинг отказов шлюза.
```typescript
"use server";
import { z } from "zod";
import { api } from "@/lib/convexApi";
import { callMutation, callQuery } from "@/lib/convexServer";
import { routeForStage } from "@/lib/stage";

export type ConnectOutcome<T> =
  | { ok: true; data: T }
  | { ok: false; message: string; attemptsLeft?: number }
  | { redirect: string };
const idSchema = z.string().min(1).max(64);

function toFailure(result: Failure): ConnectOutcome<never> {
  switch (result.code) {
    case "unauthenticated": case "2fa_required": case "session_expired":
      return { redirect: routeForStage({ ok: false, code: result.code }) };
    case "not_verified": case "not_doctor_account": case "no_doctor_profile": case "no_clinic":
      return { redirect: "/" };
    default:
      return { ok: false, message: connectMessage(result.code, ...) };
  }
}
```
Различия для этой фазы: (1) опрос НЕ вызывает `revalidatePath` (в `toConnectOutcome(..., revalidate=false)`), мутации заметок вызывают (RESEARCH Pattern 5); (2) `no_active_link` маппить в код для клиента (`not_found` на первой загрузке, «Доступ закрыт» при опросе, Pitfall 4); (3) невалидный `patientId` ловить и отдавать «Пациент не найден»; (4) тип ответа `ConnectOutcome` лучше обобщить (вынести в общий модуль) или завести `PatientOutcome` с той же формой; (5) не логировать аргументы и ответы (`lib/convexServer.ts`: комментарий про персональные данные).
Приведение id: `id.data as PhoneConnectionId` -> завести `PatientId = string & { __table: "users" }` (в `convexApi.ts` уже есть `UserId`).

---

### `lib/convexApi.ts`, `lib/convexApi.manifest.json`, `lib/convexApi.test.ts`

**Аналог:** сами файлы. Для каждой публичной функции добавить в `api` ссылку (`makeFunctionReference<"mutation", Args, Result>("doctor/patients/get:default")`) и результат-тип с `Denied`:
```typescript
cancel: makeFunctionReference<"mutation", { connectionId: PhoneConnectionId }, CancelConnectionResult>(
  "doctor/connect/cancel:default"),
export type CancelConnectionResult = Denied | { ok: true } | { ok: false; code: "not_found" };
```
Группа должна быть двухуровневой (комментарий «тест обходит ровно два уровня»): новая группа `patients: { list, get }` и `notes: { list, create, update, remove }`. Манифест: имена `doctor/patients/get:default` и т.д., отсортированы без дублей. В `convexApi.test.ts` обновить `toHaveLength(23)` на новое число. Контракт сверяет `scripts/checks/doctorApiContract.check.mjs` в CalYo (`npm run check:doctorApi`).

---

### `app/(cabinet)/patients/page.tsx` (расширить) и `app/(cabinet)/patients/[id]/page.tsx`

**Аналог:** `app/(cabinet)/patients/page.tsx` (весь файл). Сохранить: `metadata`, проверку `callQuery(api.doctor.getMyProfile)` и редиректы по `routeForStage`, `PendingScreen`/`RejectedScreen`, блок `PendingList` и `ConnectWizard`.
```typescript
const profile = await callQuery(api.doctor.getMyProfile, {});
if (!profile.ok) redirect(routeForStage(profile));
if (profile.status === "pending") return <PendingScreen profile={profile} />;
if (profile.status === "rejected") return <RejectedScreen />;
```
Заголовки: `text-[28px] leading-[1.2] font-semibold text-[#0A0D12]` (h1), `text-xl leading-[1.2] font-semibold` (h2). Текущий текст блока в странице «Ожидают подтверждения», UI-SPEC требует «Ожидают согласия»; пустое состояние сейчас `VerifiedEmpty` («Пациентов пока нет»), UI-SPEC даёт новые тексты. Первая загрузка списка/карточки: `callMutation(api.patients.list, {})` на сервере и передача `initialData` в клиентский компонент опроса. Для `[id]`: `params` в Next 16 асинхронные, сверяться с `node_modules/next/dist/docs` (AGENTS.md TerenDesk).

---

### `lib/usePolling.ts` (hook, polling)

**Аналог (частичный):** `components/patients/ConnectWizard.tsx` стр. 82-142: ref на таймер, `useEffect(() => stopPolling, [stopPolling])` для очистки, флаг `inFlight`, обработка `"redirect" in result`.
```typescript
const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
const stopPolling = useCallback(() => {
  if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
}, []);
useEffect(() => stopPolling, [stopPolling]);
...
const result = await getConnectionStateAction(id);
if (timerRef.current === null) return;               // опрос остановлен во время запроса
if ("redirect" in result) { stopPolling(); router.replace(result.redirect); return; }
```
Отличия (RESEARCH Pattern 5): `setTimeout`-цепочка после ответа (не `setInterval`), пауза на `document.hidden`, немедленный запрос на `visibilitychange`, backoff до 120 с после 3 ошибок, данные в `useState` (не `router.refresh`). Логику расписания вынести в чистую функцию `lib/pollingSchedule.ts` для vitest (стиль чистых модулей: `lib/stage.ts` + `stage.test.ts`, `lib/connectErrors.ts` + `.test.ts`).

---

### `components/patients/PatientList.tsx`, `PatientRow.tsx`, `StatusBadge.tsx`

**Аналог:** `components/patients/PendingList.tsx` (таблица shadcn + статус-бейдж).
```typescript
"use client";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
const STATUS_CLASS: Record<PendingConnectionRow["status"], string> = {
  awaiting_install: "bg-[#F4F5F7] text-[#0A0D12]",
  expired: "bg-[#FEE2E2] text-[#B42318]",
};
<span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${STATUS_CLASS[c.status]}`}>
const dateFormat = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long" });
```
Бейдж светофора: тот же приём `Record<Status, string>` для классов, цвета и иконки из UI-SPEC (`CircleCheck`, `TriangleAlert`, `OctagonAlert`, `CircleOff` из lucide-react; `bg-[#DCFCE7] text-[#166534]` и т.д.). Бейдж 14px/600 (в аналоге `text-xs`, заменить на `text-sm`). Строка `className="h-14"` в аналоге; UI-SPEC требует min 64px и кликабельную `<a>` (`next/link`). Типы строк импортировать из `@/lib/convexApi` (как `PendingConnectionRow`). Подписи вынести в `lib/` по образцу `lib/labels.ts` (`Record<..., string>` + функция).

---

### `components/patients/Notes.tsx` (component, CRUD)

**Аналог:** `PendingList.tsx` стр. 1-60 и 85-135: `useTransition`, вызов Server Action, обработка трёх исходов, `toast`, `AlertDialog` для удаления, `Loader2` в кнопке.
```typescript
const [pending, startTransition] = useTransition();
function cancel(connectionId: string) {
  startTransition(async () => {
    const result = await cancelConnectionAction(connectionId);
    if ("redirect" in result) { router.replace(result.redirect); return; }
    if (!result.ok) { toast.error(result.message); return; }
    toast.success("Подключение отменено");
    router.refresh();
  });
}
const DESTRUCTIVE = "h-11 rounded-full border-[#B42318] bg-white px-5 font-semibold text-[#B42318] hover:bg-[#FEF3F2]";
<AlertDialogAction onClick={() => cancel(c.connectionId)}>
  {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
```
Отличия: без `router.refresh()` (состояние в `useState`, черновик не теряется, UI-SPEC); фокус по умолчанию на «Отмена» (в Radix AlertDialog `AlertDialogCancel` получает фокус по умолчанию; проверить), текст ошибок из UI-SPEC Copywriting.

---

### `components/patients/ChartTile.tsx`, `MealFeed.tsx`

Аналога нет. Графики на `recharts` через shadcn `chart` (`npx shadcn@latest add chart textarea progress toggle-group`, после human-verify установки пакета). Плитку оформить как `VerifiedEmpty`: `rounded-[32px] bg-[#F7F7F7] p-8 text-[#0A0D12] shadow-sm` (UI-SPEC: padding 24px, т.е. `p-6`), заголовок `text-xl leading-[1.2] font-semibold`, вспомогательный `text-base ... text-[#5B6270]`. Остальное по UI-SPEC и RESEARCH (Don't Hand-Roll: ReferenceArea, accessibilityLayer; `isAnimationActive={false}`).

## Shared Patterns

### Шлюз врача и статические правила (R1-R9)
**Источник:** `convex/doctor/gateway.ts`, `scripts/checks/doctorGate.check.mjs`
**Применять:** все файлы `convex/doctor/**`.
- R1: `query/mutation` из `_generated/server` только в `gateway.ts`; функции создаются билдерами `verifiedDoctorMutation` и т.п.
- R2: каждый `.ts` под `convex/doctor/**` (кроме `*.test.ts`) обязан иметь `export default <builder>(...)`; хелперы класть в `convex/utils/doctor/*` или `lib/doctor/*`.
- R3: нельзя принимать `userId/observerId/actorUserId/doctorId` аргументами (`patientId` допустим).
- R4: нет `throw` между `writeAudit(` и `return`.
- R5: `await accessPatient(` только в `verifiedDoctorMutation` и раньше первого `ctx.db`.
- R6: нет `ctx.db.delete/patch/replace` в файлах с `auditEvents/accessLogs`.
- R8: нет `console.log`.
- R9 (лимитеры, подключение): нет `throws: true`, нет `throw` после `rateLimiter.limit(`.
Проверка: `npm run check:doctorGate`, `npm run check:doctorApi`, `node scripts/checks/doctorData.check.mjs` (синхронность `ACCESS_SECTIONS` и `accessSectionValidator`).

### Отказ значением
**Источник:** `gateway.ts` стр. 133-151, `connect/cancel.ts`
**Применять:** все новые функции врача.
```typescript
return { ok: false as const, code: "not_found" as const };   // нейтрально, без throw
return { ok: true as const, /* белый список полей */ };
```

### Нейтральные ответы и BOLA
**Источник:** `convex/utils/observerAuth.ts` стр. 25-38 (`hasActiveObserverLink`: `collect()` пары + `isActiveLink`), `convex/doctor/connect/cancel.ts` (`row.doctorUserId !== ctx.gate.userId` -> `not_found`).
**Применять:** `get`, все заметки, список (выборка по `observerId = ctx.gate.userId`).

### Аудит: только id и тип события
**Источник:** `convex/tables/auditEvents.ts` (строго типизированный `auditMetaValidator`, свободных полей нет), `accessLogs.ts` (комментарий: без значений данных, ASVS V7).
**Применять:** аудит списка, карточки, заметок. Новые поля meta добавлять явно и optional.

### Server Action: исход и редиректы
**Источник:** `TerenDesk/app/actions/connect.ts` (`ConnectOutcome`, `toFailure`, `toConnectOutcome`, `idSchema`).
**Применять:** все Server Actions фазы; клиентская сторона всегда проверяет `"redirect" in result`, затем `!result.ok`.

### Клиентский вызов Convex только с сервера
**Источник:** `TerenDesk/lib/convexServer.ts` (`import "server-only"`, токен из httpOnly cookie, `callMutation`/`callQuery` возвращают `Denied` при отсутствии токена).
**Применять:** опрос и RSC-первая загрузка. Браузер Convex не вызывает (D-01).

### Стиль UI
**Источник:** `PendingList.tsx`, `VerifiedEmpty.tsx`, `app/(cabinet)/patients/page.tsx`: Tailwind со значениями `[#hex]`, h1 `text-[28px] leading-[1.2] font-semibold`, pill-кнопки `h-11 rounded-full`, русские тексты, `toast` из sonner.

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| `convex/doctor/patients/get.ts` (часть: чтение сырых рядов с `take` и даунсэмплингом) | controller | read | в `convex/doctor/**` нет функций чтения данных пациента; берётся выборка из `observers/getPatientHistory.ts` (только агрегаты) |
| Дедуп 15 минут для `auditEvents` (список) | middleware | event-driven | дедуп есть только для `accessLogs`; индекс `byActorUserIdAndAt` есть, паттерн собрать по `logAccess.ts` |
| `components/patients/ChartTile.tsx` | component | transform | графиков в TerenDesk нет, `recharts`/`chart` не установлены |
| `components/patients/MealFeed.tsx` | component | transform | аналогов ленты/группировки по дням нет |
| `lib/usePolling.ts` | hook | polling | только частичный аналог (`setInterval` в `ConnectWizard`); `setTimeout`-цепочка, visibility и backoff нужно писать с нуля, опираясь на RESEARCH Pattern 5 |

## Замечания для планировщика

- `accessPatient` меняет сигнатуру: найти всех вызывающих (`grep -rn "accessPatient(" convex`) и обновить тесты `convex/doctor/gateway.test.ts`.
- `convexApi.test.ts` жёстко проверяет число функций (23): обновлять вместе с манифестом.
- Тексты `PendingList`/`page.tsx` («Ожидают подтверждения» против «Ожидают согласия» в UI-SPEC) и `VerifiedEmpty` расходятся с UI-SPEC: решить в плане, ломать ли существующие строки.
- Пороги светофора, цель шагов, лимитер чтения, правила «Перекус», имя пациента без PII (Pitfall 9): открытые вопросы RESEARCH, нужны решения пользователя до исполнения.

## Metadata

**Analog search scope:** CalYo `convex/doctor`, `convex/observers`, `convex/tables`, `convex/users`, `convex/connect`, `lib/observers`, `lib/meals`, `lib/aggregates`, `scripts/checks`, `convex/test.fixtures.ts`; TerenDesk `app`, `components`, `lib`.
**Files scanned:** ~45 (прочитаны целиком или фрагментами).
**Pattern extraction date:** 2026-11-27
