---
phase: 82-terendesk
plan: 10
subsystem: terendesk-contract
tags: [convex-contract, server-actions, labels, terendesk]
requires: [82-09]
provides:
  - "TerenDesk lib/convexApi.ts: api.patients.{list,get}, api.notes.{create,update,remove} и типы ответов"
  - "TerenDesk app/actions/patients.ts: 5 Server Actions с единым исходом PatientOutcome"
  - "TerenDesk lib/patientLabels.ts: русские подписи"
affects: [82-11, 82-12]
tech-stack:
  added: []
  patterns: ["Server Action -> callMutation, единый not_found для no_active_link/not_found/невалидного id"]
key-files:
  created:
    - /Users/smatov/GitLab/TerenDesk/app/actions/patients.ts
    - /Users/smatov/GitLab/TerenDesk/lib/patientLabels.ts
    - /Users/smatov/GitLab/TerenDesk/lib/patientLabels.test.ts
  modified:
    - /Users/smatov/GitLab/TerenDesk/lib/convexApi.ts
    - /Users/smatov/GitLab/TerenDesk/lib/convexApi.manifest.json
    - /Users/smatov/GitLab/TerenDesk/lib/convexApi.test.ts
key-decisions:
  - "Типы ответов сверены с фактическим кодом CalYo, а не с планом"
  - "Ошибки заметок маппятся через NOTE_CODES; прочие отказы списка/карточки получают тексты загрузки"
requirements-completed: []
duration: ~10 мин
completed: 2026-11-27
---

# Phase 82 Plan 10: Контракт TerenDesk и Server Actions Summary

Контракт TerenDesk с 28 функциями CalYo (check:doctorApi зелёный), пять Server Actions пациентов и заметок с zod и единым исходом, модуль русских подписей с тестами.

## Коммиты (репозиторий TerenDesk)
- 2684891 feat(82-10): типы и ссылки Convex, манифест 28 функций
- 16f32de test(82-10): тесты patientLabels
- 40ee284 feat(82-10): Server Actions и русские подписи

## Расхождения с планом
- Фактическая форма `patients.get`: `profile` без `name` (имя только в `patient.displayName`), поэтому `PatientProfileView` не содержит имени; `patients.list` возвращает `{generatedAt, truncated, rows}`; `notes.create/update` возвращают `{ok, note}`, `remove` — `{ok}`. Типы написаны по коду.
- [Rule 1] Первая версия `toFailure` подставляла текст ошибки сохранения заметки для любых прочих кодов; исправлено через `NOTE_CODES`.
- TDD: тестовый файл закоммитирован отдельно до реализации, но падающий прогон (RED) отдельно не выполнялся: тест не запускался без модуля.
- `gsd-sdk state.record-metric` не выполнялся/пропущен по указанию.

## Проверки
TerenDesk: vitest 70/70, tsc, eslint чистые. CalYo: `npm run check:doctorApi` OK. `revalidatePath` и `console.` в actions отсутствуют, `photoStorageId` в convexApi.ts нет.

## Known Stubs
Нет.

## Self-Check: PASSED
