---
phase: 79-doctor-data
plan: 11
subsystem: schema
tags: [convex, schema, bloodPressure, recordedAt, migration]
requires: [79-08, 79-09, 79-10]
provides:
  - recordedAt давления обязателен в схеме (шаг 2, только dev)
affects: []
key-files:
  modified:
    - convex/schema.ts
    - convex/migrations.ts
    - convex/countWithoutRecordedAt.ts
decisions:
  - "prod-deferred: prod остаётся на шаге 1 схемы (recordedAt optional); шаг 2 на prod деплоить только после миграции prod и проверки countWithoutRecordedAt --prod с missing 0"
  - "A1: пояс пациента = profiles.timezoneOffsetMinutes, иначе pushTokens, иначе 0; история при смене пояса не пересчитывается (подтверждено пользователем)"
metrics:
  tasks: 2
  completed: 2026-11-22
---

# Phase 79 Plan 11: обязательный recordedAt Summary

recordedAt давления сделан обязательным (`v.number()`) в схеме на dev после проверки полноты бэкфилла; prod намеренно оставлен на шаге 1.

## Задачи

1. Обязательный recordedAt и финальная статическая проверка (877f6ba). На dev (keen-meerkat-110) `countWithoutRecordedAt`: missing 0, scanned 6, isDone true. tsc, `eslint .`, 4 verify-скрипта, doctorData.check, observerGate.check, `convex dev --once` проходят.
2. Human-verify: шаги 1-6 сквозного сценария на dev одобрены пользователем. Шаг 7 (prod) отложен по решению пользователя («prod позже»), на prod ничего не выполнялось.

## Состояние prod

Схема prod на шаге 1 (recordedAt optional). Порядок для prod: прогнать миграции, проверить `countWithoutRecordedAt --prod` (missing 0), затем деплой шага 2.

## Deviations from Plan

**1. [Rule 3 - Blocking] eslint no-unnecessary-condition**
- **Issue:** после перехода поля в обязательное eslint падал на проверках в `countWithoutRecordedAt.ts` и `migrations.ts`.
- **Fix:** добавлен `eslint-disable no-unnecessary-condition` (проверки нужны для данных, ещё не мигрированных на prod).
- **Commit:** 877f6ba

## Known Stubs

Нет.

## Self-Check: PASSED
