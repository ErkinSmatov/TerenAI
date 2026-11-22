---
phase: 79-doctor-data
plan: 07
subsystem: aggregate-recalc-wiring
tags: [convex, aggregates, meals, glucose, movement]
requires: [79-03]
provides:
  - пересчёт дневного агрегата при записи блюд, глюкозы и шагов
affects: [79-08]
key-files:
  modified:
    - convex/meals/createMeal.ts
    - convex/meals/confirmMeal.ts
    - convex/meals/updateMeal.ts
    - convex/meals/updateMealInternal.ts
    - convex/meals/replaceMealItems.ts
    - convex/meals/replaceMealItemsInternal.ts
    - convex/meals/updateMealTotals.ts
    - convex/meals/retryProcessDetectedItems.ts
    - convex/glucose/createReading.ts
    - convex/glucose/deleteReading.ts
    - convex/utils/importGlucoseBatch.ts
    - convex/movement/syncDays.ts
decisions:
  - "Пересчёт ставится в той же мутации после записи; импорт глюкозы — один вызов на пачку"
requirements: [DDATA-04]
metrics:
  tasks: 2
  completed: 2026-11-22
---

# Phase 79 Plan 07: подключение писателей к пересчёту Summary

Все 12 писателей блюд, глюкозы и шагов ставят пересчёт затронутого дня атомарно с записью через scheduleRecalcForTimes / scheduleDayRecalc.

## Задачи

1. Писатели блюд (a7646c4)
2. Писатели глюкозы и шагов (196adb6)

## Проверка

tsc, eslint, `npx convex dev --once` на dev успешны.

## Deviations from Plan

None - plan executed exactly as written. Отдельной мутации удаления блюда нет (только users/deleteUser, вне плана).

## Known Stubs

None.

## Self-Check: PASSED
