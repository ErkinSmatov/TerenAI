---
phase: 82-terendesk
plan: 11
subsystem: terendesk-patient-list
tags: [terendesk, patients-list, polling, traffic-light, ui]
requires: [82-04, 82-10]
provides:
  - "TerenDesk lib/patientListView.ts: filterPatients, sortPatients, paginate, relativeTime"
  - "TerenDesk components/patients/HealthStatusBadge.tsx: бейдж светофора (иконка + текст + цвет)"
  - "TerenDesk components/patients/PatientList.tsx: клиентский список с опросом 45 с"
  - "TerenDesk /patients: секции «Ожидают согласия» и «Мои пациенты»"
affects: [82-12, 82-14]
tech-stack:
  added: []
  patterns: ["usePolling + отложенное применение данных при фокусе внутри списка", "строка таблицы кликабельна через after:absolute inset-0 на Link"]
key-files:
  created:
    - /Users/smatov/GitLab/TerenDesk/lib/patientListView.ts
    - /Users/smatov/GitLab/TerenDesk/lib/patientListView.test.ts
    - /Users/smatov/GitLab/TerenDesk/components/patients/HealthStatusBadge.tsx
    - /Users/smatov/GitLab/TerenDesk/components/patients/PatientList.tsx
  modified:
    - /Users/smatov/GitLab/TerenDesk/app/(cabinet)/patients/page.tsx
key-decisions:
  - "Относительное время считается от data.generatedAt (серверное время), а не от Date.now(): нет расхождения при гидратации"
  - "При фокусе внутри списка весь свежий ответ откладывается до ухода фокуса (проще, чем замораживать только порядок)"
  - "ConnectWizard теперь показывается всегда справа от h1; VerifiedEmpty с этой страницы убран, компонент остался (используется на главной кабинета)"
requirements-completed: []
duration: ~10 мин
completed: 2026-11-27
---

# Phase 82 Plan 11: Список пациентов TerenDesk Summary

Экран «Мои пациенты» на /patients: светофор, поиск, сортировка, пагинация по 25 и опрос раз в 45 секунд, блок фазы 81 сохранён.

## Задачи

| # | Задача | Коммит (TerenDesk) |
|---|--------|--------------------|
| 1 | Логика списка + HealthStatusBadge (TDD, 13 тестов) | 6c45332 |
| 2 | PatientList и расширение page.tsx | 629f36d |

## Проверки

tsc, eslint, vitest (83 теста) в TerenDesk зелёные. Greps из acceptance: без email/phone/router.refresh в PatientList, `api.patients.list` в page.tsx один раз, цвет лайма в бейдже не используется. Визуальная проверка запланирована в 82-14.

## Deviations from Plan

None по правилам 1-3. Замечания:
- Страница вызывает `api.patients.list` через `callMutation` в try/catch; отказы шлюза мапятся на redirect так же, как в `toFailure` (82-10).
- `metadata.title` оставлен «Пациенты»: шаблон layout даёт «Пациенты — TerenDesk».
- Тест-подход TDD: тест и реализация одним коммитом (RED отдельно не коммитился).
- `gsd-sdk query state.record-metric`: см. отметку ниже.

## Known Stubs

Нет.

## Threat Flags

Нет новой поверхности. T-82-39: выводится только displayName и показатели; T-82-40: только JSX-текст; T-82-41: опрос через usePolling.

## Self-Check: PASSED
Файлы и коммиты 6c45332, 629f36d существуют.
