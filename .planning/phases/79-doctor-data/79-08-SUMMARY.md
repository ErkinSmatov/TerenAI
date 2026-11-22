---
phase: 79-doctor-data
plan: 08
subsystem: migrations
tags: [convex, migrations, backfill, aggregates, weightEntries]
requires: [79-01, 79-02, 79-03, 79-05, 79-06, 79-07]
provides:
  - миграции бэкфилла recordedAt давления, weightEntries, агрегатов (еда, глюкоза, давление, движение, вес)
  - countWithoutRecordedAt (счётчик полноты)
  - статическая проверка фазы 79
affects: [79-11]
key-files:
  modified:
    - convex/migrations.ts
decisions:
  - "prod-deferred: по решению пользователя на prod ничего не выполняется; prod-команды остаются в блоке «Фаза 79» в convex/migrations.ts"
  - "План 11 (обязательный recordedAt, шаг 2) применяется только на dev"
  - "A1 из 79-03 подтверждено пользователем: пояс пациента = profiles.timezoneOffsetMinutes, иначе pushTokens, иначе 0; историю при смене пояса не пересчитываем"
metrics:
  tasks: 2
  completed: 2026-11-22
---

# Phase 79 Plan 08: миграции бэкфилла Summary

Семь миграций бэкфилла (recordedAt давления, weightEntries, агрегаты по еде, глюкозе, давлению, движению и весу), счётчик полноты и статическая проверка фазы; прогнаны на dev, prod отложен пользователем.

## Задачи

1. Миграции бэкфилла и счётчик полноты (8f25e2e)
2. Статическая проверка фазы, полный набор, прогон на dev (8b69a1a)

## Результаты на dev (terenai-dev)

- 7 миграций success: backfillBloodPressureRecordedAt 6, backfillWeightEntries 37, backfillAggregatesFromMeals 149, Glucose 15, BloodPressure 6, Movement 298, Weights 24
- countWithoutRecordedAt: scanned 6, missing 0, isDone true
- doctorData.check OK, observerGate.check OK, tsc и eslint чистые
- Предположение A2 (ctx.db.insert в migrateOne) подтверждено

## Чекпоинт: prod

Решение пользователя: prod-deferred. На prod ничего не запускалось (ни --prod, ни convex deploy). Команды для prod остаются в блоке «Фаза 79» в convex/migrations.ts. План 11 применяется только на dev.

## Deviations from Plan

None - plan executed exactly as written.

## Self-Check: PASSED

Коммиты 8f25e2e и 8b69a1a найдены в git log.
