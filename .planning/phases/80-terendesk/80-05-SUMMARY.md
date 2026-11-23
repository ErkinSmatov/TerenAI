---
phase: 80-terendesk
plan: 05
subsystem: auth
tags: [convex-auth, password, resend, doctor, rate-limit]
requires: [80-01, 80-02]
provides:
  - провайдер Password doctor-password с подтверждением email и сбросом пароля (8 цифр)
  - изоляция users врача от пациентов в createOrUpdateUser
  - rate limit регистрации и писем сброса (checkAuthLimit)
affects: [80-06, 80-14]
tech-stack:
  added: []
  patterns: [createOrUpdateUser с изоляцией по провайдеру, rate limit через authorize-обёртку]
key-files:
  created:
    - convex/ResendDoctorEmail.ts
    - convex/utils/authUserLinking.ts
    - convex/utils/authUserLinking.test.ts
    - convex/doctor/checkAuthLimit.ts
  modified:
    - convex/auth.ts
    - convex/_generated/api.d.ts
key-decisions:
  - "afterUserCreatedOrUpdated удалён: при заданном createOrUpdateUser @convex-dev/auth 0.0.90 его отключает, создание пациентского profiles перенесено в createOrUpdateUser"
  - "Rate limit подключён через обёртку authorize, т.к. profile() у Password синхронный и не может вызвать runMutation"
  - "Password импортируется как именованный экспорт"
  - "Флаги shouldLinkViaEmail/Phone читаются в рантайме через приведение типа"
  - "Конфиг ...config переопределяет id на doctor-password"
requirements-completed: [DAUTH-01]
duration: n/a
completed: 2026-11-23
---

# Phase 80 Plan 05: провайдер doctor-password Summary

Первый фактор врача: Password-провайдер doctor-password, 8-значные коды подтверждения и сброса, политика пароля от 12 символов, rate limit и отдельная запись users врача без слияния с пациентом.

## Выполнено

1. Задача 1 (f09cb64): `authUserLinking.ts` с `createOrUpdateUserWithDoctorIsolation`, `isDoctorProvider`, `DOCTOR_PASSWORD_PROVIDER_ID` и тесты (изоляция в обе стороны, врачу не создаётся profiles).
2. Задача 2 (39dba95): провайдеры в `auth.ts`, `ResendDoctorEmail.ts` (ResendDoctorVerify и ResendDoctorReset, русский текст), `doctor/checkAuthLimit.ts`, обновлён `api.d.ts`.
3. Задача 3 (checkpoint:human-verify): регрессия входа пациента на dev подтверждена пользователем ("approved").

## Отклонения от плана

- [Rule 3 - Blocking] `afterUserCreatedOrUpdated` удалён: в @convex-dev/auth 0.0.90 он не вызывается при заданном `createOrUpdateUser`. Создание пациентского profiles перенесено в `createOrUpdateUser`.
- [Rule 3 - Blocking] Rate limit подключён через обёртку `authorize`, потому что `profile()` Password синхронный.
- [Rule 3 - Blocking] `Password` — именованный экспорт, не default.
- [Rule 3 - Blocking] Флаги `shouldLinkViaEmail/Phone` читаются в рантайме через приведение типа.
- `...config` переопределяет id на `doctor-password`.

## Известный пробел (re-verify в 80-14)

На dev нет `AUTH_RESEND_KEY`, поэтому полные сценарии с кодом из письма (регистрация врача, подтверждение email, сброс пароля) end-to-end не проверялись. Проверены только регрессия входа пациентов и юнит-тесты. Повторить в 80-14.

## Проверка

`npx vitest run` (24 теста), `npx tsc --noEmit`, `npx eslint .` — зелёные.

## Known Stubs

Нет.

## Self-Check: PASSED
