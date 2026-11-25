# Фаза 81: Подключение пациента: телефон и код - Карта паттернов

**Составлено:** 2026-11-26
**Файлов проанализировано:** 31 (CalYo: 21, TerenDesk: 10)
**Аналоги найдены:** 28 / 31 (3 без прямого аналога, см. последний раздел)

Репозитории: CalYo `/Users/smatov/GitLab/CalYo`, TerenDesk `/Users/smatov/GitLab/TerenDesk`. Пути ниже относительные к своему репозиторию.

## Классификация файлов

### CalYo (бэкенд Convex)

| Новый/изменяемый файл | Роль | Поток данных | Ближайший аналог | Качество |
|---|---|---|---|---|
| `convex/tables/phoneConnections.ts` (new) | model | CRUD | `convex/tables/observerLinks.ts` | exact |
| `convex/schema.ts` (mod) | config | - | сам файл (строки 10-36 регистрация таблиц) | exact |
| `convex/tables/auditEvents.ts` (mod) | model | - | сам файл (union `auditEventValidator`) | exact |
| `convex/rateLimit.ts` (mod) | config | - | сам файл (`doctorSignUp*`, `observerCode*`) | exact |
| `convex/doctor/connect/startPhone.ts` (new) | controller (шлюзовая мутация) | request-response + event-driven (scheduler) | `convex/admin/verifyDoctor.ts` | role-match |
| `convex/doctor/connect/confirmPhone.ts` (new) | controller | request-response | `convex/doctor/auth/verifyTotp.ts` + `redeemCode.ts` (лимиты) | role-match |
| `convex/doctor/connect/redeemPatientCode.ts` (new) | controller | request-response | `convex/observers/redeemCode.ts` | exact |
| `convex/doctor/connect/cancel.ts` (new) | controller | CRUD | `convex/observers/cancelRequest.ts` | exact (логика) |
| `convex/doctor/connect/listPending.ts`, `getConnection.ts` (new) | controller (query) | CRUD (read) | `convex/doctor/profile/getMyProfile.ts` | exact (форма) |
| `convex/doctor/connect/sendCode.ts` (new) | service (internalAction) | request-response (Twilio) | `convex/WhatsAppOTP.ts` | exact (тело fetch) |
| `convex/doctor/connect/issueCode.ts`, `applySendResult.ts` (new) | service (internalMutation) | CRUD | `convex/observers/expirePendingLinks.ts` (форма internalMutation) | partial |
| `convex/observers/utils/requestObservation.ts` (new, вынос из `redeemCode.ts`) | utility | CRUD + event-driven (push) | `convex/observers/redeemCode.ts` строки 149-231 | exact |
| `convex/observers/redeemCode.ts` (mod) | controller | request-response | сам файл | exact |
| `convex/connect/claimByPhone.ts` (new) | service (internalMutation) | event-driven | `convex/observers/expirePendingLinks.ts` | role-match |
| `convex/connect/expirePhoneConnections.ts` (new) + `convex/crons.ts` (mod) | batch/cron | batch | `convex/observers/expirePendingLinks.ts` + `convex/crons.ts` | exact |
| `convex/connect/utils/findPatientsByPhone.ts` (new) | utility | CRUD (read) | `convex/utils/authUserLinking.ts` (`uniqueUserWithVerifiedPhone`) | role-match |
| `convex/auth.ts` (mod, хук в `createOrUpdateUser`) | middleware/callback | event-driven | сам файл, строки 120-140 | exact |
| `convex/observers/utils/observerSummary.ts` (mod, имя врача) | utility | transform | сам файл | exact |
| `lib/notifications/pushCatalog.ts` (mod, `OBS-02`) | config | - | запись `OBS-01` (строки 68-75) | exact |
| `lib/auth/normalizePhone.ts`, `lib/auth/phoneMask.ts` (new) | utility | transform | `lib/auth/phoneCountries.ts`, `convex/utils/otpErrors.ts` (чистые модули) | role-match |
| `convex/test.fixtures.ts` (mod, `seedPhonePatient`) + тесты `convex/doctor/connect/*.test.ts`, `convex/connect/*.test.ts`, `convex/observers/redeemCode.test.ts` | test | - | `convex/doctor/gateway.test.ts`, `seedDoctorAccount` | exact |
| `scripts/checks/observerGate.check.mjs`, `doctorGate.check.mjs` (mod) | test (static) | - | сами файлы | exact |
| Приложение: `ObservationRequestSheet.tsx`, `maps.tsx`, `HomeHeader.tsx` (mod, тексты) | component | request-response | существующие файлы блока запросов (Фаза 78) | exact |

