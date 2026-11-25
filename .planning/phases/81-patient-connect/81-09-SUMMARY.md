---
phase: 81-patient-connect
plan: 09
subsystem: backend
tags: [convex, connect, cron, lifecycle]
requires: ["81-06", "81-07"]
provides:
  - closeConnectionsForLinks
  - internal.connect.expirePhoneConnections.default
affects: [81-08, 81-11]
key-files:
  created:
    - convex/connect/utils/lifecycle.ts
    - convex/connect/lifecycle.test.ts
    - convex/connect/expirePhoneConnections.ts
    - convex/connect/expirePhoneConnections.test.ts
  modified:
    - convex/observers/respondToRequest.ts
    - convex/observers/cancelRequest.ts
    - convex/observers/expirePendingLinks.ts
    - convex/crons.ts
decisions:
  - "closeConnectionsForLinks не бросает: сбой очистки phoneConnections не ломает переход статуса связи"
  - "При expired дополнительно очищаются codeHash и codeExpiresAt вместе с phone"
requirements: [INVITE-02, INVITE-04]
metrics:
  completed: 2026-11-26
---

# Phase 81 Plan 09: жизненный цикл phoneConnections Summary

Строки `phoneConnections` следуют за статусом связи, а hourly-cron гасит сроки 1 сутки / 30 дней / 7 дней: полный номер не живёт дольше нужного.

## Задачи

| Задача | Коммит | Результат |
| --- | --- | --- |
| 1. Очистка при ответе, отмене, истечении | 07e1eed | `closeConnectionsForLinks` (resolved удаляет, expired убирает номер и ставит +7 дней); вставки после `patchPairLinks` в respondToRequest (2 вызова), cancelRequest, expirePendingLinks; 6 тестов |
| 2. Cron expirePhoneConnections | см. git log (feat(81-09): cron) | пачки по 200 на статус, самоперепланирование, try/catch; крон `expire phone connections` раз в час; 6 тестов |

## Проверка

- vitest: lifecycle (6), expirePhoneConnections (6), redeemCode (13) зелёные.
- `observerGate.check`: OK.
- eslint по файлам задачи 1 чистый.
- eslint по задаче 2: 3 ошибки `no-unsafe-member-access` на `internal.connect.expirePhoneConnections` (expirePhoneConnections.ts, его тест, crons.ts) вызваны только устаревшим `convex/_generated/api.d.ts`, модуль ещё не сгенерирован. Исчезнут после `convex codegen` на границе волны 4. Сгенерированные файлы не правились.
- `npx tsc --noEmit`, `convex dev --once`, полный vitest не запускались (граница волны 4).

## Отклонения от плана

Нет. Небольшое дополнение: при переводе в expired очищаются также `codeHash` и `codeExpiresAt` (в духе convertConnection).

## Known Stubs

Нет.

## Threat Flags

Нет новых поверхностей сверх threat_model плана.

## Self-Check: PASSED
