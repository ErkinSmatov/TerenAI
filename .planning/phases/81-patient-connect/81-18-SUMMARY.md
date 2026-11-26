---
phase: 81-patient-connect
plan: 18
subsystem: convex/utils
tags: [twilio, timeout, gap-closure, WR-07]
requirements: [INVITE-01]
key-files:
  modified:
    - convex/utils/twilioWhatsApp.ts
    - convex/utils/twilioWhatsApp.test.ts
metrics:
  tasks: 1
  completed: 2026-11-26
---

# Phase 81 Plan 18: Таймаут запроса Twilio Summary

Запрос в Twilio Verify в `sendTwilioWhatsAppCode` ограничен 15 секундами через AbortController; таймер снимается в `finally`.

## Что сделано

- `TWILIO_TIMEOUT_MS = 15_000`, `AbortController`, `signal: controller.signal` в `fetch`, `clearTimeout` в `finally` (покрывает fetch и разбор ответа).
- При `AbortError` лог "WhatsAppOTP timeout" только с `maskPhone`; возврат `{ ok: false, code: "UNKNOWN" }`. Контракт и коды не менялись, вход пациента и sendCode получают таймаут без правок.
- Тесты (фейковые таймеры): 14_999 мс не разрешено, 15_000 мс даёт UNKNOWN; в логе нет номера и кода; после 201 `getTimerCount() === 0`; `signal` является `AbortSignal`.

## Проверка

vitest (twilioWhatsApp + sendCode): 13 тестов зелёные; eslint и `tsc --noEmit` чистые.

## Отклонения

- Базовый коммит worktree был старее ожидаемого, выполнен `git reset --hard 2d6bc02` по инструкции.
- eslint --fix заменил стрелки с void-выражением (no-confusing-void-expression) на блочные; поведение не изменилось.

## Commits

- Задача 1: см. git log (`fix(81-18): таймаут 15 с на запрос Twilio Verify (WR-07)`)

## Self-Check: PASSED
