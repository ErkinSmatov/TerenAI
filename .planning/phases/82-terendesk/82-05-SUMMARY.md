---
phase: 82-terendesk
plan: 05
subsystem: api
tags: [convex, audit, accessLogs, dedup, gateway]

requires:
  - phase: 82-02
    provides: литерал patient_list_viewed, индекс byActorUserIdAndEventAndAt, раздел notes
provides:
  - accessPatient принимает раздел или массив разделов, granted не чаще 1 раза в 15 минут на тройку
  - recordPatientListView с дедупом 15 минут и без id пациентов
affects: [82-06, 82-07]

tech-stack:
  added: []
  patterns: ["дедуп журнала только на запись, проверка связи на каждый вызов"]

key-files:
  modified:
    - convex/doctor/gateway.ts
    - convex/doctor/gateway.test.ts

key-decisions:
  - "При поиске последней записи тройки записи denied исключаются фильтром, чтобы отказ не гасил granted после активации связи"
  - "denied пишется на каждый вызов, раздел равен первому из списка"

requirements-completed: []

duration: 8min
completed: 2026-11-27
---

# Phase 82 Plan 05: Дедуп аудита чтения Summary

**accessPatient пишет granted не чаще раза в 15 минут на тройку (врач, пациент, раздел), отказы пишутся всегда; recordPatientListView оставляет одно событие списка на врача раз в 15 минут.**

## Accomplishments

- accessPatient: нормализация в уникальные разделы, одна проверка hasActiveObserverLink до записей, shouldLogAccess по индексу byObserverIdAndPatientIdAndSectionAndAccessedAt; сигнатура с одним разделом совместима (gateway link, consent.test.ts зелёные).
- recordPatientListView: дедуп по byActorUserIdAndEventAndAt, meta только fn и rows.
- Тесты (новые describe "gateway dedup" и "gateway list view", 7 тестов): повтор и 15 минут, массив из трёх, дубли, denied дважды для pending/revoked, независимость врачей, список, посторонние события, отсутствие id пациента.
- vitest 26/26, check:doctorGate OK, tsc и eslint чистые. В gateway.ts только insert (R6).

## Task Commits

Обе задачи правят одни и те же два файла, поэтому закоммичены одним коммитом: 84aefea.

## Deviations from Plan

- [Rule 1 - Bug] Фильтр `outcome != denied` при чтении последней записи: иначе запись denied до активации связи подавила бы granted на 15 минут.
- Задачи 1 и 2 объединены в один коммит (общие файлы).

## Known Stubs

None.

## Метрики

state.record-metric не вызывался (по указанию, чтобы не тратить время).

## Self-Check: PASSED

Файлы и коммит 84aefea существуют.
