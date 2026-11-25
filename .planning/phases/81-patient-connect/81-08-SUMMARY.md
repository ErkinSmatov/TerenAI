---
phase: 81-patient-connect
plan: 08
subsystem: backend
tags: [convex, connect, auth-hook, observer-links]
requires: ["81-07"]
provides:
  - connect/claimByPhone
  - scheduleConnectClaim
affects: [81-09, 81-11]
key-files:
  created:
    - convex/connect/claimByPhone.ts
    - convex/connect/utils/claimHook.ts
    - convex/connect/claimByPhone.test.ts
  modified:
    - convex/auth.ts
decisions:
  - "claimed считает только конвертации в awaiting_patient; already_connected и unavailable удаляют строку, но в счётчик не входят"
  - "findPatientByPhone вызывается с opts {} (параметр обязательный в сигнатуре 81-07)"
requirements: [INVITE-02, INVITE-05]
metrics:
  completed: 2026-11-26
---

# Phase 81 Plan 08: сопоставление подключения при входе пациента Summary

Хук в `createOrUpdateUser` на шаге проверки кода планирует идемпотентную `claimByPhone`, которая превращает ожидающие подключения врачей в запросы `pending` у подтверждённого владельца номера (срок 14 дней считается от входа).

## Задачи

| Задача | Коммит | Результат |
| --- | --- | --- |
| 1. claimByPhone | 49bc50c | internalMutation `{ userId }` -> `{ claimed }`; требует phone и phoneVerificationTime, повторно проверяет `findPatientByPhone(phone) === userId`, берёт строки byPhone со статусом awaiting_install и живым expiresAt (take 20), конвертирует через convertConnection, аудит connect_matched без номера; всё в try/catch с logError; 6 тестов |
| 2. scheduleConnectClaim + auth.ts | 2505900 | хук только для type verification, не врач, phoneVerified === true, индексное чтение byPhone, runAfter(0, ..., { userId }); один вызов в createOrUpdateUser после создания profiles; 5 тестов |

## Проверка

- vitest: claimByPhone.test.ts (11) и authUserLinking.test.ts (6) зелёные.
- `observerGate.check`: OK; `check:doctorGate`: OK.
- grep: `scheduleConnectClaim(` в auth.ts = 1; `"verification"` в claimHook.ts = 1; runAfter передаёт только `{ userId }`.
- `npx convex dev --once`, `tsc --noEmit` и полный `vitest run` не запускались (граница волны 4).

## Отклонения от плана

Нет.

## Заметки для оркестратора

- eslint даёт 2 ошибки `no-unsafe-member-access` на `internal.connect.claimByPhone` (claimHook.ts:34, claimByPhone.test.ts:45): причина только в устаревшем `convex/_generated/api.d.ts`. Исчезнут после `convex dev --once` на границе волны; сгенерированные файлы не правились. Для tsc ожидаема аналогичная ошибка до codegen.

## Known Stubs

Нет.

## Threat Flags

Нет новых поверхностей сверх threat_model плана.

## Self-Check: PASSED
