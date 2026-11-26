---
phase: 81-patient-connect
reviewed: 2026-11-26T00:00:00Z
depth: standard
files_reviewed: 51
files_reviewed_list:
  - components/observer/IncomingRequestCard.tsx
  - convex/WhatsAppOTP.ts
  - convex/auth.ts
  - convex/connect/claimByPhone.ts
  - convex/connect/expirePhoneConnections.ts
  - convex/connect/utils/claimHook.ts
  - convex/connect/utils/codeHash.ts
  - convex/connect/utils/convertConnection.ts
  - convex/connect/utils/findPatientByPhone.ts
  - convex/connect/utils/lifecycle.ts
  - convex/crons.ts
  - convex/doctor/connect/applySendResult.ts
  - convex/doctor/connect/cancel.ts
  - convex/doctor/connect/confirmPhone.ts
  - convex/doctor/connect/getConnection.ts
  - convex/doctor/connect/issueCode.ts
  - convex/doctor/connect/listPending.ts
  - convex/doctor/connect/redeemPatientCode.ts
  - convex/doctor/connect/sendCode.ts
  - convex/doctor/connect/startPhone.ts
  - convex/observers/cancelRequest.ts
  - convex/observers/expirePendingLinks.ts
  - convex/observers/redeemCode.ts
  - convex/observers/respondToRequest.ts
  - convex/observers/utils/observerSummary.ts
  - convex/observers/utils/requestObservation.ts
  - convex/rateLimit.ts
  - convex/schema.ts
  - convex/tables/auditEvents.ts
  - convex/tables/phoneConnections.ts
  - convex/test.fixtures.ts
  - convex/utils/twilioWhatsApp.ts
  - lib/auth/normalizePhone.ts
  - lib/auth/phoneMask.ts
  - lib/notifications/pushCatalog.ts
  - scripts/checks/doctorGate.check.mjs
  - scripts/checks/observerGate.check.mjs
  - /Users/smatov/GitLab/TerenDesk/app/(cabinet)/patients/page.tsx
  - /Users/smatov/GitLab/TerenDesk/app/actions/connect.ts
  - /Users/smatov/GitLab/TerenDesk/components/auth/CodeInput.tsx
  - /Users/smatov/GitLab/TerenDesk/components/cabinet/CabinetHeader.tsx
  - /Users/smatov/GitLab/TerenDesk/components/cabinet/CabinetNav.tsx
  - /Users/smatov/GitLab/TerenDesk/components/cabinet/VerifiedEmpty.tsx
  - /Users/smatov/GitLab/TerenDesk/components/patients/ConnectWizard.tsx
  - /Users/smatov/GitLab/TerenDesk/components/patients/PendingList.tsx
  - /Users/smatov/GitLab/TerenDesk/lib/connectErrors.ts
  - /Users/smatov/GitLab/TerenDesk/lib/convexApi.manifest.json
  - /Users/smatov/GitLab/TerenDesk/lib/convexApi.ts
  - /Users/smatov/GitLab/TerenDesk/lib/phoneCountries.ts
  - /Users/smatov/GitLab/TerenDesk/lib/validation.ts
findings:
  critical: 0
  warning: 8
  info: 5
  total: 13
status: issues_found
---

# Phase 81: Code Review Report

**Reviewed:** 2026-11-26
**Depth:** standard
**Files Reviewed:** 51 (CabinetHeader, CabinetNav и VerifiedEmpty прочитаны не полностью, находок по ним нет)
**Status:** issues_found

## Summary

Ключевые инварианты фазы по коду выполняются.

- `active` врач нигде не создаёт. Всё идёт через `requestObservation` (только `pending`), а статические проверки R9 и `observerGate` это дополнительно фиксируют.
- Полный номер и открытый код не попадают в аудит, args scheduler и ответы. `phone` возвращается только из `issueCode` внутрь действия `sendCode`.
- После `rateLimiter.limit` в `startPhone`, `confirmPhone` и `redeemPatientCode` нет `throw`. Результат возвращается значением.
- Хук `scheduleConnectClaim` целиком обёрнут в `try/catch`. Он делает одно индексное чтение и один `scheduler.runAfter`, поэтому вход пациента не ломает.
- Тяжёлая работа вынесена в `claimByPhone` и идёт в отдельной транзакции после коммита входа. Аккаунт с `phoneVerified` к этому моменту уже создан (проверено по `node_modules/@convex-dev/auth/.../users.js`).

