---
phase: 79-doctor-data
plan: 03
subsystem: aggregates-engine
tags: [convex, daily-aggregates, debounce, timezone]
requires: [79-01, 79-02]
provides:
  - resolveUserTimezone, scheduleDayRecalc, scheduleRecalcForTimes, AGGREGATE_RECALC_DELAY_MS
  - internalMutation aggregates.recalcDay
  - mutation profiles.syncTimezone и компонент TimezoneSync
affects: [79-05, 79-06, 79-07, 79-10]
key-files:
  created:
    - convex/aggregates/resolveUserTimezone.ts
    - convex/aggregates/scheduleDayRecalc.ts
    - convex/aggregates/recalcDay.ts
    - convex/profiles/syncTimezone.ts
    - components/profile/TimezoneSync.tsx
  modified:
    - app/app/_layout.tsx
    - convex/_generated/api.d.ts
decisions:
  - "A1 (ТРЕБУЕТ ПОДТВЕРЖДЕНИЯ ПОЛЬЗОВАТЕЛЕМ): пояс пациента = profiles.timezoneOffsetMinutes (syncTimezone), иначе pushTokens, иначе 0; пересчёт истории при смене пояса не делается"
  - "Дебаунс: первая запись ставит задачу на 5 с, остальные склеиваются; строка очереди старше 10 мин считается зависшей"
metrics:
  tasks: 2
  completed: 2026-11-22
---

# Phase 79 Plan 03: движок дневных агрегатов Summary

Резолвер пояса, дебаунс-постановка пересчёта через aggregateRecalcQueue, internal-пересчёт дня из источников и клиентская синхронизация пояса.

## Задачи

1. resolveUserTimezone, scheduleDayRecalc, recalcDay (ef8c9bb)
2. syncTimezone, TimezoneSync, подключение в app/app/_layout.tsx (75620a3)

## Решение для подтверждения

Вариант A1 по часовому поясу (см. decisions): старые версии приложения получают пояс из pushTokens или 0.

## Проверка

`npx convex codegen`, `npx tsc --noEmit`, eslint по затронутым путям чистые; `npx convex dev --once` на dev-деплое успешен.

## Deviations from Plan

- [Rule 1 - Bug] При правке импорта в _layout.tsx возникла синтаксическая ошибка (склеенный `from`), исправлена до коммита.

## Known Stubs

None.

## Self-Check: PASSED
