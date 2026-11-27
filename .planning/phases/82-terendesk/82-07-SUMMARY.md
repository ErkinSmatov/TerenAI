---
phase: 82-terendesk
plan: 07
subsystem: api
tags: [convex, doctor, traffic-light, read-budget]

requires:
  - phase: 82-01
    provides: computePatientStatus, classifyGlucose, константы окна
  - phase: 82-03
    provides: STEPS_GOAL_PER_DAY, patientDisplayName
provides:
  - loadDoctorPatients (активные пациенты врача с порядковым номером)
  - loadStatusInputs, LIST_RAW_BUDGET (входы светофора с бюджетом сырых чтений)
  - loadProfileView (профиль и нормы без email и phone)
affects: [82-08, 82-09]

tech-stack:
  patterns: ["префильтр по dailyAggregates, деградация до min/max при исчерпании бюджета"]

key-files:
  created:
    - convex/utils/doctor/doctorLinks.ts
    - convex/utils/doctor/statusInputs.ts
    - convex/utils/doctor/profileView.ts
    - convex/utils/doctor/statusInputs.test.ts

key-decisions:
  - "Рост в профиле хранится в метрах, врачу отдаётся heightCm = round(height*100)"
  - "В бюджет LIST_RAW_BUDGET входят только сырые замеры глюкозы; давление ограничено take(50) на пациента отдельно"
  - "Упор выборки глюкозы в потолок 400 помечает approximate и подстраховывает агрегатом"

requirements-completed: []

duration: 20min
completed: 2026-11-27
---

# Phase 82 Plan 07: Выборки для списка и карточки врача Summary

**Три helper-модуля: активные пациенты врача с номерами, входы светофора с бюджетом 15 000 сырых замеров и деградацией до дневных агрегатов, профиль для шапки карточки.**

## Accomplishments

- loadDoctorPatients: все связи по byObserverId, номер по порядку первой связи пациента (любой статус), в результате только активная эффективная связь (isActiveLink, pickEffectiveLink).
- loadStatusInputs: последние записи пяти источников (desc first), шаги только при steps > 0 с моментом в конце локального дня; глюкоза читается сырой только если агрегат дня вне нормы, иначе остаётся один lastGlucose; бюджет исчерпан -> min/max агрегатов и approximate = true.
- loadProfileView: возраст, пол, рост, вес (последняя weightEntries, иначе профиль), goalTrack, нормы, stepsGoal 8000; из users только name.
- Тесты 11/11 (vitest), eslint и tsc чистые, .collect() в statusInputs.ts нет.
- Нагрузочный тест: 50 пациентов x 288 CGM в норме + 10 с гипергликемией за одну транзакцию; нормальные не читают сырые данные, потрачено 2 870 из 15 000, все 10 гипергликемиков не ok. Сид уложился в секунды, уменьшать не пришлось.

## Task Commits

1. Задача 1: 032bda5 (doctorLinks, profileView)
2. Задача 2: 01c6ac3 (statusInputs и тесты обеих задач)

## Deviations from Plan

- Тесты задачи 1 лежат в общем statusInputs.test.ts и закоммичены вместе с задачей 2 (файл общий по плану).
- Ожидание в нагрузочном тесте 287 замеров на гипергликемика вместо 288: самый старый замер ровно now - 24 ч вне полуоткрытого окна (поведение верное).
- В профиле «цель по весу» из must_haves не добавлена: контракт плана содержит goalTrack, поля targetWeight нет. Если нужна, добавить в 82-08/09.

## Known Stubs

None.

## Метрики

state.record-metric пропущен по указанию. Requirements DPAT-01..04 не отмечались.

## Self-Check: PASSED

Файлы созданы, коммиты 032bda5 и 01c6ac3 существуют.
