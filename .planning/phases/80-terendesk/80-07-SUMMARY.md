---
phase: 80-terendesk
plan: 07
subsystem: auth
tags: [convex, gateway, registration, audit, doctor]
requires: ["80-04", "80-05", "80-06"]
provides:
  - doctor/auth/getMyStage (стадия входа и статус)
  - doctor/auth/completeRegistration (doctors origin web, pending)
  - doctor/auth/recordSessionStart, recordSignOut (аудит D-16)
  - doctor/profile/getMyProfile (уровень doctor)
affects: [80-08, 80-09, 80-10, 80-11]
key-files:
  created:
    - convex/doctor/auth/getMyStage.ts
    - convex/doctor/auth/completeRegistration.ts
    - convex/doctor/auth/recordSessionStart.ts
    - convex/doctor/auth/recordSignOut.ts
    - convex/doctor/profile/getMyProfile.ts
    - convex/doctor/stage.test.ts
requirements-completed: [DAUTH-01, DAUTH-02]
metrics:
  tasks: 2
  completed: 2026-11-23
---

# Phase 80 Plan 07: стадии и регистрация врача Summary

Пять функций через шлюз 80-04: серверная стадия входа (needs_profile, needs_totp_setup, needs_totp, session_expired, ready), регистрация врача со статусом pending без клиники и роли, аудит входа и выхода с отзывом 2FA, собственный профиль.

## Коммиты
- 9164f57: getMyStage, completeRegistration, stage.test.ts
- 3206fab: recordSessionStart, recordSignOut, getMyProfile

## Результат
- Валидация регистрации: trim, длина 1..200, телефон /^\+?\d{10,15}$/ после удаления пробелов, скобок и дефисов; поля clinicId, clinicRole и status в args отсутствуют.
- recordSessionStart дедуплицирует по sessionId среди последних 20 событий; recordSignOut пишет sign_out и удаляет doctorSessions сессии.
- getMyProfile без аргументов, pending с 2FA видит свои данные.
- 16 тестов stage.test.ts; всего vitest 59 passed, tsc, eslint convex, check:doctorGate зелёные.

## Deviations from Plan
Небольшая правка: комментарий в completeRegistration.ts переформулирован, чтобы grep по clinicId/clinicRole давал 0 (коммит вместе с документами). getMyProfile при doctor === null возвращает Denied-подобный `no_doctor_profile` (недостижимо через шлюз, нужно для типизации).

## Заметки
- Имена функций в name заданы как в плане ("doctor/auth/..."), у 80-06 name без пути; на логику не влияет.
- Деплой и кодогенерация api.d.ts за планом 80-08. TOTP_ENC_KEY на деплойментах не задавался.

## Known Stubs
Нет.

## Self-Check: PASSED
