---
phase: 78
slug: confirmed-observation
status: secured
threats_open: 0
asvs_level: 1
block_on: high
created: 2026-11-17
---

# Фаза 78 — Безопасность

> Контракт безопасности фазы: реестр угроз, принятые риски, журнал аудита.
> Проверено по текущему HEAD (с исправлениями WR-01/02/04/05/06/07; WR-03 пропущен намеренно, допущение A4).

---

## Границы доверия

| Граница | Описание | Передаваемые данные |
|---------|----------|---------------------|
| Клиент -> Convex mutation/query | Аргументы приходят от недоверенного клиента (в т.ч. старой сборки 1.2.1(24)) | linkId, 5-значный код, decision, supportsPending |
| Наблюдатель -> данные пациента | Кросс-пользовательское чтение только через `assertObserverAccess` | питание, глюкоза, активность |
| Пациент <- запрос наблюдателя | Пациент видит имя и маскированные контакты запросившего | displayName, doctor.clinic |
| Push-канал | OBS-01 уходит на устройства пациента | нейтральный текст, URL-литерал |
| Администратор -> doctors | Только `internalMutation` через `npx convex run` | ФИО, клиника, статус |
| Деплоймент Convex | dev и production — ОДИН деплоймент `keen-meerkat-110` (план предполагал раздельные) | все данные |

---

## Реестр угроз

