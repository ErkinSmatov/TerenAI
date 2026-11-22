---
phase: 79-doctor-data
plan: 05
subsystem: weight-history
tags: [convex, weight, history, chart, skia]
requires: [79-01, 79-02, 79-03]
provides:
  - recordWeightEntry(ctx, userId, weightKg, recordedAt)
  - query weights.getHistory
  - WeightHistoryChart
affects: [79-08]
key-files:
  created:
    - convex/utils/recordWeightEntry.ts
    - convex/weights/getHistory.ts
    - components/charts/WeightHistoryChart.tsx
  modified:
    - convex/profiles/updateProfile.ts
    - convex/profiles/completeOnboarding.ts
    - app/app/(settings)/weeklyWeighIn.tsx
    - convex/_generated/api.d.ts
decisions:
  - "Время записи веса серверное Date.now(), клиентскому weightUpdatedAt не доверяем"
requirements: [DDATA-01]
metrics:
  tasks: 2
  completed: 2026-11-22
---

# Phase 79 Plan 05: история веса Summary

Сервер сам пишет weightEntries в updateProfile и completeOnboarding (старые клиенты покрыты), query getHistory и линейный график веса на экране «Обновить вес».

## Задачи

1. Серверная запись истории и getHistory (01415e3)
2. WeightHistoryChart и подключение в weeklyWeighIn (54b0335)

## Проверка

codegen, tsc, eslint, verifyWeightEntries OK; `npx convex dev --once` на dev успешен.

## Deviations from Plan

- [Rule 1] В графике расчёт отображаемого значения вынесен в модульную функцию toDisplay: иначе eslint-disable react-hooks ломал React Compiler.
- График без сглаживания (прямые линии) и без Skia-градиента, проще образца BloodPressureLineChart.

## Known Stubs

None.

## Self-Check: PASSED
