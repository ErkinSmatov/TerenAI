---
phase: 78
fixed_at: 2026-11-17T00:00:00Z
review_path: .planning/phases/78-confirmed-observation/78-REVIEW.md
iteration: 1
findings_in_scope: 7
fixed: 6
skipped: 1
status: partial
---

# Фаза 78: отчёт об исправлениях по ревью

**Исправлено:** 2026-11-17
**Источник:** .planning/phases/78-confirmed-observation/78-REVIEW.md
**Итерация:** 1

**Итого:**
- Замечаний в области: 7 (Info не входят в область)
- Исправлено: 6
- Пропущено: 1

После каждого исправления проходили `npx tsc --noEmit`, `npx eslint` по изменённым файлам, `npm run script:verifyLinkStatus`, `npm run script:verifyPushRules` и `node scripts/checks/observerGate.check.mjs`. Деплоймент Convex не затрагивался.

## Исправленные замечания

### WR-01: лимитер подбора кода
**Файлы:** `convex/rateLimit.ts`, `convex/observers/redeemCode.ts`
**Коммит:** a2ddcb8
**Что сделано:** добавлен глобальный лимитер `observerCodeGlobal` (300 в час, без key). Лимитер `observerCodeGuess` теперь работает по паре `observerId:code` (5 в час), поэтому чужой аккаунт не блокирует код для остальных. Комментарии исправлены.

### WR-02: обратная совместимость со старым клиентом
**Файлы:** `convex/observers/redeemCode.ts`, `app/app/(tabs)/maps.tsx`
**Коммит:** d984df1
**Что сделано:** в args добавлен `supportsPending: v.optional(v.boolean())`. Без флага работает старый контракт: возвращается голый Id, ошибки бросаются как Error ("Code not found", "Cannot observe yourself"). Тип результата подменён через `as unknown as`, чтобы типизация нового клиента не менялась. В новом контракте броска после списания лимитов нет. `maps.tsx` передаёт `supportsPending: true`. Проверка `observerGate.check.mjs` менять не пришлось: помощники `failure` и `success` стоят вне участка после лимитов.
**Статус:** fixed: requires human verification (логика контракта).

### WR-04: просроченный pending до срабатывания cron
**Файл:** `convex/observers/redeemCode.ts`
**Коммит:** 61af6ae
**Что сделано:** pending старше 14 дней трактуется как `expired`, поэтому запрос оформляется заново.
**Статус:** fixed: requires human verification.

### WR-05: `patchPairLinks` затирает историю других строк
**Файлы:** `convex/observers/utils/pairLinks.ts`, `respondToRequest.ts`, `cancelRequest.ts`, `revokeLink.ts`, `redeemCode.ts`
**Коммит:** 52e34e7
**Что сделано:** `patchPairLinks` получил обязательный аргумент `fromStatus` и трогает только строки в этом статусе. Ответ и отмена затрагивают pending-строки, revoke затрагивает все active-строки (доступ закрывается полностью). В `redeemCode` обновляется только эффективная строка. Миграцию-дедупликацию не делал.
**Статус:** fixed: requires human verification.

### WR-06: раскрытие контактов наблюдателя
**Файлы:** `convex/observers/utils/observerSummary.ts`, `convex/observers/getIncomingRequests.ts`
**Коммит:** 8d34566
**Что сделано:** добавлены `maskEmail` (`a***@domain`) и `maskPhone` (`+***1234`, ведущий + и последние 4 цифры), опция `maskContacts`. Включена только в `getIncomingRequests`. Имя и бейдж врача не менялись, `getMyObservers` не затронут.

### WR-07: push OBS-01 в тихие часы и лимит pending
**Файл:** `convex/observers/redeemCode.ts`
**Коммит:** e5dc6d8
**Что сделано:** отправка вынесена в `notifyPatient`. В noop-ветке для pending с пустым `lastNotifiedAt` она вызывается повторно (с учётом тихих часов и 24-часового дедупа). Добавлен потолок `MAX_PENDING_PER_PATIENT = 20` непросроченных pending на пациента; сверх него возвращается нейтральная `REQUEST_NOT_ACCEPTED` (в legacy-ветке бросается Error). Отложенной отправки по `runAt` нет: повторная попытка происходит только при повторном вводе кода.
**Статус:** fixed: requires human verification.

## Пропущенные замечания

### WR-03: повторный запрос сразу после revoke пациентом
**Файлы:** `lib/observers/linkStatus.ts:77`, `convex/observers/redeemCode.ts`
**Причина:** противоречит принятому допущению A4 (повторный запрос после revoke разрешён сразу, cooldown только после declined). Решение оркестратора.
**Исходное замечание:** пациент, отозвавший доступ, получает тот же запрос заново.

Замечания IN-01, IN-02, IN-03 вне области (fix_scope: critical_warning).

## Прочее

- Исправления выполнены в изолированном worktree и fast-forward влиты в `main`. Коммит WR-07 пересоздан напрямую в `main` после того, как worktree был удалён раньше времени, а часть правок потерялась. Итоговое содержимое проверено теми же проверками.
- `convex/_generated` не менялся, новых convex-модулей нет.

---

_Исправлено: 2026-11-17_
_Исполнитель: Claude (gsd-code-fixer)_
_Итерация: 1_