Блокеров не найдено. Есть 8 предупреждений: гонка повторной отправки кода, неподсоленные хеши, подключения от уже не верифицированного врача, незачищаемые данные при удалении пользователя и несколько мелких мест. Ещё 5 информационных замечаний.

## Warnings

### WR-01: Гонка повторных отправок кода: устаревший sendCode затирает или аннулирует действующий код

**File:** `convex/doctor/connect/startPhone.ts:77-96`, `convex/doctor/connect/issueCode.ts:14-25`, `convex/doctor/connect/applySendResult.ts:11-22`, `convex/doctor/connect/sendCode.ts:12-36`
**Issue:** `startPhone` при повторном вызове для строки `awaiting_code` не проверяет, что предыдущая отправка завершена (`sendState === "sending"`). Каждый вызов:
- списывает `connectPhoneSend`;
- планирует свой `sendCode`.

Два параллельных `sendCode` (двойной клик в обход `pending` UI, прямой вызов API, повтор запроса клиентом) дают такую картину:
1. `issueCode` A кладёт hash(A).
2. `issueCode` B перезаписывает на hash(B).
3. Пациент получает два сообщения, порядок доставки через Twilio не гарантирован. Если последним пришёл код A, он не подойдёт, а пациенту сказано «используйте последнее».
4. `applySendResult` от одной отправки не знает, к какой отправке относится. Если A завершился `failed` (например, `RATE_LIMITED` от Twilio), он обнуляет `codeHash` и `codeExpiresAt`, уже выданные для B, хотя B доставлен. Врач увидит «Код устарел».

Тот же эффект при сбое второго `applySendResult("sent")` в `sendCode`: `catch` помечает `failed` и стирает hash уже доставленного кода.

**Fix:** Добавить в строку поколение отправки и передавать его через `sendCode`, `issueCode` и `applySendResult`. Старое поколение игнорируется.
```ts
// startPhone: sendGeneration: (existing?.sendGeneration ?? 0) + 1; передать в scheduler
// issueCode/applySendResult: if (row.sendGeneration !== args.generation) return null;
```
Минимальный вариант: в `startPhone` для существующей строки при `sendState === "sending"` возвращать `{ ok: false, code: "rate_limited" }` до списания лимитов.

### WR-02: Неподсоленный SHA-256 от номера в строках rate-limiter восстанавливается перебором

**File:** `convex/connect/utils/codeHash.ts:32-36`, `convex/rateLimit.ts:94-101`
**Issue:** Ключ `connectPhoneSend` равен SHA-256 от `connect:${e164}` без секрета. Комментарий говорит, что хеш нужен, чтобы PII не жила бессрочно в таблице компонента. Но пространство E.164 для 11 стран очень мало: порядка 10^10 на код страны, то есть секунды-минуты на GPU. Это псевдонимизация, а не защита. Любой, у кого есть дамп или доступ к таблице компонента, восстанавливает все номера, на которые врачи отправляли коды. Инвариант «полный номер не хранится в rate-limiter» выполнен только формально.
**Fix:** Использовать HMAC-SHA-256 с секретом из env (`CONNECT_HASH_SECRET`):
```ts
const key = await crypto.subtle.importKey("raw", enc.encode(secret), {name:"HMAC", hash:"SHA-256"}, false, ["sign"]);
const mac = await crypto.subtle.sign("HMAC", key, enc.encode(`connect:${e164}`));
```
При этом ключ можно сделать короче и безопаснее, а если секрета нет, вернуть `rate_limited` или `invalid_phone` без падения.

### WR-03: codeHash 6-значного кода перебирается мгновенно при утечке строки

**File:** `convex/connect/utils/codeHash.ts:15-20`, `convex/doctor/connect/issueCode.ts:19-22`
**Issue:** `codeHash = SHA-256(connectionId:code)` без секрета. Пространство 10^6, `connectionId` известен, поэтому по любой утёкшей строке (бэкап, экспорт, дамп логов функции) код восстанавливается за миллисекунды. Срок жизни хеша 10 минут, поэтому риск ограничен окном, и всё же защита от офлайн-подбора фактически отсутствует. Сравнение само по себе корректно (`safeEqual`).
**Fix:** Тот же HMAC с серверным секретом (см. WR-02). Тогда утечка одной базы без env не даёт офлайн-перебор.

