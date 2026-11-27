---
phase: 82-terendesk
plan: 06
subsystem: api
tags: [convex, doctor-notes, gateway, purge]

requires:
  - phase: 82-02
    provides: таблица doctorNotes, литералы note_*, раздел notes
  - phase: 82-03
    provides: normalizeNoteText
  - phase: 82-05
    provides: accessPatient с дедупом
provides:
  - doctor/notes/create, update, remove (шлюз, accessPatient первой строкой)
  - listVisibleNotes и toNoteView (NoteView) для карточки пациента
  - очистка заметок при удалении аккаунта пациента (doctorNotesAsPatient)
affects: [82-08, 82-09]

tech-stack:
  patterns: ["видимость заметок по clinicId просмотрщика, отказы значением без throw"]

key-files:
  created:
    - convex/utils/doctor/notes.ts
    - convex/doctor/notes/create.ts
    - convex/doctor/notes/update.ts
    - convex/doctor/notes/remove.ts
    - convex/doctor/notes/notes.test.ts
  modified:
    - convex/users/purgeUserRows.ts
    - convex/users/deleteUser.ts
    - convex/users/deleteUser.test.ts
    - scripts/checks/doctorData.check.mjs

key-decisions:
  - "Заметки, где удаляемый пользователь автор, не удаляются; authorName становится null (бывший сотрудник клиники)"
  - "Текст заметок не пишется в журналы: meta содержит только fn"

requirements-completed: []

duration: 15min
completed: 2026-11-27
---

# Phase 82 Plan 06: Заметки врача Summary

**Три мутации шлюза для заметок (создать, изменить, удалить только автором), helper видимых заметок по клинике и очистка заметок при удалении аккаунта пациента.**

## Accomplishments

- create/update/remove: accessPatient первой строкой (R5), затем проверка patientId, clinicId, автора; нейтральные not_found / not_author / no_active_link; без throw.
- listVisibleNotes: заметки пациента клиники просмотрщика, от новых к старым, потолок 200; имя автора из doctors (origin web) или null.
- Отзыв связи скрывает заметки, новая активная связь возвращает их; записи не удаляются.
- purgeUserRows и deleteUser получили цель doctorNotesAsPatient; doctorData.check обновлён.
- Тесты: 8 в notes.test.ts, 2 новых в deleteUser.test.ts; vitest convex/doctor и deleteUser 177/177, check:doctorGate OK, tsc и eslint чистые.

## Task Commits

1. Задача 1: e5f158c
2. Задача 2: 82caf31
3. Задача 3: 8374a4e (+ e476517 правка стиля тестов: замена non-null assertion)

## Deviations from Plan

- [Rule 3] Первый коммит задачи 3 содержал авто-исправленные eslint non-null assertions в тестах; заменены хелпером в e476517.

## Флаги на утверждение

- Судьба заметок удалённого врача-автора: по умолчанию заметки остаются (часть истории пациента в клинике), автор показывается как «Бывший сотрудник клиники» (RESEARCH A7). Требуется подтверждение владельца.

## Known Stubs

None.

## Метрики

state.record-metric не вызывался. check:doctorApi ожидаемо красный до плана 82-09 (не проверялся).

## Self-Check: PASSED

Файлы созданы, коммиты e5f158c, 82caf31, 8374a4e, e476517 существуют.
