---
phase: 79-doctor-data
plan: 02
subsystem: convex-schema
tags: [convex, schema, doctor-data]
requires: []
provides:
  - таблицы weightEntries, accessLogs, dailyAggregates, aggregateRecalcQueue
  - bloodPressureReadings.recordedAt (optional) и индекс byUserIdAndRecordedAt
  - profiles.timezoneOffsetMinutes (optional)
affects: [79-03, 79-04, 79-05, 79-06, 79-07]
key-files:
  created:
    - convex/tables/weightEntries.ts
    - convex/tables/accessLogs.ts
    - convex/tables/dailyAggregates.ts
    - convex/tables/aggregateRecalcQueue.ts
  modified:
    - convex/tables/bloodPressureReadings.ts
    - convex/tables/profiles.ts
    - convex/schema.ts
decisions:
  - "recordedAt давления optional на шаге 1 (T-79-05); обязательность в плане 11"
metrics:
  tasks: 2
  files: 7
completed: 2026-11-22
---

# Phase 79 Plan 02: схема деплоя A Summary

Четыре новые таблицы (вес, журнал доступа, дневные агрегаты, очередь дебаунса), необязательные recordedAt у давления и пояс в профиле, всё зарегистрировано в schema.ts.

## Выполнено

- Задача 1 (093c90a): четыре таблицы по контракту DayAggregateValues, индексы по плану.
- Задача 2 (380f390): recordedAt + индекс byUserIdAndRecordedAt (byUserId сохранён), profiles.timezoneOffsetMinutes, регистрация в schema.ts по алфавиту.

## Верификация

- `npx tsc --noEmit` и `npx eslint convex/tables convex/schema.ts` — без ошибок (в worktree node_modules подключён симлинком из основного репозитория, симлинк не коммитился).

## Deviations from Plan

**1. [Не выполнено намеренно] `npx convex codegen` и `npx convex dev --once`**
- Причина: деплой с worktree в общий dev-деплоймент при параллельных агентах волны может перезаписать схему чужой версией. Все изменения аддитивные (новые таблицы и optional-поля), поэтому деплой безопасен, но его должен выполнить оркестратор после слияния волны: `npx convex codegen && npx convex dev --once`.
- `_generated/dataModel.d.ts` выводится из schema.ts, отдельных правок не требовал; tsc проходит.

## Known Stubs

Нет.

## Self-Check: PASSED
