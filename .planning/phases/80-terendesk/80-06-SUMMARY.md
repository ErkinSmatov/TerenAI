---
phase: 80-terendesk
plan: 06
subsystem: auth
tags: [totp, otpauth, aes-gcm, rate-limit, doctor]
requires: [80-01, 80-02, 80-04, 80-05]
provides:
  - encryptTotpSecret / decryptTotpSecret (AES-256-GCM, AAD userId, ключ TOTP_ENC_KEY)
  - createTotpSecret, buildTotpUri, matchTotpStep, TWO_FACTOR_TTL_MS
  - мутации doctor/auth/beginTotpEnrollment, confirmTotpEnrollment, verifyTotp
affects: [80-08, 80-10]
key-files:
  created:
    - convex/utils/totpCrypto.ts
    - convex/utils/totpCrypto.test.ts
    - convex/utils/totp.ts
    - convex/utils/totpAttempt.ts
    - convex/doctor/auth/beginTotpEnrollment.ts
    - convex/doctor/auth/confirmTotpEnrollment.ts
    - convex/doctor/auth/verifyTotp.ts
    - convex/doctor/totp.test.ts
  modified:
    - convex/doctor/checkAuthLimit.ts
key-decisions:
  - "Общий порядок проверки кода вынесен в convex/utils/totpAttempt.ts (вне convex/doctor, чтобы не нарушать R2 doctorGate)"
requirements-completed: [DAUTH-01]
metrics:
  tasks: 2
  completed: 2026-11-23
---

# Phase 80 Plan 06: TOTP второй фактор Summary

Серверный TOTP: секрет шифруется AES-256-GCM с AAD userId, коды проверяются с окном 1 и защитой от повтора шага, перебор ограничен 5 ошибками за 15 минут, успешный код создаёт doctorSessions на 12 часов для authSessionId.

## Коммиты
- 7059901: totpCrypto, totp, тесты (10 тестов)
- 5e9ca3a: feat(80-06): мутации и totpAttempt, totp.test.ts (9 тестов), правка checkAuthLimit

## Результат
- begin: profile_required без профиля врача (кроме админа), already_enrolled после подтверждения, повторный begin заменяет секрет; в БД только шифртекст.
- confirm и verify: check до проверки, limit только при неверном коде, без throw после списания; аудит totp_enrolled, totp_verified, totp_failed, totp_locked без кода и секрета.
- verify: существующая doctorSessions возвращает ok или session_expired (12 ч не продлеваются).
- Всего тестов 43, tsc, eslint, check:doctorGate зелёные.

## Deviations from Plan

**1. [Rule 3 - Blocking] checkAuthLimit.ts (из 80-05)** падал на правиле R2 doctorGate (const + отдельный export default), из-за чего `npm run check:doctorGate` не печатал OK. Заменено на `export default internalMutation({...})`, поведение не изменилось.

**2. Общая логика попытки** вынесена в convex/utils/totpAttempt.ts вместо дублирования в двух мутациях.

## Заметки
- TOTP_ENC_KEY нужно задать в env Convex (dev и prod) до деплоя: base64 ровно 32 байта (`openssl rand -base64 32`). Кодогенерация и деплой функций за планом 80-08.
- В тестах время двигается через vi.useFakeTimers({ toFake: ["Date"] }).

## Known Stubs
Нет.

## Self-Check: PASSED
