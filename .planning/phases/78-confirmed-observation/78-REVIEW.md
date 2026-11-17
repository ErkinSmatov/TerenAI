---
phase: 78-confirmed-observation
depth: standard
files_reviewed: 32
findings:
  critical: 0
  warning: 7
  info: 3
  total: 10
status: issues_found
---

# Ревью фазы 78: подтверждаемое наблюдение

Источник: агент gsd-code-reviewer. Отчёт перенесён оркестратором из ответа агента; замечания оркестратором не перепроверялись.

## Итог

Главный контракт доступа выполнен:
- `assertObserverAccess` пропускает только active (`collect` + `some`).
- `getObservedPatients` для pending отдаёт только `linkId` и `requestedAt`, без чтения профиля.
- В `respondToRequest`, `revokeLink` и `cancelRequest` проверка роли стоит до изменений.
- Утечки данных пациента до подтверждения не найдено.

Блокеров нет. Основные проблемы: слабая защита от перебора кода, поломка старых клиентов, повторные запросы после revoke и мелкие дефекты UI и cron.

## Warnings

### WR-01: лимитер `observerCodeGuess` не защищает от перебора кода
Файлы: `convex/observers/redeemCode.ts:53-56`, `convex/rateLimit.ts:23-27`.
- Ключ лимита — сам код (10 попыток в час на код). Перебор 100 000 значений делает по одной попытке на каждый код, лимит не срабатывает. Сдерживает только `observerCodeRedeem` (10 в час на аккаунт), который обходится новыми аккаунтами. Комментарий в коде утверждает обратное.
- Побочный эффект: любой аккаунт за 10 вызовов в час блокирует чужой код для всех законных наблюдателей.
- Перебором можно создавать pending-запросы и пуши незнакомым пациентам и раскрывать им своё имя, email или телефон (см. WR-06).

Fix: глобальный лимитер без key, как `otpSendGlobal` (например `observerCodeGlobal`, 300/час); лимит по коду сделать мягким или привязать к паре (observerId, code); исправить комментарий в `rateLimit.ts`.

### WR-02: поломка старых клиентов (1.2.1(24)) из-за смены контракта `redeemCode`
Файл: `convex/observers/redeemCode.ts:39-99`.
- В `89ef1a1d` функция возвращала `Id` и бросала `Error` (код не найден, самонаблюдение). Теперь возвращает `{ok:false,...}`. Старый клиент считает любой возврат без исключения успехом: очищает поле, не показывает ошибку.
- Новый pending-запрос старый клиент не видит (`getObservedPatients.ts:95` скрывает pending без `supportsPending`). Пользователь думает, что подключён, но карточки нет.
- Обратная совместимость сделана только в запросе, не в мутации.

Fix: `supportsPending: v.optional(v.boolean())` в args `redeemCode`; без флага возвращать старое поведение (бросать `Error("Code not found")` и т.п.). Проверить, что `observerGate.check.mjs` не противоречит.

### WR-03: повторный запрос сразу после revoke пациентом
Файлы: `lib/observers/linkStatus.ts:77`, `convex/observers/redeemCode.ts:110`.
- После revoked наблюдатель может запросить снова немедленно (допущение A4); `endedBy` не различается. Пациент, отозвавший доступ, получает тот же запрос заново. Push дедуплицируется (24 ч), запрос нет.

Fix: в `resolveTransition` при `current === "revoked"` и `endedBy === "patient"` применять cooldown как для declined; передать `endedBy` во вход.

### WR-04: `redeemCode` не учитывает истёкший pending до срабатывания cron
Файл: `convex/observers/redeemCode.ts:76-99`.
- Если эффективная связь pending старше 14 дней, а cron ещё не отработал (до часа), `resolveTransition` вернёт noop. Наблюдатель получит `ok:true, status:"pending"` на фактически мёртвый запрос, который пациент не видит (`getIncomingRequests.ts:42`).

Fix: если `current === "pending"` и `isPendingExpired(...)`, считать `current` как `"expired"`.