### WR-04: claimByPhone создаёт запрос от врача, который уже не verified

**File:** `convex/connect/claimByPhone.ts:38-49`, `convex/connect/utils/convertConnection.ts:16-20`
**Issue:** Строка `awaiting_install` живёт 30 дней. За это время врача могут отклонить, заблокировать, лишить клиники или он удалит аккаунт (`users/deleteUser` строки `phoneConnections` не трогает, см. WR-05). `claimByPhone` и `convertConnection` статус врача не перепроверяют. Пациент получает pending-запрос и push `OBS-01` (не `OBS-02`, потому что бейдж врача считается по статусу) от «Гостя»: у web-врача пустой `users`, `displayName` падает в «Гость». Это подрывает доверие и открывает спам-вектор для отозванного врача. Строка также удаляется молча, если врача нет (`requestObservation` может вернуть `forbidden` или упасть на `ctx.db.get`).
**Fix:** В цикле `claimByPhone` читать `doctors` по `byUserId`, и если нет `status === "verified"` с клиникой, удалять строку или переводить её в `expired` без `convertConnection`. То же стоит проверить в `confirmPhone` (там врач только что прошёл шлюз, это безопасно).

### WR-05: deleteUser не чистит phoneConnections (полный номер третьего лица живёт до 30 дней)

**File:** `convex/users/deleteUser.ts` (нет обработки `phoneConnections`), `convex/tables/phoneConnections.ts:21-43`
**Issue:** При удалении пользователя `observerLinks` удаляются, а строки `phoneConnections` нет.
- Для удалённого врача остаются строки с полным номером пациента (`awaiting_install` до 30 дней) и `doctorUserId` на несуществующего пользователя.
- Для удалённого пациента строки `awaiting_patient` указывают на удалённую связь (`listPending` их молча скрывает) и висят до крона.

Это нарушает заявленную в схеме политику «номер удаляется при отмене и истечении» и право на удаление данных.
**Fix:** В `deleteUser` удалять строки по `byDoctorUserId` (врач) и по `byLinkId` для каждой удаляемой связи, либо вызывать `closeConnectionsForLinks(..., "resolved")` для удаляемых `observerLinks`.

### WR-06: Фильтр по profiles без индекса при каждом входе (в функции, затронутой фазой)

**File:** `convex/auth.ts:138-141`
**Issue:** `ctx.db.query("profiles").filter((q) => q.eq(q.field("userId"), userId)).first()` не использует индекс `byUserId` (он есть). Это полный скан таблицы в транзакции входа. Читается вся таблица `profiles`, любая параллельная запись в неё (в том числе `observerCode`, лог еды) даёт OCC-конфликты и повторы мутации входа. Код создан до фазы 81 (в диффе только добавленная строка `scheduleConnectClaim`), но инвариант «не замедлять вход» касается всей функции, а хук теперь добавляет работу в тот же колбэк.
**Fix:**
```ts
const profile = await mctx.db
  .query("profiles")
  .withIndex("byUserId", (q) => q.eq("userId", userId))
  .first();
```

### WR-07: sendTwilioWhatsAppCode без таймаута

**File:** `convex/utils/twilioWhatsApp.ts:42-58`
**Issue:** `fetch` без `AbortSignal.timeout`. При зависании Twilio действие `sendCode` висит до лимита action, а `sendState` остаётся `sending`. UI через 60 секунд покажет «timeout» и предложит повтор, который списывает ещё один `connectPhoneSend`, и это усиливает WR-01. Для входа пациента (`WhatsAppOTP`) та же функция.
**Fix:** `signal: AbortSignal.timeout(15_000)` в `fetch`. Ошибка прерывания попадёт в `fetchError` и отдаст `UNKNOWN`.

### WR-08: Ложное сообщение «Код устарел», если подтвердить до выдачи кода

