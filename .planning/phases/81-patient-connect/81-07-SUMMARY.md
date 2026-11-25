---
phase: 81-patient-connect
plan: 07
subsystem: backend
tags: [convex, connect, otp, observer-links]
requires: ["81-01", "81-03", "81-05"]
provides:
  - findPatientByPhone
  - convertConnection
  - doctor/connect/confirmPhone
affects: [81-08, 81-11]
key-files:
  created:
    - convex/connect/utils/findPatientByPhone.ts
    - convex/connect/utils/convertConnection.ts
    - convex/doctor/connect/confirmPhone.ts
    - convex/doctor/connect/confirmPhone.test.ts
    - convex/doctor/connect/matchExisting.test.ts
decisions:
  - "Неверный код и отказ лимитера возвращаются значением без throw: attempts и connectCodeAttempt не откатываются"
  - "Неверный формат кода отвечает invalid_code до проверки строки и лимитера: лимит и attempts не тратятся"
requirements: [INVITE-01, INVITE-02, INVITE-05]
metrics:
  completed: 2026-11-26
---

# Phase 81 Plan 07: подтверждение номера врачом (путь А, шаг 2) Summary

Врач вводит продиктованный 6-значный код, он сверяется локально по SHA-256 хешу; номер подтверждён, и подключение либо сразу конвертируется в связь `pending` с push, либо ждёт 30 дней.

## Задачи

| Задача | Коммит | Результат |
| --- | --- | --- |
| 1. findPatientByPhone, convertConnection | 61b101e | сопоставление только с владельцем номера, подтверждённым при входе (users.phoneVerificationTime + authAccounts.phoneVerified у whatsapp-otp/telegram-otp, без doctor-провайдеров, без номера ревьюера, из нескольких берётся самый свежий); конвертация через requestObservation удаляет phone и codeHash; 11 тестов |
| 2. confirmPhone | af061a0 | порядок проверок по плану, 12 тестов |

## Проверка

- vitest: confirmPhone (12) и matchExisting (11) зелёные.
- `check:doctorGate`: OK; `observerGate.check`: OK; eslint по файлам плана чистый.
- `npx tsc --noEmit` в worktree без ошибок.
- grep: `safeEqual(` = 1, `connectCodeAttempt` = 1, Twilio/signIn = 0.
- `check:doctorApi` ожидаемо красный: confirmPhone ещё не в манифесте TerenDesk (81-11, волна 4).
- `npx convex dev --once` и полный `vitest run` не запускались (граница волны 3).

## Отклонения от плана

Нет. Известный код в тестах задаётся прямой вставкой строки с `hashConnectCode` через `t.run` (вариант «или t.run» из плана), а не через issueCode.

## Known Stubs

Нет.

## Threat Flags

Нет новых поверхностей сверх threat_model плана.

## Self-Check: PASSED
