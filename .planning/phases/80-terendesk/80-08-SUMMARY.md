---
phase: 80-terendesk
plan: 08
subsystem: admin
tags: [convex, gateway, admin, clinics, audit, resend]
requires: ["80-04", "80-05", "80-06", "80-07"]
provides:
  - admin/* (11 модулей): платформенный админ, чтения, клиники, роли, верификация, отказ, сброс 2FA, письма
  - кодогенерация и dev-деплой всех функций Фазы 80
affects: [80-09, 80-10, 80-11, 80-12]
key-files:
  created:
    - convex/admin/createPlatformAdmin.ts
    - convex/admin/listDoctors.ts
    - convex/admin/getDoctor.ts
    - convex/admin/listClinics.ts
    - convex/admin/createClinic.ts
    - convex/admin/linkClinic.ts
    - convex/admin/setRole.ts
    - convex/admin/verifyDoctor.ts
    - convex/admin/rejectDoctor.ts
    - convex/admin/resetTotp.ts
    - convex/admin/sendDecisionEmail.ts
    - convex/admin/admin.test.ts
  modified:
    - convex/_generated/api.d.ts
requirements-completed: [DAUTH-02, DAUTH-03, DAUTH-04]
metrics:
  tasks: 3
  completed: 2026-11-23
---

# Phase 80 Plan 08: серверный /admin Summary

Админский бэкенд через adminQuery/adminMutation: заведение платформенного админа только internal-мутацией, списки заявок и клиник, создание клиник, привязка и роль, верификация с проверкой клиники и роли, отказ, сброс 2FA, письма о решении; все функции Фазы 80 сгенерированы и задеплоены на dev.

## Коммиты
- 497082b: createPlatformAdmin, listDoctors, getDoctor, listClinics
- 489e2c5: createClinic, linkClinic, setRole, verifyDoctor, rejectDoctor, resetTotp, sendDecisionEmail, admin.test.ts, api.d.ts

## Результат
- 12 тестов admin.test.ts; всего vitest 71 passed, tsc, eslint ., check:doctorGate, observerGate зелёные.
- Каждая мутация пишет writeAudit (clinic_created, clinic_linked, role_changed, doctor_verified, doctor_rejected, totp_reset); отказ не-админу даёт not_admin и access_denied без изменений данных.
- verifyDoctor без клиники или роли даёт clinic_required; после verified шлюз verifiedDoctor пропускает, после rejectDoctor возвращает not_verified.
- Письма планируются через scheduler.runAfter(0, ...) и в тестах проверяются по _scheduled_functions (полные fake timers, не исполняются).
- Dev-деплой: `npx convex dev --once` на terenai-dev (CONVEX_DEPLOYMENT dev) успешен дважды; prod не затрагивался.

## Публичные функции Фазы 80 (путь:default, для makeFunctionReference)
Без префикса `internal`:
- doctor/auth/getMyStage:default (query)
- doctor/auth/completeRegistration:default
- doctor/auth/recordSessionStart:default
- doctor/auth/recordSignOut:default
- doctor/auth/beginTotpEnrollment:default
- doctor/auth/confirmTotpEnrollment:default
- doctor/auth/verifyTotp:default
- doctor/profile/getMyProfile:default (query)
- admin/listDoctors:default (query)
- admin/getDoctor:default (query)
- admin/listClinics:default (query)
- admin/createClinic:default
- admin/linkClinic:default
- admin/setRole:default
- admin/verifyDoctor:default
- admin/rejectDoctor:default
- admin/resetTotp:default

Internal (клиенту недоступны): admin/createPlatformAdmin:default, admin/sendDecisionEmail:default, doctor/checkAuthLimit:default.

## Deviations from Plan

**1. Задача 3, TOTP_ENC_KEY не задан.** По указанию оркестратора переменные окружения не выставлялись; пункт acceptance "TOTP_ENC_KEY на dev" не выполнен намеренно. Это отложенное действие пользователя (ниже).

**2. Порядок:** `convex dev --once` выполнен до написания тестов, чтобы появилась типизация `internal.admin.sendDecisionEmail`; повторный деплой после коммитов.

## Действия пользователя (pending)
- Задать на dev и prod `TOTP_ENC_KEY` (`openssl rand -base64 32`, разные ключи на dev/prod). Без него beginTotpEnrollment, confirmTotpEnrollment и verifyTotp не будут работать.
- Задать `AUTH_RESEND_KEY` на dev (сейчас отсутствует): иначе sendDecisionEmail и письма подтверждения не отправятся.
- Опционально `DOCTOR_SITE_URL` и `DOCTOR_EMAIL_FROM` (по умолчанию https://terenai-desk.kz и TerenDesk <sign-in@terenaiapp.com>).
- Завести платформенного админа после регистрации: `npx convex run admin/createPlatformAdmin:default '{"email":"..."}'`.

## Known Stubs
Нет.

## Self-Check: PASSED
