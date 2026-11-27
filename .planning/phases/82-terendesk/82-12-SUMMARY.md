---
phase: 82-terendesk
plan: 12
subsystem: terendesk-patient-card
tags: [terendesk, charts, recharts, accessibility, patient-card]
requires: [82-04, 82-10]
provides:
  - "TerenDesk lib/chartSummary.ts: summarize, xTicks, formatDayMonth, formatDayMonthTime"
  - "TerenDesk components/patients/card/ChartTile.tsx: плитка графика с role=img, сводкой и таблицей"
  - "TerenDesk components/patients/card/Charts.tsx: GlucoseChart, BloodPressureChart, WeightChart, StepsChart"
  - "TerenDesk ProfileTile, StateTile"
affects: [82-13, 82-14]
tech-stack:
  added: []
  patterns: ["зоны нормы и статусы точек только с сервера (series.ranges, point.status)", "форма точки по статусу: кружок/ромб"]
key-files:
  created:
    - /Users/smatov/GitLab/TerenDesk/lib/chartSummary.ts
    - /Users/smatov/GitLab/TerenDesk/lib/chartSummary.test.ts
    - /Users/smatov/GitLab/TerenDesk/components/patients/card/ChartTile.tsx
    - /Users/smatov/GitLab/TerenDesk/components/patients/card/Charts.tsx
    - /Users/smatov/GitLab/TerenDesk/components/patients/card/ProfileTile.tsx
    - /Users/smatov/GitLab/TerenDesk/components/patients/card/StateTile.tsx
  modified: []
key-decisions:
  - "Тип профиля называется PatientProfileView (в плане ProfileView); диапазоны в Series называются glucoseMmol/glucoseMgdl/systolic/diastolic, сборку {mmol, mgdl} делает вызывающий код карточки"
  - "Даты на графиках форматируются в локальном часовом поясе браузера (смещение через getTimezoneOffset)"
  - "Последнее значение метрики выводится Display 28px в headerExtra плитки с aria-hidden: смысл дублирует aria-label"
requirements-completed: []
duration: ~10 мин
completed: 2026-11-27
---

# Phase 82 Plan 12: Плитки карточки пациента Summary

Четыре графика на shadcn chart (глюкоза, давление, вес, шаги) с доступной сводкой и таблицей, плитки «Профиль и цели» и «Состояние».

## Что сделано

- **Задача 1** (коммит a943697, TerenDesk): `lib/chartSummary.ts` с тестом (7 тестов), `ChartTile` (role="img" + aria-label, «Показать таблицу»/«Скрыть таблицу» с aria-expanded, пустой период «Нет измерений за выбранный период»), `ProfileTile` («Не указано» для отсутствующих значений, цель шагов из profile.stepsGoal), `StateTile` (причина через reasonText, время последней записи, подпись «Оценка по дневным данным»).
- **Задача 2** (коммит 3100f83, TerenDesk): `Charts.tsx` — глюкоза (линия, ReferenceArea нормы, переключатель ммоль/л | мг/дл, значения берутся из mmol/mgdl без множителя), давление (две серии, две зоны), вес, шаги (столбцы и пунктир цели). Точки: ок — кружок 4px, внимание — кружок #92400E, критично — ромб #B42318. isAnimationActive=false на всех сериях, accessibilityLayer на всех четырёх графиках, лайм не используется.

## Проверка

- `tsc --noEmit` чисто, `eslint` чисто, `vitest run`: 12 файлов, 90 тестов зелёные.
- grep по Charts.tsx: пороги 3,9/13,9/180/140 отсутствуют (T-82-42), C9F14C 0, font-medium/font-bold 0 во всех файлах card.

## Deviations from Plan

Расхождения с фактическим контрактом 82-10 (не баги плана, учтены): тип `PatientProfileView` вместо `ProfileView`; ключи `series.ranges` отличаются от условных в тексте плана. Критичных отклонений нет, новые пакеты не ставились.

## Known Stubs

Нет.

## Threat Flags

Нет новых поверхностей: компоненты ничего не сохраняют и не делают запросов.

## Заметки для 82-13/82-14

- Визуальная проверка графиков (форма точек, зоны, подписи оси) не выполнялась, отложена на 82-14.
- Серверная отрисовка: даты считаются в локальной зоне браузера, возможен hydration-warning, если карточка рендерится на сервере; StateTile помечен suppressHydrationWarning.
- Период и единицы глюкозы (state) держит родительская карточка (82-13).

## Self-Check: PASSED