### TerenDesk

| Новый/изменяемый файл | Роль | Поток данных | Ближайший аналог | Качество |
|---|---|---|---|---|
| `app/(cabinet)/patients/page.tsx` (new) | component (RSC) | request-response | `app/(cabinet)/page.tsx` | exact |
| `app/actions/connect.ts` (new) | controller (Server Actions) | request-response | `app/actions/admin.ts` | exact |
| `components/patients/ConnectWizard.tsx` (new) | component | request-response | `components/admin/CreateClinicDialog.tsx` + `components/auth/StepIndicator.tsx` | role-match |
| `components/patients/PendingList.tsx` (new) | component | CRUD | `components/admin/DoctorsTable.tsx`, `DoctorActions.tsx` | role-match |
| `components/cabinet/VerifiedEmpty.tsx` (mod) | component | - | сам файл | exact |
| `components/cabinet/CabinetHeader.tsx` (mod, ссылка «Пациенты») | component | - | `components/admin/AdminNav.tsx` | role-match |
| `lib/convexApi.ts`, `lib/convexApi.manifest.json` (mod) | config | - | записи `admin.verifyDoctor` | exact |
| `lib/validation.ts` (mod) | utility | transform | `totpCodeSchema` (строка 38) | exact |

## Назначение паттернов

### `convex/doctor/connect/startPhone.ts`, `confirmPhone.ts`, `cancel.ts` (шлюзовые мутации)

**Аналог:** `convex/admin/verifyDoctor.ts` (форма) и `convex/doctor/gateway.ts` (билдеры).

**Импорты и форма** (`verifyDoctor.ts`, строки 1-31):
```typescript
import { v } from "convex/values";
import { internal } from "../_generated/api";
import { adminMutation, writeAudit } from "../doctor/gateway";

export default adminMutation({
  name: "admin/verifyDoctor",
  args: { doctorId: v.id("doctors") },
  handler: async (ctx, args) => {
    const doctor = await ctx.db.get(args.doctorId);
    if (doctor === null) return { ok: false as const, code: "not_found" as const };
    ...
    await writeAudit(ctx, {
      event: "doctor_verified",
      actorUserId: ctx.gate.userId,
      targetUserId: doctor.userId,
      meta: { fromStatus: doctor.status, toStatus: "verified" },
    });
    await ctx.scheduler.runAfter(0, internal.admin.sendDecisionEmail.default, { ... });
    return { ok: true as const };
  },
});
```
Для фазы 81 заменить `adminMutation` на `verifiedDoctorMutation` (импорт из `../gateway`, путь на уровень глубже: `convex/doctor/connect/*` -> `../gateway`). `name` в формате `"doctor/connect/startPhone"`, как в `doctor/profile/getMyProfile.ts`.

**Правила шлюза** (`gateway.ts`, строки 133-151, 196-214): отказ шлюза возвращается `{ok:false, code}` без throw, аудит `access_denied` пишется автоматически. Актор только `ctx.gate.userId` (R3: нет `userId`/`observerId` в `args`). Для строки врача принимать только `connectionId: v.id("phoneConnections")` и проверять `row.doctorUserId === ctx.gate.userId`, иначе `not_found` (BOLA).

**Паттерн T-78-19 (лимиты без throw)** (`redeemCode.ts`, строки 123-131 и 137-141): в `redeemCode` сейчас `{ throws: true }` на трёх лимитерах до чтения базы. Для новых мутаций (где после лимита нужны аудит и счётчик `attempts`) использовать вариант без throw из `WhatsAppOTP.ts` строки 31-32:
```typescript
const { ok } = await rateLimiter.limit(ctx, "otpSend", { key: phone });
if (!ok) fail("RATE_LIMITED");   // в мутации врача вместо fail: return { ok: false as const, code: "rate_limited" as const }
```
После первого `rateLimiter.limit`/записи `attempts` ни одного `throw` (комментарий `redeemCode.ts` 29-33, 46-53, 137-138).

