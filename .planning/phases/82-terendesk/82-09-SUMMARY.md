---
phase: 82-terendesk
plan: 09
subsystem: api
tags: [convex, doctor, gateway, patients, bola, audit]

requires:
  - phase: 82-05
    provides: accessPatient с дедупом, recordPatientListView
  - phase: 82-06
    provides: listVisibleNotes
  - phase: 82-07
    provides: loadDoctorPatients, loadStatusInputs, loadProfileView
  - phase: 82-08
    provides: loadSeries, loadMealFeed
provides:
  - doctor/patients/list (список пациентов врача со светофором)
  - doctor/patients/get (карточка пациента одной мутацией)
affects: [82-10]

tech-stack:
  patterns: ["verifiedDoctorMutation + await accessPatient первой строкой", "отказ значением без throw"]

key-files:
  created:
    - convex/doctor/patients/list.ts
    - convex/doctor/patients/get.ts
    - convex/doctor/patients/list.test.ts
    - convex/doctor/patients/get.test.ts
    - convex/doctor/patients/noPhoto.test.ts

key-decisions:
  - "list не вызывает accessPatient на строку: BOLA обеспечивает выборка по ctx.gate.userId, в аудит одно событие с дедупом 15 минут"
  - "get: now берётся после accessPatient (R5); профиль отдаётся без name, имя только как patient.displayName"

requirements-completed: []

duration: 20min
completed: 2026-11-27
---

# Phase 82 Plan 09: Мутации списка и карточки пациента Summary

**Шлюз врача получил doctor/patients/list (светофор, последние значения, подпись без контактов) и doctor/patients/get (профиль, статус, ряды 7/30/90, лента питания, заметки клиники) с BOLA-воротами, дедупом журналов и тестом отсутствия фото.**

## Accomplishments

- list.ts: активные пациенты врача, MAX_LIST_ROWS 200 с truncated, общий бюджет сырых чтений LIST_RAW_BUDGET, одно событие patient_list_viewed на 15 минут, accessLogs не пишутся.
- get.ts: первая строка handler - await accessPatient по 7 разделам; чужой, pending и revoked дают { ok: false, code: "no_active_link" } до любого чтения данных.
- Тесты: list 7, get 6, noPhoto 1; JSON ответов и журналов не содержит photoStorageId, id хранилища, mealItems, имён ингредиентов, текста заметки.

## Task Commits

1. Задача 1: 159f936 (list и тесты)
2. Задача 2: b81901b (get и тесты), правка линта отдельным коммитом (f5fc289)
3. Задача 3: 0f8a6ad (noPhoto.test.ts)

## Проверки

- npm test: 35 файлов, 399 тестов зелёные; check:doctorGate OK; doctorData.check OK; tsc и eslint чистые.
- check:doctorApi ожидаемо красный, missingInManifest ровно 5 функций: doctor/notes/create, doctor/notes/remove, doctor/notes/update, doctor/patients/get, doctor/patients/list (missingInCalyo пуст). Манифест TerenDesk обновит 82-10.

## Deviations from Plan

- [Rule 1] Первый коммит get содержал две ошибки eslint в тесте (приведение типа); исправлено отдельным коммитом fix.
- Если у врача нет clinicId (теоретически невозможно после verifiedDoctor), get возвращает no_clinic значением, это после accessPatient.

## Known Stubs

None.

## Метрики

state.record-metric пропущен по указанию. Requirements DPAT-01..DPAT-04 не отмечались (requirements-completed: []).

## Self-Check: PASSED

Пять файлов созданы, коммиты 159f936, b81901b, 0f8a6ad существуют.
