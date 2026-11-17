---
phase: 78-confirmed-observation
plan: 11
status: complete
requirements: [LINK-01, LINK-02, LINK-03, LINK-04, LINK-05]
completed: 2026-11-17
---

# План 78-11: шаг 2 схемы, полный прогон проверок, сквозной сценарий

## Задача 1: обязательный status и fail-closed

- `convex/tables/observerLinks.ts`: `status: observerLinkStatusValidator` (без `v.optional`). Деплоймент `keen-meerkat-110` принял схему, значит строк без статуса в данных нет.
- `lib/observers/linkStatus.ts`: `normalizeLinkStatus(undefined)` даёт `expired`, `isActiveLink({})` даёт `false`.
- `scripts/verifyLinkStatus.ts`: заменены два assert из плана и третий legacy-assert (`pickEffectiveLink([pending, legacy])` теперь возвращает pending, потому что строка без статуса — expired).
- Коммит a3ddd86.

## Задача 2: полный набор проверок

Все с кодом 0: `tsc --noEmit`, `eslint .`, `verifyLinkStatus`, `verifyPushRules`, `verifyPushTokenDedupe`, `observerGate.check`, `pushConfig.check`, `themeColors.check`.

Находка: `convex/migrations.ts:22` — `no-unnecessary-condition` после обязательного `status`. Миграция оставлена (она записана как выполненная в компоненте migrations), добавлен точечный `eslint-disable` с причиной. Коммит e6590ce. В `78-VALIDATION.md` отмечено `nyquist_compliant: true`, `wave_0_complete: true`.

## Задача 3: сквозной сценарий на двух аккаунтах

Пользователь ответил **approved** (общее подтверждение). Результаты по отдельным шагам 1–8 пользователь не детализировал, в этом SUMMARY они не расписаны. Сценарий покрывает SC1–SC5: pending без данных, push/бейдж/лист, отказ и «Запрос не принят», подтверждение, отзыв, отмена запроса, пометка врача только у verified, сохранность прежних связей.

## Отступления и замечания

- Деплоймент `keen-meerkat-110` один и для dev, и для релизных (TestFlight) сборок. Подробности и инцидент со сборкой 1.2.1(24) — в 78-10-SUMMARY.md.
- Для старых клиентов `redeemCode` возвращает `{ ok:false }` вместо ошибки, а входящие запросы пациент на сборке 1.2.1(24) не увидит. Пока тестеры не обновятся, подтвердить запрос с их стороны нельзя.
- Ошибок вне файлов фазы проверки не показали.