**File:** `convex/doctor/connect/confirmPhone.ts:42-53`, `/Users/smatov/GitLab/TerenDesk/components/patients/ConnectWizard.tsx:288-333`
**Issue:** Форма ввода кода показывается сразу после `startPhone`, пока `sendState === "sending"` и `codeHash` ещё не выдан. Врач, у которого код есть от предыдущей отправки (повтор), вводит его и получает `code_expired` («Код устарел. Отправьте новый код»). Лимит `connectCodeAttempt` уже списан, а новый код будет отправлен ещё раз по подсказке. Кнопка «Подтвердить» не блокируется в состоянии `sending`.
**Fix:** В мастере отключать «Подтвердить номер» при `sendState !== "sent"`. На сервере при `sendState === "sending"` возвращать отдельный код (например, `sending`) до списания лимита.

## Info

### IN-01: Расхождение условий в IncomingRequestCard (null и пустая строка)

**File:** `components/observer/IncomingRequestCard.tsx:56-64`
**Issue:** Формулировка выбирается по `doctorClinic !== null`, а бейдж «Врач · …» рисуется по truthy `doctorClinic`. При `clinic: ""` пациент увидит «предлагает наблюдать за вашими данными» (как у врача), но без бейджа.
**Fix:** Использовать одно условие: `const isDoctor = Boolean(doctorClinic)` либо гарантировать на сервере, что `clinic` непустая строка или `null`.

### IN-02: PendingList: текст подтверждения неверен для awaiting_patient и expired

**File:** `/Users/smatov/GitLab/TerenDesk/components/patients/PendingList.tsx:106-111`
**Issue:** Диалог говорит «Пациент не получит запрос, номер будет удалён», но для `awaiting_patient` запрос уже отправлен. Отмена переводит связь в `revoked` (`cancel.ts:38-43`), а не «не отправляет». Для `expired` формулировка тоже не подходит (кнопка «Убрать»).
**Fix:** Текст по статусу. Для `awaiting_patient`: «Запрос пациенту будет отозван». Для `expired`: «Запись будет удалена».

### IN-03: Список стран продублирован в zod-схеме

**File:** `/Users/smatov/GitLab/TerenDesk/lib/validation.ts:64`, `/Users/smatov/GitLab/TerenDesk/lib/phoneCountries.ts:5-17`
**Issue:** Перечень ISO-кодов задан дважды вручную. При добавлении страны в `CONNECT_COUNTRIES` форма пропустит выбор, а Server Action вернёт «Введите номер…» без объяснения.
**Fix:** `z.enum(CONNECT_COUNTRIES.map((c) => c.iso) as [string, ...string[]])` либо `as const` кортеж ISO, общий для обоих файлов.

### IN-04: claimByPhone: take(20) без продолжения, тихое удаление при cap/cooldown

**File:** `convex/connect/claimByPhone.ts:8,33-49`, `convex/connect/utils/convertConnection.ts:44-45`
**Issue:**
- Если на одном номере больше 20 ожидающих строк, остальные обработаются только при следующем входе пациента, продолжение не планируется.
- Строки, которые `requestObservation` отклонил по `cooldown` или `cap`, удаляются без следа и без аудита. Врач в списке просто видит исчезновение (поведение, возможно, намеренное из-за нейтральности, но не задокументировано).

**Fix:** При `rows.length === MAX_ROWS` планировать `claimByPhone` повторно. Для отклонённых строк писать аудит с `meta.code` (`cooldown` или `cap`).

### IN-05: swallow в мутациях при частичных записях

**File:** `convex/connect/claimByPhone.ts:51-55`, `convex/connect/utils/lifecycle.ts:38-40`, `convex/connect/expirePhoneConnections.ts:61-65`
**Issue:** `try/catch` внутри мутации Convex не откатывает уже выполненные записи. Исключение посреди цикла оставляет частично применённое состояние (например, связь создана, а строка не переведена в `awaiting_patient`). Идемпотентность (`requestObservation` вернёт `existing`) это компенсирует, но молчаливо. Для `closeConnectionsForLinks` сбой очистки оставляет строку с полным номером.
**Fix:** Допустимо оставить, но логировать идентификатор строки (не номер), чтобы остаточные строки были видны. Для `closeConnectionsForLinks` не гасить ошибку, если важнее приватность данных, чем доступность перехода статуса.

---

_Reviewed: 2026-11-26_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
