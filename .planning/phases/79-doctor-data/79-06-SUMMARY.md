---
phase: 79-doctor-data
plan: 06
subsystem: blood-pressure-write
tags: [convex, blood-pressure, recordedAt, picker]
requires: [79-01, 79-02, 79-03]
provides:
  - createReading с recordedAt (optional, resolveRecordedAt)
  - MeasurementTimePicker
affects: [79-08]
key-files:
  created:
    - components/health/MeasurementTimePicker.tsx
  modified:
    - convex/bloodPressure/createReading.ts
    - convex/bloodPressure/deleteReading.ts
    - app/app/(add)/bloodPressure.tsx
decisions:
  - "createReading пишет явные поля вместо ...args; старые клиенты получают серверное now"
requirements: [DDATA-02]
metrics:
  tasks: 2
  completed: 2026-11-22
---

# Phase 79 Plan 06: запись давления с recordedAt Summary

Сервер проверяет и сохраняет recordedAt (будущее отклоняется), создание и удаление показания ставят пересчёт дня; форма даёт выбрать прошлое время.

## Задачи

1. Серверная запись и удаление с recordedAt (36ba48e)
2. MeasurementTimePicker и форма давления (коммит задачи 2, см. git log)

## Проверка

codegen, tsc, eslint, verifyRecordedAt OK; `npx convex dev --once` на dev успешен.

## Deviations from Plan

None - plan executed exactly as written.

## Known Stubs

None.

## Self-Check: PASSED