**Обработка ошибок:** try/catch с `logError("... error", error); throw error;` есть в `verifyTotp.ts` (строки 14-52); для файлов, где после лимитов нельзя бросать, оборачивать только до лимитов или возвращать результат.

**Не писать в файлах `doctor/**`:** литерал таблицы журнала (R6) рядом с `ctx.db.patch/delete/replace`; хелперы без `export default <builder>` (R2). Хелперы в `convex/connect/utils/` и `convex/observers/utils/`.

**Аудит:** только через `writeAudit` (`gateway.ts` 121-131); `meta` строго из `auditMetaValidator` (`code`, `fn`, `fromStatus`, `toStatus`, ...), поля для телефона нет. Новые литералы события добавлять в `auditEventValidator` (`convex/tables/auditEvents.ts` строки 9-24): `connect_code_requested`, `connect_phone_confirmed`, `connect_link_created`, `connect_cancelled`.

---

### `convex/doctor/connect/redeemPatientCode.ts` (путь Б)

**Аналог:** `convex/observers/redeemCode.ts`.

**Ядро лимитов и поиска кода** (строки 23, 111-147):
```typescript
const CODE_FORMAT = /^\d{5}$/;
...
if (!CODE_FORMAT.test(code)) return failure(REDEEM_ERRORS.notFound, supportsPending);
await rateLimiter.limit(ctx, "observerCodeGlobal", { throws: true });
await rateLimiter.limit(ctx, "observerCodeRedeem", { key: observerId, throws: true });
await rateLimiter.limit(ctx, "observerCodeGuess", { key: `${observerId}:${code}`, throws: true });
const patientProfile = await ctx.db
  .query("profiles")
  .withIndex("byObserverCode", (q) => q.eq("observerCode", code))
  .first();
if (!patientProfile) return failureCharged(REDEEM_ERRORS.notFound, supportsPending);
if (patientId === observerId) return failureCharged(REDEEM_ERRORS.self, supportsPending);
```
Отличие: `observerId = ctx.gate.userId` (не `getAuthUserId`), `throws: true` из исходника заменить на ручную проверку `ok` и возврат `{ok:false, code:"rate_limited"}` (в шлюзовых мутациях throw откатит аудит). Результат ядра: `requestObservation(...)`. Коды `REDEEM_ERRORS` и нейтральные ответы брать из `lib/observers/linkStatus`.

---

### `convex/observers/utils/requestObservation.ts` (вынос ядра из `redeemCode.ts`)

**Аналог:** `redeemCode.ts` строки 65-97 (`notifyPatient`, `MAX_PENDING_PER_PATIENT`) и 149-231.

**Что переносится дословно** (строки 149-231): `loadPairLinks` -> `pickEffectiveLink` -> `isPendingExpired` -> `resolveTransition({action:"request", actor:"observer"})` -> ветки `cooldown`/`forbidden`/`noop` -> потолок 20 pending -> insert или patch (`requestedAt: now`, сброс `respondedAt/confirmedAt/endedBy`) -> `notifyPatient`.

**Импорты** (строки 1-21):
```typescript
import { internal } from "../_generated/api";
import {
  isPendingExpired, normalizeLinkStatus, pickEffectiveLink,
  resolveTransition, shouldNotifyRequest, type LinkStatus,
} from "@/lib/observers/linkStatus";
import { PUSH_CATALOG } from "@/lib/notifications/pushCatalog";
import { isQuietHours } from "@/lib/notifications/pushRules";
import { pickLatestTokenRows } from "@/lib/notifications/tokenDedupe";
import { loadPairLinks } from "./pairLinks";
```
(в `observers/utils/` пути `../../_generated/*`, как в `pairLinks.ts`.)

**Изменение push:** `notifyPatient` (строка 81 `PUSH_CATALOG["OBS-01"]`) выбирает `OBS-02` для verified-врача через `resolveDoctorBadge`. Запись каталога копировать с `OBS-01` (`lib/notifications/pushCatalog.ts` 68-75), расширить `type PushId = ScheduledPushId | "OBS-01" | "OBS-02"` (строка 15), `url: "/app/(tabs)/maps"`, `pushClass: "A"`.

