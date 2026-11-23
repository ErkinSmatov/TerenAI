---
phase: 80-terendesk
plan: 01
subsystem: testing
tags: [vitest, convex-test, otpauth, edge-runtime, totp]
requires: []
provides:
  - npx vitest run для Convex-функций в edge-runtime
  - makeTest() с зарегистрированным компонентом rateLimiter
  - подтверждение A3 (otpauth в edge-runtime) и A5 (identity subject userId|sessionId)
affects: [80-04, 80-06]
tech-stack:
  added: [vitest 5.1.1, convex-test 0.0.41, "@edge-runtime/vm 5.0.0", otpauth 9.6.0]
  patterns: [тестовые файлы с двумя точками в имени не деплоятся Convex CLI]
key-files:
  created:
    - vitest.config.ts
    - convex/test.setup.ts
    - convex/smoke.test.ts
  modified:
    - package.json
    - package-lock.json
decisions:
  - "convex-test зафиксирован на 0.0.41 (peer convex ^1.16.4); 0.0.73 требует convex ^1.46, convex не обновлялся"
  - "Версии установлены точно (без ^), @convex-dev/auth остался ^0.0.90"
requirements-completed: [DAUTH-01, DAUTH-04]
metrics:
  tasks: 3
  completed: 2026-11-23
---

# Phase 80 Plan 01: Тестовая инфраструктура Summary

vitest + convex-test 0.0.41 в edge-runtime; три spike-теста (otpauth TOTP, identity сессии, AES-GCM через crypto.subtle) зелёные.

## Выполнение

- Задача 1 (checkpoint легитимности пакетов): одобрена пользователем ранее. Перед установкой повторно выполнен `npm view`: у всех четырёх пакетов нет postinstall, репозитории ожидаемые (hectorm/otpauth, vercel/edge-runtime, vitest-dev/vitest, get-convex/convex-test).
- Задача 2: установка, vitest.config.ts, convex/test.setup.ts, скрипт `test`. Коммит a020fea.
- Задача 3: convex/smoke.test.ts. Коммит c249139.

Итоговая версия convex-test: 0.0.41, подошла с первой попытки, перебор версий не потребовался. convex остался 1.27.3.

## Выводы для следующих планов

- **Имитация сессии (A5):** работает `t.withIdentity({ subject: userId + "|" + sessionId }).run(ctx => ...)`; getAuthUserId и getAuthSessionId читают значения корректно. Запасной путь с подменой ctx.auth не понадобился (важно для фикстуры в 80-04). Строки users и authSessions вставляются через `t.run` (`users: {}`, `authSessions: { userId, expirationTime }`).
- **otpauth (A3):** TOTP generate/validate({window:1}) и toString() работают в edge-runtime без "use node".
- **crypto.subtle:** AES-GCM importKey/encrypt/decrypt с additionalData работает (основа totpCrypto в 80-06).
- Регистрация rateLimiter: `import { register } from "@convex-dev/rate-limiter/test"`.

## Deviations from Plan

**1. [Rule 3 - Blocking] Точная фиксация версий** - пакеты установлены с `--save-exact`, чтобы lock соответствовал одобренным версиям (T-80-01-01). Файлы: package.json.

**2. [Rule 1 - Lint] Предупреждение import/no-named-as-default-member** - вместо default-импорта rate-limiter/test использован именованный `register`. Коммит c249139.

## Known Stubs

None.

## Заметки

- Vite предупреждает о ESM в vitest.config.ts (package.json без "type": "module"); на работу не влияет, переименование в .mts можно сделать позже.
- `npm install` сообщает 53 уязвимости в дереве зависимостей; вне области плана, не затрагивалось.

## Верификация

npx vitest run (3 passed), npx tsc --noEmit, npx eslint . - без ошибок и предупреждений.

## Self-Check: PASSED
