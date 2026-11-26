---
phase: 82-terendesk
plan: 01
subsystem: doctor-traffic-light
tags: [tdd, pure-module, thresholds, docs]
requires: []
provides:
  - "lib/doctor/trafficLight.ts: computePatientStatus, classifyGlucose, classifyBloodPressure, worstLevel, toMmol, константы порогов и нормальных зон"
affects: [82-07, 82-08, phase-83]
tech-stack:
  added: []
  patterns: ["чистый модуль без convex/react, время аргументом"]
key-files:
  created:
    - lib/doctor/trafficLight.ts
    - lib/doctor/trafficLight.test.ts
  modified:
    - .planning/ROADMAP.md
    - .planning/REQUIREMENTS.md
    - .planning/phases/82-terendesk/82-UI-SPEC.md
decisions:
  - "Пороги светофора утверждены пользователем 2026-11-27 (D-06), полуоткрытые интервалы, граница к более тяжёлому статусу"
  - "Каноническая единица ммоль/л, мг/дл делится на 18"
metrics:
  tasks: 3
  tests: 59
completed: 2026-11-27
---

# Phase 82 Plan 01: модуль светофора и пороги Summary

Чистый модуль статуса пациента (ok/warning/critical/no_data) с утверждёнными пользователем порогами, 59 тестов на границы, формулировки ROADMAP/REQUIREMENTS/UI-SPEC приведены к решениям фазы.

## Утверждённые пороги

Ответ пользователя (интерактивный вопрос), дословно:

1. Glucose boundaries: half-open intervals, boundary belongs to the more severe status. (critical: <3.0 or >=13.9 mmol/L; attention: [3.0,3.9) and [10.0,13.9); normal: [3.9,10.0). No gaps.)
2. Canonical unit: mmol/L. mg/dL values are converted by dividing by 18. Thresholds 3.0 / 3.9 / 10.0 / 13.9.
3. Blood pressure: confirmed as in the table (critical: SBP >=180 or <90, DBP >=120 or <60; attention: SBP 140-179 or 90-99, DBP 90-119; normal: SBP 100-139, DBP 60-89; result = worse of the two; so 105/55 = critical).
4. Confirmed all of: glucose measurement context ignored; one critical reading within 24h is enough; weight and steps do not participate; a steps row counts as a record only when steps > 0; patient with no records ever gets "нет данных 3 дн." (N=3); 24h window, worst status wins (D-08), not doctor-configurable.

Итоговая непрерывная таблица (ммоль/л):

| Статус | Глюкоза |
|--------|---------|
| критично | < 3,0 или >= 13,9 |
| внимание | [3,0; 3,9) и [10,0; 13,9) |
| в норме | [3,9; 10,0) |

| Статус | Систолическое | Диастолическое |
|--------|---------------|----------------|
| критично | >= 180 или < 90 | >= 120 или < 60 |
| внимание | 140–179 или 90–99 | 90–119 |
| в норме | 100–139 | 60–89 |

Следствие множителя 18 (зафиксировано тестом): 70 мг/дл = 3,89 ммоль/л даёт «внимание», 250 мг/дл = 13,89 даёт «внимание», 251 мг/дл «критично».

## Выполнено

- Задача 1 (чекпоинт): пороги утверждены, записаны выше.
- Задача 2 (TDD): RED `b0f0530`, GREEN `401a251`. 59 тестов, eslint и tsc чистые.
- Задача 3: `c756544`. ROADMAP (критерии 3-5), REQUIREMENTS (DPAT-03 формулировка), UI-SPEC (пороги, лимит запросов убран, цель шагов 8 000, правило имени, тип приёма пищи, «Бывший сотрудник клиники»).

## Deviations from Plan

None - plan executed as written. Мелкая правка: убран non-null assertion по правилу eslint (поведение то же).

Чекбоксы DPAT-01..04 и traceability не менялись по указанию оркестратора (меняется только формулировка DPAT-03).

## Known Stubs

Нет.

## Self-Check: PASSED

Файлы trafficLight.ts, trafficLight.test.ts существуют; коммиты b0f0530, 401a251, c756544 в истории.
