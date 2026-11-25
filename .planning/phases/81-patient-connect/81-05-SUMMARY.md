---
phase: 81-patient-connect
plan: 05
subsystem: backend
tags: [convex, twilio, whatsapp, rate-limiter, connect]
requires: ["81-01", "81-02"]
provides:
  - sendTwilioWhatsAppCode (общий Twilio-хелпер)
  - hashConnectCode, safeEqual, phoneLimiterKey
  - doctor/connect/startPhone, getConnection
  - internal sendCode, issueCode, applySendResult
affects: [81-07, 81-08, 81-10, 81-11]
key-files:
  created:
    - convex/utils/twilioWhatsApp.ts
    - convex/utils/twilioWhatsApp.test.ts
    - convex/connect/utils/codeHash.ts
    - convex/doctor/connect/issueCode.ts
    - convex/doctor/connect/applySendResult.ts
    - convex/doctor/connect/sendCode.ts
    - convex/doctor/connect/sendCode.test.ts
    - convex/doctor/connect/startPhone.ts
    - convex/doctor/connect/getConnection.ts
    - convex/doctor/connect/startPhone.test.ts
  modified: [convex/WhatsAppOTP.ts]
decisions:
  - "A1 (R-1): код подключения проверяется локально по SHA-256 хешу, а не через Twilio VerificationCheck; подтверждается пользователем в 81-13"
  - "Порядок лимитов: connectNewNumbers (только для нового номера) -> connectPhoneSend (ключ хеш) -> connectGlobal; сначала check всех, потом limit, без throw"
requirements: [INVITE-01, INVITE-05]
metrics:
  completed: 2026-11-26
---

# Phase 81 Plan 05: отправка кода врачом (путь А, шаг 1) Summary

Врач с 2FA вводит номер, `startPhone` списывает лимиты D-05 без отката, создаёт строку `phoneConnections` и планирует `sendCode`, который генерирует код, хранит только хеш и отправляет код в WhatsApp через общий Twilio-хелпер.

## Задачи

| Задача | Коммит | Результат |
| --- | --- | --- |
| 1. Twilio-хелпер, перевод WhatsAppOTP | bd5f759 | Запрос в Twilio вынесен без изменения поведения; лимиты otpSend/otpSendGlobal и fail(code) остались; 5 тестов |
| 2. Хеши и конвейер отправки | 9a31199 | codeHash.ts, issueCode, applySendResult, sendCode; 6 тестов (код не найден ни в базе, ни в _scheduled_functions) |
| 3. startPhone и getConnection | 1e63c29 | 6 тестов: шлюз, лимиты, повторы, already_pending, BOLA |

## Проверка

- vitest: twilioWhatsApp (5), sendCode (6), startPhone (6) зелёные.
- `check:doctorGate`: OK; `observerGate.check`, `otpErrors.check`, `otpErrorMessage.check`: OK.
- Отказ любого лимитера не списывает остальные (тест: connectPhoneSend номера 21 = 3, connectGlobal = 180 после 21-го отказа и после 4-го повтора).

## Отклонения от плана

- Решение A1 (R-1): локальная проверка по хешу вместо Twilio VerificationCheck, подтверждается пользователем в 81-13.
- `check:doctorApi` ожидаемо красный: новые публичные функции не в манифесте TerenDesk (81-11, волна 4). Не запускался как зелёный критерий.
- eslint: по `convex/doctor/connect/sendCode.ts` и `startPhone.ts` остаются ошибки `no-unsafe-*` на `internal.doctor.connect.*`, потому что `convex/_generated/api.d.ts` ещё не содержит новых модулей. Исчезнут после `npx convex dev --once` на границе волны 2 (по плану я его не запускал). Остальные файлы eslint-чистые.
- Тесты запускались с временным симлинком node_modules (удалён, не закоммичен). Глобальные `tsc` и `vitest run` отложены на границу волны.
- В тестах врач сидируется с `withClinic: true` (иначе шлюз возвращает `no_clinic`).

## Known Stubs

Нет.

## Threat Flags

Нет новых поверхностей сверх threat_model плана.

## Self-Check: PASSED