| ID | Категория | Компонент | Расположение | Статус | Доказательство |
|----|-----------|-----------|--------------|--------|----------------|
| T-78-01 | EoP | resolveTransition | mitigate | closed | `lib/observers/linkStatus.ts:93-130` роль проверяется первой строкой каждой ветки; `scripts/verifyLinkStatus.ts:61-93` таблица action x actor |
| T-78-02 | EoP | isActiveLink | mitigate | closed | `linkStatus.ts:55-57` только `"active"`; legacy-ветка убрана планом 11 (строже плана) |
| T-78-03 | InfoDisc | resolveDoctorBadge | mitigate | closed | `linkStatus.ts:171-179` verified и непустая клиника; assert `verifyLinkStatus.ts:162-168` |
| T-78-04 | DoS | повторные запросы | mitigate | closed | `DECLINE_COOLDOWN_MS`, `REQUEST_PUSH_DEDUP_MS` + граничные assert `verifyLinkStatus.ts:53-57,157-159` |
| T-78-05 | Tampering | navigateFromNotificationUrl | mitigate | closed | `NotificationsProvider.tsx:136-145` сравнение с литералами, `router.push(url)` нет |
| T-78-06 | InfoDisc | текст OBS-01 | mitigate | closed | `lib/notifications/pushCatalog.ts:68-75` фиксированный нейтральный текст |
| T-78-07 | DoS | лимит push | mitigate | closed | OBS-01 класс "A", `LIMITED_PUSH_CLASSES = ["C","D"]` (`pushRules.ts:21`); assert `verifyPushRules.ts:325-326` |
| T-78-08 | Spoofing | createDoctor | mitigate | closed | `convex/doctors/createDoctor.ts` `internalMutation`; публичных мутаций для doctors нет |
| T-78-09 | Tampering | createDoctor args | mitigate | closed | `createDoctor.ts`: `v.id("users")`, `ctx.db.get`, trim, лимит 200 |
| T-78-10 | EoP | миграция D-13 | accept | closed | см. журнал принятых рисков |
| T-78-11 | InfoDisc | висячая doctors | mitigate | closed | `convex/users/deleteUser.ts:130-136` удаление по `byUserId` |
| T-78-12 | DoS | деплой схемы | mitigate | closed | двухшаговый деплой выполнен (78-10, затем 78-11); `tables/observerLinks.ts:20` status обязателен после миграции |
| T-78-13 | EoP | assertObserverAccess | mitigate | closed | `convex/utils/observerAuth.ts:27-33` collect + `some(isActiveLink)`; используется в `getPatientToday.ts:26`, `getPatientHistory.ts:19`; `.first()` запрещён `observerGate.check.mjs:15` |
| T-78-14 | EoP | respondToRequest | mitigate | closed | `respondToRequest.ts:25` `link.patientId !== callerId` -> Forbidden; actor "patient" |
| T-78-15 | IDOR | cancelRequest / revokeLink | mitigate | closed | `cancelRequest.ts:24` observerId === caller; `revokeLink.ts:25-27` участие по обеим ролям; аргументов id пользователя нет |
| T-78-16 | Repudiation | отзыв/отмена | mitigate | closed | строки не удаляются, пишутся status/endedBy/respondedAt (`revokeLink.ts`, `cancelRequest.ts`); `patchPairLinks` сохраняет историю других статусов (WR-05) |
| T-78-17 | EoP | подтверждение просроченного | mitigate | closed | `respondToRequest.ts:35-42` `isPendingExpired` до перехода -> expired |
| T-78-18 | InfoDisc | экран после отзыва | mitigate | closed | `getPatientToday` за шлюзом; `observedPatient/[patientId].tsx:44` `ErrorBoundary` |
| T-78-19 | InfoDisc | перебор кода redeemCode | mitigate | closed | `redeemCode.ts:123-131` три лимитера (`observerCodeGlobal`, `observerCodeRedeem`, `observerCodeGuess`, `throws: true`); после них ни одного `throw`/`failure(`: все ошибочные выходы через `failureCharged()` (`:47-53`, вызовы `:140,146,172,175,180,202`), для legacy возвращает `null`; `failure()` только до лимитов (`:114`); assert `observerGate.check.mjs:58,68` (коммит fc9e193) |
| T-78-20 | InfoDisc | ответ redeemCode | mitigate | closed | `redeemCode.ts` возвращает только `{ok, linkId, status}` или код ошибки; displayName/email/phone в файле нет |
| T-78-21 | DoS | спам запросами и push | mitigate | closed | rate-limit, cooldown (`linkStatus.ts:99-104`), `shouldNotifyRequest`, `isQuietHours`, потолок `MAX_PENDING_PER_PATIENT = 20` (`redeemCode.ts:67`); legacy-ветка больше не обходит лимиты, см. T-78-19 |
| T-78-22 | InfoDisc | различимые ответы | accept | closed | см. журнал принятых рисков |
| T-78-23 | EoP | cron expirePendingLinks | mitigate | closed | `expirePendingLinks.ts` `internalMutation`, только pending -> expired по индексу `byStatusAndRequestedAt`; `crons.ts:22` |
| T-78-24 | InfoDisc | логирование | mitigate | closed | `logError` пишет только `error.message` (`lib/utils/logError.ts`); код в сообщения не попадает |
| T-78-25 | Spoofing | пометка «Врач» | mitigate | closed | `observerSummary.ts:42-49` через `resolveDoctorBadge`; клиент не передаёт |
| T-78-26 | InfoDisc | doctors | mitigate | closed | наружу `{clinic}`; `fullName` в `observerSummary.ts` не встречается |
| T-78-27 | IDOR | getIncomingRequests / getMyObservers | mitigate | closed | `args: {}`, `userId` из `getAuthUserId`, индекс `byPatientId` |
| T-78-28 | InfoDisc | контакты наблюдателя | accept | closed | см. журнал принятых рисков (ужесточено WR-06) |
| T-78-29 | InfoDisc | getObservedPatients pending | mitigate | closed | `getObservedPatients.ts:~86-100` ветка pending до `ctx.db.get`, отдаются status/linkId/requestedAt; порядок закреплён `observerGate.check.mjs:46-51` |
| T-78-30 | InfoDisc | фильтрация на клиенте | mitigate | closed | `getObservedPatients.ts` `if (!isActiveLink(link)) continue` для declined/revoked/expired |
| T-78-31 | InfoDisc | тексты ошибок | mitigate | closed | `maps.tsx:105-156` фиксированные тексты; `REQUEST_NOT_ACCEPTED` -> «Запрос не принят.» |
| T-78-32 | Tampering | отмена чужого запроса | mitigate | closed | серверная проверка `cancelRequest.ts:24`; клиент передаёт только linkId |
| T-78-33 | Spoofing | «Врач» в UI листа | mitigate | closed | `IncomingRequestCard.tsx` рисует из пропа `doctorClinic` <- серверное `doctor` |
| T-78-34 | Repudiation | случайное согласие | mitigate | closed | раздельные `onAccept`/`onDecline` в `IncomingRequestCard.tsx:75,85`; закрытие листа ничего не подтверждает |
| T-78-35 | InfoDisc | тексты ошибок | mitigate | closed | `ObservationRequestSheet.tsx:49-54` generic Toast, `catch {}` без деталей |
| T-78-36 | DoS (UX) | повторное всплытие листа | mitigate | closed | `ObservationRequestSheet.tsx:22,31-33` `seenRef` |
| T-78-37 | Spoofing | «Врач» в ObserverCard | mitigate | closed | `ObserverCard.tsx:18-20,55-57` проп из сервера, не вычисляется |
| T-78-38 | EoP | отзыв | mitigate | closed | `revokeLink.ts` патчит все active-строки пары (`patchPairLinks`, fromStatus "active"); шлюз collect+some(active) |
| T-78-39 | InfoDisc | ошибки ответа | mitigate | closed | `maps.tsx` generic Toast без деталей |
| T-78-40 | Tampering | миграция prod | mitigate | closed | 78-10-SUMMARY: сначала dryRun (6 строк), затем явный ответ `prod-done`; `migrations.ts:19-46` идемпотентна. Примечание: раздельного prod нет (один деплоймент) |
| T-78-41 | DoS | старые клиенты после деплоя | mitigate | closed | решение за пользователем (A7, `prod-done`). Риск реализовался: краш 1.2.1(24); смягчено `supportsPending` (коммит 816d5a2) |
| T-78-42 | EoP | legacy-строки без статуса | mitigate | closed | политика изменена планом 11: `normalizeLinkStatus(undefined) = "expired"` (fail-closed, `linkStatus.ts:50-52`), assert `verifyLinkStatus.ts:121`, схема требует status |
| T-78-43 | EoP | строки без статуса | mitigate | closed | то же, `isActiveLink` строгий |
| T-78-44 | DoS | деплой шага 2 до миграции | mitigate | closed | последовательность 78-10 -> 78-11 соблюдена, `prod-done`; блокера "prod-deferred" нет |
| T-78-45 | EoP | регрессии доступа | mitigate | closed | автоматические assert (`verifyLinkStatus`, `observerGate.check`) + ручной сквозной сценарий (`approved`, 78-11-SUMMARY). Оговорка: пользователь не детализировал шаги |

