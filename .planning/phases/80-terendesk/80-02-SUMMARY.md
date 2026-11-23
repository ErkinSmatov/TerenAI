---
phase: 80-terendesk
plan: 02
subsystem: database
tags: [convex, schema, rate-limiter, audit, 2fa]
requires: []
provides:
  - таблицы clinics, doctorTotp, doctorSessions, platformAdmins, auditEvents
  - doctors со статусом rejected и полями регистрации/клиники/роли
  - accessLogs.channel и outcome (optional)
  - лимиты doctorSignUp, doctorSignUpGlobal, doctorEmailSend, doctorTotpFail
affects: [80-03, 80-04, 80-13]
tech-stack:
  added: []
  patterns: [аддитивная схема только с optional-полями]
key-files:
  created:
    - convex/tables/clinics.ts
    - convex/tables/doctorTotp.ts
    - convex/tables/doctorSessions.ts
    - convex/tables/platformAdmins.ts
    - convex/tables/auditEvents.ts
  modified:
    - convex/tables/doctors.ts
    - convex/tables/accessLogs.ts
    - convex/schema.ts
    - convex/rateLimit.ts
    - convex/users/deleteUser.ts
    - lib/observers/linkStatus.ts
    - convex/_generated/api.d.ts
    - scripts/checks/doctorData.check.mjs
key-decisions:
  - "auditEvents не удаляется при deleteUser (журнал безопасности без персональных данных)"
requirements-completed: [DAUTH-02, DAUTH-03, DAUTH-04]
duration: 15min
completed: 2026-11-23
---

# Phase 80 Plan 02: Схема TerenDesk Summary

Аддитивное расширение общей Convex-схемы: 5 новых таблиц, расширенные doctors и accessLogs, лимиты врача и каскад удаления; схема задеплоена на dev.

## Коммиты
- 9c89055: определения таблиц, doctors/accessLogs, resolveDoctorBadge
- bc68c78: schema.ts, rateLimit.ts, deleteUser.ts, _generated, правка проверки

## Deviations from Plan

**1. [Rule 3 - Blocking] doctorData.check.mjs считал все v.literal в accessLogs.ts**
- **Issue:** новые literal channel/outcome ломали проверку "число разделов" (10 !== 6).
- **Fix:** проверка ограничена блоком accessSectionValidator.
- **Files modified:** scripts/checks/doctorData.check.mjs
- **Commit:** bc68c78

## Verification
npx convex dev --once (dev, без ошибок валидации), npx tsc --noEmit, npx eslint ., observerGate.check и doctorData.check: все зелёные. Прод не деплоился (80-13).

## Known Stubs
None.

## Self-Check: PASSED
