---
phase: 81-patient-connect
plan: 20
subsystem: connect/security
tags: [hmac, rate-limiter, fail-closed, gap-closure]
requires: ["81-14", "81-15", "81-16", "81-18"]
provides: [hashConnectCode на HMAC, phoneLimiterKey на HMAC, fail closed без секрета]
key-files:
  modified:
    - convex/connect/utils/codeHash.ts
    - convex/doctor/connect/startPhone.ts
    - convex/doctor/connect/issueCode.ts
    - convex/doctor/connect/confirmPhone.ts
    - convex/rateLimit.ts
    - convex/tables/phoneConnections.ts
    - convex/doctor/connect/sendCode.test.ts
    - convex/doctor/connect/startPhone.test.ts
    - convex/doctor/connect/confirmPhone.test.ts
    - convex/connect/pii.test.ts
metrics:
  tasks: 2
  completed: 2026-11-26
---

# Фаза 81, план 20: HMAC для codeHash и ключа лимитера

`hashConnectCode` и `phoneLimiterKey` переведены на `connectHmacHex` (HMAC-SHA-256 с `CONNECT_HASH_SECRET`), без секрета все вызывающие отказывают значением.

## Что сделано

- `codeHash.ts`: `sha256Hex` удалён, обе функции возвращают `string | null`, домены "code" и "phone".
- `startPhone`: `phoneKey === null` даёт `rate_limited` до `rateLimiter.check`, строка не создаётся, лимиты не списываются.
- `issueCode`: при null patch в `failed` / `SERVICE_UNAVAILABLE`, код и hash сброшены, возвращается null, sendCode в Twilio не идёт.
- `confirmPhone`: null на шаге 5 (после `limit`) даёт `code_expired` без throw и без изменения attempts (R9).
- Комментарии в `rateLimit.ts` и `phoneConnections.ts` обновлены.
- Тесты: сверка с независимо посчитанным HMAC, неравенство SHA-256, смена секрета, пустой секрет, sendCode без секрета, сквозной таймаут Twilio (15 с, `failed`/`UNKNOWN`, без номера в логах), startPhone без секрета, confirmPhone при смене и пропаже секрета.
- `pii.test.ts`: ключ `connectPhoneSend` проверяется на формат 64 hex, неравенство старому SHA-256 и зависимость от секрета.

## Проверка мутацией (задача 2)

Локально `phoneLimiterKey` временно возвращён к неподсоленному SHA-256 от `connect:${E164}`: `pii.test.ts` упал. Изменение откатено (`git checkout`), в коммит не попало.

## Инвалидация при выкладке (безвредна, зафиксировано тестом смены секрета)

- Коды, выданные до выкладки, перестают подходить: врач получит `invalid_code` или `code_expired` и отправит код заново (окно не больше 10 минут, TTL кода).
- Окна `connectPhoneSend` по номерам начинаются заново: разово до +3 отправок на номер. `connectNewNumbers`, `connectGlobal`, `connectCodeAttempt` не затронуты.
- Старые строки rate-limiter с SHA-256 ключами остаются в таблице компонента: очистка на dev в 81-22, для prod отдельным шагом при выкладке.

## Проверки

- `npx vitest run`: 27 файлов, 266 тестов зелёные.
- `check:doctorGate`: OK. `observerGate`: OK. `check:doctorApi`: SKIP (TerenDesk не найден в окружении worktree), публичные args не менялись.
- `tsc --noEmit` и `eslint` по затронутым файлам: чисто.
- `grep crypto.subtle.digest codeHash.ts` = 0.

## Отклонения от плана

Базовый коммит worktree был сдвинут относительно ожидаемого, выполнен `git reset --hard 5c125bb` (штатный шаг проверки базы). Прочих отклонений нет.

## Commits

- b1b23e4: feat(81-20) HMAC и fail closed (задача 1)
- второй коммит: test(81-20) pii.test стойкость ключа (задача 2)

## Self-Check: PASSED