*Статус: open · closed. Итого: 45 угроз, 45 closed, 0 OPEN.*

---

## Открытые угрозы

Нет. T-78-19 закрыта повторной проверкой 2026-11-22 (коммит fc9e193).

### T-78-19 (CLOSED) — перебор кода через legacy-ветку

Ранее: `failure()` бросала `Error` для клиентов без `supportsPending` после списания лимитов, исключение откатывало записи rate-limiter, и перебор кода не ограничивался.

Проверка текущего кода `convex/observers/redeemCode.ts`:
- Лимиты списываются в `:123-131` (global, redeem по observerId, guess по `observerId:code`), все с `throws: true`.
- `failure()` (бросает для legacy) вызывается единственный раз, в `:114`, до лимитов: проверка формата, ничего не списано.
- После лимитов все ошибочные выходы идут через `failureCharged()` (`:47-53`): `:140` (код не найден), `:146` (сам себе), `:172` (cooldown), `:175` (forbidden), `:180` (noop без связи), `:202` (потолок 20 pending). Для legacy возвращается `null`, для нового клиента `{ok:false, error}`. Исключение не бросается, записи лимитеров сохраняются.
- Успешные выходы (`success()`, `:187`, `:231`) тоже возвращают значение.
- Хелперы после лимитов (`loadPairLinks`, `pickEffectiveLink`, `normalizeLinkStatus`, `isPendingExpired`, `resolveTransition`, `notifyPatient`, `pickLatestTokenRows`, `isQuietHours`): `throw` в `pairLinks.ts`, `linkStatus.ts`, `tokenDedupe.ts`, `pushRules.ts` отсутствует. Бросить могут только `ctx.db`/`ctx.scheduler` при внутренней ошибке (допустимо, не нормальный путь).
- `catch` (`:232-235`) логирует через `logError` и делает `throw error`. Это относится только к исключениям, т.е. к ошибкам самих лимитеров (превышение лимита, задуманное поведение: отказ без списания лишнего) и к неожиданным внутренним сбоям. Ни один нормальный путь управления сюда не попадает после списания.
- Регрессия закреплена: `scripts/checks/observerGate.check.mjs:58` (нет `throw new Error(` между первым лимитом и catch) и `:68` (нет `failure(` после лимитов).

