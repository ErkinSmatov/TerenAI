---
phase: 79-doctor-data
plan: 09
subsystem: bloodPressure
tags: [convex, bloodPressure, recordedAt, observers, reports]
requires: [79-01, 79-02, 79-08]
provides:
  - чтения давления (неделя, месяц, история, наблюдатель, отчёт) по индексу byUserIdAndRecordedAt
  - клиент показывает время измерения через getBloodPressureTime
  - проверка деплоя B давления в doctorData.check.mjs
affects: [79-11]
key-files:
  modified:
    - convex/bloodPressure/getWeekReadings.ts
    - convex/bloodPressure/getMonthReadings.ts
    - convex/bloodPressure/getAllReadings.ts
    - convex/observers/getPatientToday.ts
    - convex/reports/getMonthlyReport.ts
    - app/app/(home)/bloodPressureLog.tsx
    - components/home/HomeBloodPressureSummary.tsx
    - components/charts/BloodPressureLineChart.tsx
    - scripts/checks/doctorData.check.mjs
decisions:
  - "Fallback getBloodPressureTime на _creationTime сохранён для строк без recordedAt"
  - "Шлюз assertObserverAccess в getPatientToday не тронут (observerGate.check зелёный)"
  - "prod не затрагивался (prod-deferred); codegen/dev-деплой только на dev"
metrics:
  tasks: 2
  completed: 2026-11-22
---

# Phase 79 Plan 09: чтения давления по recordedAt Summary

Все серверные чтения давления перешли с _creationTime на индекс byUserIdAndRecordedAt и getBloodPressureTime, клиент показывает время измерения; запись задним числом попадает в свой день.

## Задачи

1. Серверные чтения по recordedAt (efc25b4)
2. Клиент и статическая проверка (3d6fa33)

## Deviations from Plan

None - plan executed exactly as written. Типы пропсов используют Doc<"bloodPressureReadings">, Pick не потребовался. `npx convex dev --once` на dev успешен, изменений в convex/_generated нет.

## Known Stubs

Нет.

## Self-Check: PASSED

Коммиты efc25b4 и 3d6fa33 существуют; tsc, eslint, observerGate.check, doctorData.check зелёные.
