---
phase: 82-terendesk
plan: 02
subsystem: database
tags: [convex, schema, audit, doctorNotes, fixtures]

requires:
  - phase: 80-terendesk-auth
    provides: auditEvents, accessLogs с channel/outcome
  - phase: 81-connect
    provides: литералы аудита подключения
provides:
  - таблица doctorNotes (byPatientIdAndCreatedAt, byAuthorUserId)
  - литералы аудита patient_list_viewed, note_created, note_updated, note_deleted; meta.rows; индекс byActorUserIdAndEventAndAt
  - раздел журнала доступа notes
  - фикстуры seedPatientData и SeedDoctorOpts.clinicId
affects: [82-05, 82-06, 82-07]

tech-stack:
  added: []
  patterns: ["схема только расширяется (optional/union), старые записи валидны"]

key-files:
  created: [convex/tables/doctorNotes.ts]
  modified:
    - convex/schema.ts
    - convex/tables/auditEvents.ts
    - convex/tables/accessLogs.ts
    - lib/observers/accessLog.ts
    - convex/test.fixtures.ts
    - convex/_generated/api.d.ts

key-decisions:
  - "В auditMeta добавлено только rows (число), текст заметок в аудит не попадает"
  - "seedPatientData создаёт минимальную строку foods для mealItems"

requirements-completed: [DPAT-01, DPAT-02, DPAT-03, DPAT-04]

duration: 6min
completed: 2026-11-27
---

# Phase 82 Plan 02: Схема и фикстуры Summary

**Таблица doctorNotes, новые литералы аудита и раздел notes развёрнуты на dev Convex; фикстуры засевают пациента с полным набором данных и второго врача той же клиники.**

## Accomplishments

- doctorNotes зарегистрирована в схеме; аудит расширен четырьмя литералами, meta.rows и индексом для дедупа списка.
- Раздел notes добавлен синхронно в accessLogs и ACCESS_SECTIONS (doctorData.check.mjs: OK).
- seedPatientData: профиль с data и поясом, блюдо done с реальным photoStorageId, удалённое блюдо, mealItems, глюкоза (mmol/L и mg/dL), давление, вес, movementData и dailyAggregates за 3 дня.
- `npx convex codegen` и `npx convex dev --once` (dev:keen-meerkat-110) завершились с кодом 0; prod не затрагивался.

## Task Commits

1. Задача 1: 962f266
2. Задача 2: f387c04
3. Задача 3 (кодогенерация): 8387dbb

## Deviations from Plan

- dataModel.d.ts не перечисляет таблицы поимённо (типы выводятся из импорта schema.js), поэтому `grep doctorNotes` там даёт 0; проверено, что dataModel импортирует schema, а api.d.ts содержит tables/doctorNotes. tsc --noEmit: код 0.
- Для mealItems.nutrientsPer100g использован `as never` у объекта нулей (длинная вложенная структура).

## Known Stubs

None.

## Self-Check: PASSED

Файлы и коммиты 962f266, f387c04, 8387dbb существуют.