Остаточное отличие (не уязвимость): legacy-клиент получает `null` и покажет «успех» без доступа (см. флаг 3).

---

## Журнал принятых рисков

| ID риска | Угроза | Обоснование | Принял | Дата |
|----------|--------|-------------|--------|------|
| AR-78-01 | T-78-10 | Миграция D-13 переводит в active только уже существовавшие (ранее работавшие) связи; доступ не расширяется; миграция идемпотентна (`migrations.ts:19`). Выполнена 2026-11-17 на 6 строках. | план 78 / пользователь (prod-done) | 2026-11-17 |
| AR-78-02 | T-78-22 | `REQUEST_NOT_ACCEPTED` отличим от `CODE_NOT_FOUND` и раскрывает существование кода; согласовано D-10 (нейтральный текст), перебор ограничен тремя лимитерами, которые больше не обходятся через legacy-ветку (T-78-19 закрыта, fc9e193). | план 78 (D-10) | 2026-11-17 |
| AR-78-03 | T-78-28 | Пациент видит имя наблюдателя для осознанного согласия. Ужесточено WR-06: email и телефон в `getIncomingRequests` маскируются (`observerSummary.ts:5-16`, `maskContacts: true`). Для активных связей (`getMyObservers`) контакты открыты, как и раньше. | план 78 / WR-06 | 2026-11-17 |

---

## Незарегистрированные флаги

Из SUMMARY `## Threat Flags` отдельных незамаппленных пунктов не найдено. Замечания аудитора (не блокеры, предупреждения):

1. Один деплоймент `keen-meerkat-110` для dev и релизных сборок (78-10-SUMMARY): любой dev-деплой и миграция сразу влияют на пользователей; тестовые действия видят реальные данные. Планы исходили из раздельных окружений.
2. `observerCodeGlobal` (300/час, один счётчик на деплоймент, `rateLimit.ts:31-35`): теперь, когда T-78-19 исправлена, несколько аккаунтов смогут исчерпать общий лимит и заблокировать ввод кода всем (DoS), компромисс описан в коде.
3. `redeemCode` legacy-ветка возвращает голый Id связи при успехе (`redeemCode.ts:61`), а после списания лимитов при любой ошибке возвращает `null` без исключения (`:51`, фикс T-78-19). Старый клиент на pending и на ошибку покажет «успех» без доступа (известное остаточное отличие 78-10, принятый компромисс ради сохранения лимитов).
4. Для активных связей `getObservedPatients` отдаёт `displayName` с немаскированными email/телефоном (унаследованное поведение, вне объёма плана).

---

## Журнал аудита

| Дата аудита | Угроз всего | Closed | Open | Выполнил |
|-------------|-------------|--------|------|----------|
| 2026-11-17 | 45 | 44 | 1 | gsd-security-auditor (Claude) |
| 2026-11-22 | 45 | 45 | 0 | gsd-security-auditor (Claude) |

---

## Подпись

- [x] У всех угроз есть disposition (mitigate / accept / transfer)
- [x] Принятые риски записаны в журнал
- [x] `threats_open: 0` подтверждено (T-78-19 закрыта 2026-11-22)
- [x] `status: secured` выставлен во frontmatter

**Утверждение:** secured (2026-11-22)
