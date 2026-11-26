---
phase: 81-patient-connect
plan: 15
subsystem: connect/security
tags: [hmac, tdd, gap-closure, WR-02, WR-03]
requires: []
provides: [connectHmacHex, observerGuessKey, CONNECT_HASH_SECRET_MIN_LENGTH]
affects: [81-20, 81-21]
key-files:
  created:
    - convex/connect/utils/connectHmac.ts
    - convex/connect/utils/connectHmac.test.ts
  modified:
    - vitest.config.ts
requirements: [INVITE-01, INVITE-03, INVITE-05]
---

# Phase 81 Plan 15: connectHmac Summary

HMAC-SHA-256 с серверным секретом CONNECT_HASH_SECRET, разделением доменов (code, phone, guess) и fail closed (null вместо исключения).

## Что сделано

- `connectHmac.ts`: `connectHmacHex(domain, input)`, `observerGuessKey`, `CONNECT_HASH_SECRET_MIN_LENGTH = 32`. Ключ не кэшируется. Логи только с фиксированными сообщениями, без секрета, input и текста исходного исключения.
- `connectHmac.test.ts`: 8 тестов (формат, детерминизм, независимый HMAC, не равен SHA-256, смена секрета, домены, fail closed для "" и 31 символа с проверкой текста логов, observerGuessKey).
- `vitest.config.ts`: выбран вариант `test.env.CONNECT_HASH_SECRET` (тестовое значение). Запасной вариант с setupFiles не понадобился: edge-runtime видит env.

## Коммиты

- 2cac267 test(81-15): падающие тесты (RED, модуля не было)
- 8a1d2dc feat(81-15): реализация (GREEN)

## Проверка

- vitest весь набор: 26 файлов, 242 теста зелёные
- observerGate.check: OK
- eslint по файлам плана и tsc --noEmit чистые
- `console.` в модуле отсутствует

## Отклонения от плана

Рабочее дерево было на устаревшей базе (03b5e98), выполнен `git reset --hard 2d6bc02` по инструкции worktree_branch_check. Иных отклонений нет.

## Известные заглушки

Нет. Потребителей модуля пока нет (подключают 81-20 и 81-21).

## Self-Check: PASSED