**Ограничение:** `scripts/checks/observerGate.check.mjs` проверяет текст `redeemCode.ts` (позиция `rateLimiter.limit`, отсутствие `throw new Error(` и `failure(` после лимитов). После выноса сначала написать характеризационные тесты `redeemCode` (Wave 0), потом править проверку, не ослабляя.

---

### `convex/doctor/connect/sendCode.ts` (internalAction, Twilio)

**Аналог:** `convex/WhatsAppOTP.ts` строки 43-106 (тело запроса проверено в проде).

**Конфиг и fetch** (строки 43-79):
```typescript
const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const verifyServiceSid = process.env.TWILIO_VERIFY_SERVICE_SID;
...
const credentials = encodeBase64(new TextEncoder().encode(`${accountSid}:${authToken}`));
const { data: response, error: fetchError } = await tryCatch(
  fetch(`https://verify.twilio.com/v2/Services/${verifyServiceSid}/Verifications`, {
    method: "POST",
    headers: { Authorization: `Basic ${credentials}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: phone, Channel: "whatsapp", CustomCode: token }),
  })
);
```
**Ошибки** (строки 80-106): `logError(..., new Error(\`... ${maskPhone(phone)}\`))` и `classifyTwilioError(response.status, body?.code, message)` из `convex/utils/otpErrors.ts`. Отличие: вместо `fail(code)` (throw ConvexError) писать результат через `internalMutation applySendResult` (`sendState: "failed"`, `sendError: OtpErrorCode`). В логах только `maskPhone`, код не логировать. Рекомендация research: вынести блок `fetch` в общую `sendTwilioWhatsAppCode(phone, code)`, а в `WhatsAppOTP.ts` оставить поведение и лимиты `otpSend`/`otpSendGlobal` без изменений.

**Код генерируется** в `issueCode` через `generateNumericToken(getOtpLength("whatsapp-otp"))` (`convex/utils/otp.ts`, `lib/auth/otpLength.ts`), в строку пишется только `codeHash`, открытый код возвращается как результат `runMutation` (не в args scheduler).

**Тест:** `vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 201 })))` + `t.finishAllScheduledFunctions(vi.runAllTimers)`.

---

### `convex/tables/phoneConnections.ts`

**Аналог:** `convex/tables/observerLinks.ts` строки 1-31.
```typescript
export const observerLinksFields = { observerId: v.id("users"), ..., requestedAt: v.optional(v.number()), ... };
export const observerLinks = defineTable(observerLinksFields)
  .index("byObserverId", ["observerId"])
  .index("byObserverAndPatient", ["observerId", "patientId"])
  .index("byStatusAndRequestedAt", ["status", "requestedAt"]);
```
Шаблон: `export const phoneConnectionsFields = {...}` + `defineTable(...).index("byDoctorUserId", ...).index("byDoctorUserIdAndPhone", ...).index("byPhone", ["phone"]).index("byLinkId", ["linkId"]).index("byStatusAndExpiresAt", ["status","expiresAt"])`. Статус-литералы через `v.union(v.literal(...))` как `observerLinkStatusValidator`. Регистрация в `convex/schema.ts` рядом с `doctors`, `doctorSessions` (строки 10-12, 34-36).

---

### `convex/connect/expirePhoneConnections.ts` + `convex/crons.ts`

**Аналог:** `convex/observers/expirePendingLinks.ts` (весь файл) и `convex/crons.ts` строки 19-27.
```typescript
const BATCH_SIZE = 200;
const expirePendingLinks = internalMutation({
  args: {},
  handler: async (ctx) => {
    try {
      const batch = await ctx.db.query("observerLinks")
        .withIndex("byStatusAndRequestedAt", (q) => q.eq("status", "pending").lt("requestedAt", cutoff))
        .take(BATCH_SIZE);
      for (const link of batch) await ctx.db.patch(link._id, { status: "expired" });
      if (batch.length === BATCH_SIZE) {
        await ctx.scheduler.runAfter(0, internal.observers.expirePendingLinks.default, {});
      }
      return null;
    } catch (error) { logError("expirePendingLinks error", error); return null; }   // cron не падает
  },
});
export default expirePendingLinks;
```
Крон:
```typescript
crons.interval("expire pending observer links", { hours: 1 }, internal.observers.expirePendingLinks.default);
```
Новая запись: `crons.interval("expire phone connections", { hours: 1 }, internal.connect.expirePhoneConnections.default)`. Внутри: `awaiting_code` старше суток -> удалить, `awaiting_install` с `expiresAt < now` -> `expired` + убрать `phone`, `awaiting_patient` со связью не в `pending` -> удалить строку, `expired` старше 7 дней -> удалить. Хуки очистки по `linkId` дополнительно в `respondToRequest.ts`, `cancelRequest.ts`, `expirePendingLinks.ts`.

---

### `convex/connect/claimByPhone.ts` и хук в `convex/auth.ts`

**Аналог хука:** `convex/auth.ts` строки 120-140 (`createOrUpdateUser`).
```typescript
async createOrUpdateUser(ctx, args) {
  const mctx = ctx as MutationCtx;
  const userId = await createOrUpdateUserWithDoctorIsolation(mctx, args);
  if (isDoctorProvider(args.provider.id)) return userId;
  const profile = await mctx.db.query("profiles").filter((q) => q.eq(q.field("userId"), userId)).first();
  if (profile === null) { await mctx.db.insert("profiles", { userId, ...profilesConfig.defaultValues }); }
  return userId;
},
```
Добавить перед `return userId` ветку `args.type === "verification" && args.profile.phoneVerified === true && typeof args.profile.phone === "string"`: индексное чтение `phoneConnections.byPhone` и `mctx.scheduler.runAfter(0, internal.connect.claimByPhone.default, { userId, phone })`. Не бросать из хука (блокирует вход). `claimByPhone` идемпотентна и вызывает `requestObservation`.

**Аналог поиска пациента по подтверждённому телефону:** `convex/utils/authUserLinking.ts` строки 40-46:
```typescript
async function uniqueUserWithVerifiedPhone(ctx: MutationCtx, phone: string) {
  const users = await ctx.db.query("users")
    .withIndex("phone", (q) => q.eq("phone", phone))
    .filter((q) => q.neq(q.field("phoneVerificationTime"), undefined))
    .take(2);
  return users.length === 1 ? users[0] : null;
}
```
Для `findPatientsByPhone` использовать тот же критерий `phoneVerificationTime !== undefined` (против «призрака» неподтверждённого `users`) и исключить врачей (`isDoctorProvider`). Тест хука расширяет `convex/utils/authUserLinking.test.ts`.

---

### `convex/observers/utils/observerSummary.ts` (имя врача)

**Аналог:** сам файл, строки 28-50.
```typescript
const displayName = [observer.name, observer.email && ..., observer.phone && ...].find(...) ?? "Гость";
const doctorRow = await ctx.db.query("doctors").withIndex("byUserId", (q) => q.eq("userId", observerId)).first();
const doctor = resolveDoctorBadge(doctorRow ? { status: doctorRow.status, clinic: doctorRow.clinic } : null);
```
Патч: вычислить `doctorRow` до `displayName`; если `doctor !== null` (verified) и `doctorRow.fullName` непусто, добавить его как fallback после `observer.name`, не ломая врачей Фаз 78-79 с именем в `users`. Строку `doctors` сейчас берёт `.first()`; для web-врача с несколькими строками учесть `origin`.

---

### `convex/doctor/connect/listPending.ts`, `getConnection.ts` (doctorQuery)

**Аналог:** `convex/doctor/profile/getMyProfile.ts` (весь файл):
```typescript
import { doctorQuery } from "../gateway";
export default doctorQuery({
  name: "doctor/profile/getMyProfile",
  args: {},
  handler: async (ctx) => {
    const d = ctx.gate.doctor;
    ...
    return { ok: true as const, ... };
  },
});
```
Использовать `withIndex("byDoctorUserId", (q) => q.eq("doctorUserId", ctx.gate.userId))`, возвращать `phoneMasked` и статус из связи (джойн по `linkId`), никогда `phone`/`codeHash`. Для `listPending` в TerenDesk выбрать уровень `doctorQuery` (или добавить `verifiedDoctorQuery` в `gateway.ts`, если нужен строгий verified; сейчас такого билдера нет, есть `doctorQuery` и `verifiedDoctorMutation`).

---

### `lib/auth/normalizePhone.ts`, `lib/auth/phoneMask.ts` (чистые модули)

**Аналог:** `lib/auth/phoneCountries.ts` (строки 1-40: `PHONE_COUNTRIES`, `dialCode`, `nationalDigits`, `groups`, `extractNationalDigits`) и `convex/utils/otpErrors.ts` (комментарий строки 1-2: чистый модуль без runtime-импортов, проверка `scripts/checks/otpErrors.check.mjs`). Нормализация: убрать нецифры, `8` + 11 цифр для `+7`, regex `^\+[1-9]\d{7,14}$`, соответствие стране из `PHONE_COUNTRIES`. Маска в формате `+7 *** ***-45-67` (существующий `maskPhone` из `observerSummary.ts` даёт `+7***1234`, это другой формат; не переиспользовать для кабинета). Тесты чистых модулей: `scripts/checks/phone.check.mjs` по образцу `phoneCountries.check.mjs` (vitest `include` только `convex/**/*.test.ts`).

---

### Тесты CalYo

**Аналог:** `convex/doctor/gateway.test.ts` (строки 1-60) и фикстуры `convex/test.fixtures.ts`.
```typescript
import { makeTest } from "../test.setup";
import { asSession, seedDoctorAccount, seedPatientLink } from "../test.fixtures";
const t = makeTest();
const s = await seedDoctorAccount(t, { email: "a@x.kz", twoFactor: "valid", withClinic: true });
const r = await asSession(t, s.userId, s.sessionId).mutation(api.doctor.connect.startPhone.default, {...});
```
`seedDoctorAccount(t, {doctorStatus, twoFactor, withClinic, doctorAccount})` покрывает врача, 2FA и клинику. Добавить `seedPhonePatient(t, phone, {verified})` (users + `authAccounts` `whatsapp-otp` + `profiles`). Имя тестов `*.test.ts` (две точки), иначе Convex считает файл функцией.

---

### TerenDesk: `app/actions/connect.ts`

**Аналог:** `app/actions/admin.ts` строки 1-60.
```typescript
"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { api, type ... } from "@/lib/convexApi";
import { callMutation } from "@/lib/convexServer";
import { routeForStage } from "@/lib/stage";

export type AdminActionOutcome = { ok: true; ... } | { ok: false; message: string } | { redirect: string };
const GENERIC = "Не удалось выполнить действие. Проверьте соединение и попробуйте ещё раз.";

function toOutcome(result: Result): AdminActionOutcome {
  if (result.ok) { revalidatePath("/admin", "layout"); return { ok: true }; }
  switch (result.code) {
    case "unauthenticated": case "2fa_required": case "session_expired":
      return { redirect: routeForStage({ ok: false, code: result.code }) };
    default: return { ok: false, message: GENERIC };
  }
}
export async function verifyDoctorAction(doctorId: string): Promise<AdminActionOutcome> {
  const d = idSchema.safeParse(doctorId);
  if (!d.success) return INVALID;
  return toOutcome(await callMutation(api.admin.verifyDoctor, { doctorId: d.data as DoctorId }));
}
```
Шаблон: zod до вызова, маппинг кодов (`invalid_phone`, `rate_limited`, `send_failed`, `invalid_code`, `code_expired`, `too_many_attempts`, `not_found`) в русские тексты, `revalidatePath("/patients")` после успеха, `not_verified` -> редирект на `/`. Для опроса состояния отправки добавить Server Action `getConnectionStateAction(connectionId)` через `callQuery`.

### TerenDesk: `lib/validation.ts`, `lib/convexApi.ts`, манифест

**Аналог схем** (`lib/validation.ts` строки 3-12, 38):
```typescript
export const MSG = { ..., totpCode: "Введите 6-значный код из приложения.", phone: "Введите номер в формате +7 700 000 00 00." } as const;
export const totpCodeSchema = z.string().regex(/^\d{6}$/, MSG.totpCode);
```
Добавить `patientCodeSchema = z.string().regex(/^\d{5}$/, ...)`, `connectCodeSchema` (6 цифр), `phoneSchema` (строка 7-20 символов + страна). `MSG.phone` уже есть.

**Аналог ссылки** (`lib/convexApi.ts` строки 193-195):
```typescript
verifyDoctor: makeFunctionReference<"mutation", { doctorId: DoctorId }, AdminActionResult>("admin/verifyDoctor:default"),
```
Новая группа `api.doctor.connect.*` с типами результатов (по образцу `Denied` и `GetMyStageResult`, строки 13-47). Манифест `lib/convexApi.manifest.json`: добавить строки `"doctor/connect/startPhone:default"`, `confirmPhone`, `redeemPatientCode`, `cancel`, `listPending`, `getConnection`. Internal-функции (`sendCode`, `issueCode`, `applySendResult`, `claimByPhone`) не включать. Сверка: `npm run check:doctorApi` (CalYo) и `lib/convexApi.test.ts` (TerenDesk).

### TerenDesk: `app/(cabinet)/patients/page.tsx`

**Аналог:** `app/(cabinet)/page.tsx` (весь файл):
```typescript
export const metadata: Metadata = { title: "Кабинет" };
export default async function CabinetPage() {
  const profile = await callQuery(api.doctor.getMyProfile, {});
  if (!profile.ok) { redirect(routeForStage(profile)); }
  switch (profile.status) {
    case "pending": return <PendingScreen profile={profile} />;
    case "rejected": return <RejectedScreen />;
    case "verified": return <VerifiedEmpty />;
  }
}
```
Тот же каркас: профиль, затем для `verified` вызвать `callQuery(api.doctor.connect.listPending, {})` и рисовать `PendingList` + кнопку «Подключить» (`ConnectWizard`). `VerifiedEmpty.tsx`: заменить текст «Приглашения станут доступны в одном из ближайших обновлений» на «Пациентов пока нет» + кнопка «Подключить». Стили карточки (`rounded-[32px] bg-[#F7F7F7] p-8 ...`) сохранить.

### TerenDesk: `components/patients/ConnectWizard.tsx`

**Аналог:** `components/admin/CreateClinicDialog.tsx` строки 1-60.
```typescript
"use client";
const router = useRouter();
const [open, setOpen] = useState(false);
const [error, setError] = useState<string | null>(null);
const [pending, startTransition] = useTransition();
function submit(e: React.FormEvent) {
  e.preventDefault();
  if (pending) return;
  startTransition(async () => {
    const result = await createClinicAction(name);
    if ("redirect" in result) { router.replace(result.redirect); return; }
    if (!result.ok) { setError(result.message); toast.error(result.message); return; }
    toast.success("Клиника создана"); setOpen(false); router.refresh();
  });
}
```
Импорты UI: `@/components/ui/{dialog,button,input,label,select,sonner}`. Шаги по образцу `components/auth/StepIndicator.tsx`, ввод кода `components/auth/CodeInput.tsx` (длина 6 поддерживается; для кода пациента длина 5 проверить пропс), `SubmitButton`, `FieldError`, `FormError` из `components/auth/`. Опрос состояния отправки: `setInterval` 1-2 с, вызов `getConnectionStateAction`, остановка на `sent|failed`.

### TerenDesk: `CabinetHeader.tsx` (навигация «Пациенты»)

**Аналог:** `components/admin/AdminNav.tsx` строки 1-30:
```typescript
const ITEMS = [{ href: "/admin/requests", label: "Заявки" }, ...] as const;
const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
<Link href={item.href} aria-current={active ? "page" : undefined} className={cn("flex h-11 items-center rounded-full px-5 text-sm font-semibold transition-colors ...", active ? "bg-[#C9F14C] text-[#0A0D12]" : "text-[#0A0D12] hover:bg-[#F4F5F7]")}>
```

## Общие паттерны

### Шлюз врача и аудит без PII
**Источник:** `convex/doctor/gateway.ts` (строки 121-151, 216-222)
**Применять к:** всем `convex/doctor/connect/*` (кроме internal-функций).
Билдеры `verifiedDoctorMutation`, `doctorQuery`; `writeAudit(ctx, { event, actorUserId: ctx.gate.userId, targetUserId?, meta? })`; отказ без throw. В аудит, логи, ответы не попадают E.164, коды и args.

### Rate limiter (T-78-19)
**Источник:** `convex/rateLimit.ts` (определение лимитеров, строки 8-80), `redeemCode.ts` (строки 117-131), `WhatsAppOTP.ts` (строки 31-41)
**Применять к:** `startPhone`, `confirmPhone`, `redeemPatientCode`.
Определение:
```typescript
otpSend: { kind: "fixed window", rate: 5, period: HOUR },
otpSendGlobal: { kind: "fixed window", rate: 500, period: DAY },   // без key
```
Новые записи: `connectNewNumbers` (20/DAY, key doctorUserId), `connectPhoneSend` (3/HOUR, key phone), `connectGlobal` (200/DAY, без key), `connectCodeAttempt` (30/HOUR, key doctorUserId). Проверять `ok` вручную, возвращать `{ok:false, code}`, не бросать после списания. Тест регистрации лимитера уже в `makeTest()` (`convex/test.setup.ts`).

### Автомат статусов связи
**Источник:** `lib/observers/linkStatus.ts` (`resolveTransition`, `pickEffectiveLink`, `isPendingExpired`, `shouldNotifyRequest`, `REDEEM_ERRORS`, `PENDING_EXPIRY_MS`), `convex/observers/utils/pairLinks.ts` (`loadPairLinks`, `patchPairLinks`).
**Применять к:** `requestObservation`, `cancel`, хукам очистки. Своих if-ов по статусам не писать. Отмена: `patchPairLinks(ctx, pairLinks, {status:"revoked", endedBy:"observer", respondedAt: now}, "pending")` (`cancelRequest.ts`, строки 36-42).

### Логирование
**Источник:** `@/lib/utils/logError`, `maskPhone` из `convex/utils/otpErrors.ts` (в `WhatsAppOTP.ts` строки 83, 102). `console.log` запрещён (R8).

### Статические проверки
`npm run check:doctorGate` (R1-R8), `npm run check:doctorApi`, `node scripts/checks/observerGate.check.mjs`, `npx tsc --noEmit`, `npx eslint .` после каждой задачи.

## Аналог не найден

| Файл | Роль | Поток данных | Причина |
|---|---|---|---|
| `convex/doctor/connect/sendCode.ts` + `issueCode.ts` + `applySendResult.ts` (связка «шлюзовая мутация -> scheduler -> internalAction -> internalMutation») | service | event-driven | В `convex/doctor/**` нет ни одного `internalAction` (правило R1 допускает только билдеры шлюза; research фиксирует, что R2 разрешает internalAction). Ближайшее: `internal.admin.sendDecisionEmail.default` вызывается из `verifyDoctor.ts` через `ctx.scheduler.runAfter(0, ...)`; открыть `convex/admin/sendDecisionEmail.ts` как образец структуры internalAction перед реализацией (в этой выборке не читался). Проверить, что `doctorGate.check.mjs` пропускает `internalAction` в `convex/doctor/connect/`. |
| `convex/doctor/connect/*` query «только verified» | controller | request-response | В `gateway.ts` нет `verifiedDoctorQuery` (только `doctorQuery` уровня doctor). Либо принять `doctorQuery` и проверять `ctx.gate.doctor?.status` в обработчике (как `getMyProfile.ts` читает `ctx.gate.doctor`), либо добавить билдер `queryBuilder("verifiedDoctor")` в `gateway.ts` (там `queryBuilder(tier)` уже принимает любой `Tier`). |
| Хеш кода (SHA-256 от `connectionId:code`) в `issueCode`/`confirmPhone` | utility | transform | В коде CalYo нет общего хелпера хеширования кода (`convex/utils/totpCrypto.ts` ближайший по теме, не читался; Convex Auth хеширует свои коды внутри библиотеки). Использовать Web Crypto `crypto.subtle.digest("SHA-256", ...)`, как в `totpCrypto.ts`, если там уже есть подобная функция. |

## Метаданные

**Область поиска аналогов:** CalYo `convex/` (observers, doctor, admin, utils, tables, auth, crons, rateLimit, test.*), `lib/auth`, `lib/notifications`, `lib/observers`, `scripts/checks`; TerenDesk `app/`, `components/`, `lib/`.
**Прочитано файлов:** 24 (полностью или нужными диапазонами).
**Дата извлечения паттернов:** 2026-11-26
