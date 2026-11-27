---
phase: 82-terendesk
plan: 13
subsystem: terendesk-patient-card
tags: [terendesk, meal-feed, notes, patient-card]
requires: [82-04, 82-10]
provides:
  - "TerenDesk lib/mealFeedView.ts: dayHeading, caloriesProgress, formatMacros, formatNumberRu"
  - "TerenDesk components/patients/card/MealFeed.tsx: лента питания по дням без фото"
  - "TerenDesk components/patients/card/Notes.tsx: заметки врача (создание, правка, удаление)"
affects: [82-14]
tech-stack:
  added: []
  patterns: ["черновик заметки и id редактируемой заметки в локальном useState; список notes приходит пропсом", "текст заметок только JSX-текстом с whitespace-pre-wrap"]
key-files:
  created:
    - /Users/smatov/GitLab/TerenDesk/lib/mealFeedView.ts
    - /Users/smatov/GitLab/TerenDesk/lib/mealFeedView.test.ts
    - /Users/smatov/GitLab/TerenDesk/components/patients/card/MealFeed.tsx
    - /Users/smatov/GitLab/TerenDesk/components/patients/card/Notes.tsx
  modified: []
key-decisions:
  - "Notes не копирует notes в своё состояние: опрос родителя обновляет список, а черновик и редактор переживают это, так как живут отдельно"
  - "Фокус по умолчанию на «Отмена» в AlertDialog обеспечивает Radix (фокус на Cancel), onOpenAutoFocus не переопределялся"
  - "Без нормы (targets null) полоса прогресса и норма БЖУ не выводятся, остаётся итог ккал"
requirements-completed: []
duration: ~8 мин
completed: 2026-11-27
---

# Phase 82 Plan 13: Питание и заметки врача Summary

Плитки «Питание» (лента по дням с КБЖУ, нормой и прогрессом, без фото и ингредиентов) и «Заметки врача» (CRUD автором, подтверждение удаления, черновик переживает опрос и ошибки).

## Что сделано

- **Задача 1** (коммит 3e89833, TerenDesk): `lib/mealFeedView.ts` с 6 тестами, `MealFeed.tsx`: заголовок дня, «{съедено} из {норма} ккал», Progress 8px (#0A0D12 на #E5E7EB, при перерасходе «+N ккал»), БЖУ дня с нормой, строки блюд, «Показать ещё 7 дней» со спиннером, пустое состояние.
- **Задача 2** (коммит 7559f6e, TerenDesk): `Notes.tsx`: список от новых к старым, автор через authorLabel, «изменено …», Textarea 4 строки со счётчиком «{n} из 2000», лаймовая «Сохранить заметку», Pencil/Trash2 44px только при isMine, AlertDialog удаления, обработка redirect / not_found (onAccessLost) / ошибки (toast, текст остаётся).

## Проверка

- `tsc --noEmit` чисто, `eslint .` чисто, `vitest run`: 13 файлов, 96 тестов зелёные.
- grep: photo/img в MealFeed 0; dangerouslySetInnerHTML и router.refresh в Notes 0.

## Deviations from Plan

None - plan executed exactly as written.

## Known Stubs

Нет.

## Threat Flags

Нет новых поверхностей сверх threat_model (T-82-44..47 закрыты: JSX-текст, isMine, без img, AlertDialog).

## Заметки для 82-14

- Визуальная и интерактивная проверка (фокус на «Отмена», поведение при опросе) не выполнялась, отложена на сборку карточки.
- Карточка передаёт notes, обрабатывает onNotesChange (замена списка) и onAccessLost; todayKey/yesterdayKey считает родитель.
- Время приёмов и даты форматируются в локальной зоне браузера (возможен hydration-warning при SSR).

## Self-Check: PASSED
