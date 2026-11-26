---
phase: 81-patient-connect
plan: 21
subsystem: connect/rate-limit
tags: [security, hmac, rate-limiter, gap-closure]
requires: [81-14, 81-15]
provides:
  - observerCodeGuess с HMAC-ключом observerGuessKey в обоих путях
affects: [convex/observers/redeemCode.ts, convex/doctor/connect/redeemPatientCode.ts]
key-files:
  modified:
    - convex/observers/redeemCode.ts
    - convex/doctor/connect/redeemPatientCode.ts
    - convex/observers/redeemCode.test.ts
    - convex/doctor/connect/redeemPatientCode.test.ts
decisions:
  - "Ключ observerCodeGuess один и тот же HMAC в приложении и кабинете, лимит пары общий"
  - "Без секрета отказ до списания лимитов (fail closed)"
metrics:
  completed: 2026-11-26
  tasks: 1
requirements: [INVITE-03, INVITE-05]
---

# Phase 81 Plan 21: HMAC-ключ observerCodeGuess Summary

Открытый 5-значный код пациента убран из ключа лимитера observerCodeGuess: в обоих путях (приложение и кабинет врача) используется `observerGuessKey(userId, code)`.

## Что сделано

- `observers/redeemCode.ts`: ключ вычисляется после проверки формата и до первого `rateLimiter.limit`. При null (нет секрета) возвращается `failure(notFound, supportsPending)`, legacy бросает "Code not found". Порядок лимитов и `throws: true` не менялись.
- `doctor/connect/redeemPatientCode.ts`: ключ вычисляется до массива лимитов. При null возвращается `rate_limited` без списания, без throw (R9).
- Тесты (+6): ключ 64 hex без подстроки кода в обоих путях; перекрёстный лимит 5+1 в обе стороны; fail closed в обоих путях (лимитер не вызывался, связи нет).

## Проверка

vitest (redeemCode, redeemPatientCode, pii, consent): 35 passed; observerGate OK; doctorGate OK; eslint и tsc чистые; `observerGuessKey(` встречается по 1 разу в каждом файле.

## Коммиты

- fix(81-21): HMAC-ключ observerCodeGuess вместо открытого кода в обоих путях

## Отклонения от плана

Нет. Единственное: worktree был создан на старой базе, выполнен `git reset --hard 5c125bb` по инструкции.

## Эксплуатация

Окна observerCodeGuess сбрасываются при выкладке (ключи новые). На prod CONNECT_HASH_SECRET обязателен до выкладки (81-14 user_setup), иначе подключение по коду отказывает.

## Self-Check: PASSED
