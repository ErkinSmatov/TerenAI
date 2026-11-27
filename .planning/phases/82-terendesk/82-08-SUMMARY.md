---
phase: 82-terendesk
plan: 08
subsystem: api
tags: [convex, doctor, series, meal-feed, whitelist]

requires:
  - phase: 82-01
    provides: classifyGlucose, classifyBloodPressure, worstLevel, toMmol, GLUCOSE_NORMAL_MMOL, BP_NORMAL
  - phase: 82-03
    provides: mealTypeFor, STEPS_GOAL_PER_DAY
provides:
  - loadSeries (ряды глюкозы, давления, веса, шагов за 7/30/90 дней)
  - loadMealFeed (лента питания по белому списку)
affects: [82-09]

tech-stack:
  patterns: ["raw для 7 дней, dailyAggregates для 30/90", "явное построение объектов без spread"]

key-files:
  created:
    - convex/utils/doctor/series.ts
    - convex/utils/doctor/mealFeed.ts
    - convex/utils/doctor/seriesFeed.test.ts

key-decisions:
  - "Сырые выборки берутся desc с take(потолок), затем сортируются по возрастанию: при переполнении теряются самые старые точки, а не свежие"
  - "Сжатие глюкозы до 600 точек: равные временные интервалы, статус группы - худший, min/max сохраняются"
  - "mealDays = clamp(floor(n/7)*7, 7, 90)"
  - "hasMore = есть done-блюдо старше диапазона или упёрлись в MEALS_FEED_CAP"

requirements-completed: []

duration: 15min
completed: 2026-11-27
---

# Phase 82 Plan 08: Ряды графиков и лента питания Summary

**loadSeries отдаёт ряды за 7/30/90 дней с готовыми статусами точек и глюкозой в ммоль/л и мг/дл; loadMealFeed отдаёт только блюда done с КБЖУ по явному белому списку, без фото и ингредиентов.**

## Accomplishments

- series.ts: 7 дней из сырых замеров (потолки 2500/500/500), 30/90 из дневных агрегатов (глюкоза: статус по худшему из min и max, давление по средним), шаги из movementData, stepsGoal 8000, ranges из констант светофора.
- mealFeed.ts: блюда done по byUserIdAndEatenAt, группировка по локальным дням, тип приёма через mealTypeFor, итог дня из dailyAggregates с запасным суммированием, targets из профиля; mealItems и photoStorageId в коде не используются, spread нет.
- Тесты seriesFeed.test.ts: 9/9 (5 loadSeries, 4 loadMealFeed); eslint и tsc чистые.

## Task Commits

1. Задача 1: 7fc32f2 (series.ts и тесты)
2. Задача 2: 3370e97 (mealFeed.ts и тесты)

## Deviations from Plan

- [Rule 1] Убраны non-null assertions в обоих файлах (правило eslint проекта).
- Блюда с пустым eatenAt (до бэкфилла) в ленту не попадают, так как выборка идёт по индексу byUserIdAndEatenAt.

## Known Stubs

None.

## Метрики

state.record-metric пропущен по указанию. Requirements DPAT-02/DPAT-03 не отмечались.

## Self-Check: PASSED

Файлы созданы, коммиты 7fc32f2 и 3370e97 существуют.
