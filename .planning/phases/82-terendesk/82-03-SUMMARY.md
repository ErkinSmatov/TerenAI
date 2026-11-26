---
phase: 82-terendesk
plan: 03
subsystem: api
tags: [pure-modules, doctor, vitest, meal-type, notes]

requires:
  - phase: 69-notifications
    provides: MEAL_REMINDER_POINTS, getLocalParts
provides:
  - STEPS_GOAL_PER_DAY = 8000
  - mealTypeFor, MEAL_TYPE_WINDOWS, MEAL_TYPE_HALF_WINDOW_HOURS
  - patientDisplayName (только name и ordinal)
  - NOTE_MAX_LENGTH, normalizeNoteText
affects: [82-06, 82-07]

tech-stack:
  added: []
  patterns: ["чистые модули lib/doctor без convex, окна вычисляются из MEAL_REMINDER_POINTS"]

key-files:
  created:
    - lib/doctor/goals.ts
    - lib/doctor/mealType.ts
    - lib/doctor/patientLabel.ts
    - lib/doctor/notes.ts
    - lib/doctor/doctorHelpers.test.ts
  modified:
    - vitest.config.ts

key-decisions:
  - "Окно типа приёма пищи: час слота -2 ч включительно до +2 ч исключительно; остальное snack"
  - "Подпись пациента не принимает почту и телефон (T-82-07)"

requirements-completed: []

duration: 5min
completed: 2026-11-27
---

# Phase 82 Plan 03: Чистые модули врача Summary

Четыре чистых модуля в lib/doctor (цель шагов 8000, тип приёма пищи по локальному часу, подпись пациента без PII, нормализация текста заметки до 2000 символов) с общим юнит-тестом.

## Commits
- 63bc83e: feat(82-03): чистые модули врача (обе задачи одним коммитом, так как тесты в общем файле)

## Deviations from Plan

**1. [Rule 3 - Blocking] vitest не находил тесты в lib/**
- vitest.config.ts включал только convex/**/*.test.ts; добавлен lib/**/*.test.ts. Все 289 тестов проходят.

**2. [Rule 1 - Неточность плана] Знак пояса**
- План указывал «+300 мин (Алматы)», но соглашение getLocalParts — Date.getTimezoneOffset(), для Алматы это -300. Тесты используют -300; поведение соответствует ожидаемым часам.

## Флаги на утверждение
- Окна типа приёма пищи (значение по умолчанию, ждёт утверждения пользователем): Завтрак [07:00, 11:00), Обед [12:00, 16:00), Ужин [18:00, 22:00), остальное — Перекус. Ширина задаётся MEAL_TYPE_HALF_WINDOW_HOURS = 2 в lib/doctor/mealType.ts.

## Known Stubs
Нет.

## Self-Check: PASSED