### WR-05: `patchPairLinks` затирает историю других строк пары
Файлы: `convex/observers/respondToRequest.ts:40`, `convex/observers/utils/pairLinks.ts:25-27`.
- Статус применяется ко всем строкам пары. При дубликатах (из-за старого check-then-insert) declined/revoked-дубликаты тоже станут expired или pending, стирается `respondedAt`, на котором держится cooldown D-10. Через `redeemCode` (`:111-117`) стираются `respondedAt` и `endedBy` у всех строк.

Fix: применять переход только к эффективной строке; либо миграция-дедупликация пар и уникальность на уровне кода.

### WR-06: имя, email или телефон наблюдателя раскрываются владельцу кода без согласия
Файлы: `convex/observers/getIncomingRequests.ts:44-47`, `convex/observers/utils/observerSummary.ts:17-20`.
- `displayName` падает на email и телефон наблюдателя. Любой, кто ошибся кодом или перебирает коды, раскрывает свой email или телефон чужому пациенту.
- Любой пользователь может выдать себя за кого угодно, поставив себе `name`. Пометка врача серверная, подделать её нельзя.

Fix: для запросов отдавать `name` или маскированный идентификатор (`a***@gmail.com`, `+7***1234`).

### WR-07: push OBS-01 теряется навсегда при запросе в тихие часы
Файл: `convex/observers/redeemCode.ts:123-147`.
- В тихие часы `messages` пуст, `lastNotifiedAt` не ставится, push не уходит. Повторный ввод кода даёт noop, повторной отправки нет. Пациент видит запрос только по бейджу. Для класса A это противоречит `pushCatalog.ts:65`.
- Дедуп только по паре: много аккаунтов могут засыпать одного пациента пушами; нет лимита числа pending-запросов к одному пациенту.

Fix: отправлять push после окончания тихих часов (`runAt`) или разрешить повтор в noop-ветке при пустом `lastNotifiedAt`; лимит входящих pending на пациента.

## Info

### IN-01: `ObservationRequestSheet` не покажет модалку повторно
Файл: `components/observer/ObservationRequestSheet.tsx:22-36`. `seenRef` хранит `linkId` и не очищается; повторный запрос переиспользует ту же строку и `linkId`, модалка не откроется, остаётся бейдж. Fix: очищать `seenRef` от `linkId`, которых нет в `requests`, или ключ `${linkId}:${requestedAt}`.

### IN-02: старый клиент пациента не может ответить на запрос
Файлы: `convex/observers/getIncomingRequests.ts`, `lib/notifications/pushCatalog.ts:72`. На старом клиенте нет UI запросов, но push «Откройте приложение, чтобы ответить» приходит. Запрос молча истекает через 14 дней, наблюдатель видит «Ожидает». Известное ограничение либо не слать push до выхода новой версии.

### IN-03: `deleteUser` и `expirePendingLinks`
- `convex/users/deleteUser.ts:106-120`: физическое удаление совпадает с задумкой; записи rate-limiter остаются (мелочь).
- `convex/observers/expirePendingLinks.ts`: индекс `byStatusAndRequestedAt` не подхватит legacy pending без `requestedAt` (если есть). В `getIncomingRequests` такие строки скрываются, но остаются pending в БД.

## Проверено без замечаний

`convex/utils/observerAuth.ts`, `getMyObservers.ts`, `revokeLink.ts`, `cancelRequest.ts` (доступ только при active, роли проверяются); конкуренция в `redeemCode` (OCC); отсутствие исключений после списания лимитов; `migrations.ts`, `tables/observerLinks.ts`, `doctors/createDoctor.ts`, `tables/doctors.ts`; `checkScheduledPushes.ts`, `crons.ts`, `index.tsx`, `maps.tsx`, `HomeHeader.tsx`, `NotificationsProvider.tsx` (белый список URL корректен), `IncomingRequestCard.tsx`, `ObserverCard.tsx`, `PendingObservedCard.tsx`. Содержимое `scripts/verifyLinkStatus.ts` и `scripts/verifyPushRules.ts` ревьюер не читал.
