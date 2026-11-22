---
phase: 79-doctor-data
plan: 10
subsystem: observers
tags: [convex, observers, dailyAggregates, history]
requires: [79-02, 79-03, 79-08]
provides:
  - getPatientHistory читает dailyAggregates одним диапазоном по byUserIdAndDate
affects: [79-11]
key-files:
  modified:
    - convex/observers/getPatientHistory.ts
decisions:
  - "Границы дня — пояс пациента (resolveUserTimezone, A1); аргумент timezoneOffsetMinutes оставлен для совместимости клиентов"
  - "К прежней форме ответа добавлены bloodPressure и weight (для Фазы 82)"
metrics:
  tasks: 1
  completed: 2026-11-22
---

# Phase 79 Plan 10: история наблюдателя на dailyAggregates Summary

getPatientHistory после assertObserverAccess читает предрассчитанные dailyAggregates за 30 дней одним запросом, без пересчёта и 30 запросов movement.

## Задачи

1. getPatientHistory на dailyAggregates (40a47a4)

## Deviations from Plan

None - plan executed exactly as written.

## Проверки

tsc, eslint, observerGate.check зелёные; `npx convex dev --once` на dev успешен, prod не затрагивался (prod-deferred). Ручное сравнение 2-3 дней на dev-экране не выполнялось (неинтерактивная сессия) — остаётся на проверку пользователем; на prod агрегаты появятся после отложенного бэкфилла.

## Known Stubs

Нет.

## Self-Check: PASSED

Коммит 40a47a4 существует; файл изменён.
