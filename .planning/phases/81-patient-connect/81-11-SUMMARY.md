---
phase: 81-patient-connect
plan: 11
subsystem: terendesk-contract
tags: [terendesk, convex, server-actions, zod, contract]
requires: ["81-05", "81-06", "81-07"]
provides:
  - "api.connect (6 функций) в TerenDesk lib/convexApi.ts"
  - "манифест из 23 функций, check:doctorApi зелёный"
  - "Server Actions подключения пациента (app/actions/connect.ts)"
affects: ["81-12"]
tech-stack:
  added: []
  patterns: ["ConnectOutcome<T> с redirect/message", "zod до вызова Convex"]
key-files:
  created:
    - /Users/smatov/GitLab/TerenDesk/lib/connectErrors.ts
    - /Users/smatov/GitLab/TerenDesk/lib/connectErrors.test.ts
    - /Users/smatov/GitLab/TerenDesk/lib/phoneCountries.ts
    - /Users/smatov/GitLab/TerenDesk/app/actions/connect.ts
  modified:
    - /Users/smatov/GitLab/TerenDesk/lib/convexApi.ts
    - /Users/smatov/GitLab/TerenDesk/lib/convexApi.manifest.json
    - /Users/smatov/GitLab/TerenDesk/lib/convexApi.test.ts
    - /Users/smatov/GitLab/TerenDesk/lib/validation.ts
    - /Users/smatov/GitLab/TerenDesk/lib/validation.test.ts
decisions:
  - "Новые ссылки лежат в отдельной группе api.connect (тест обходит два уровня)"
  - "Код send_failed в connectMessage используется для текстов sendError; getConnectionStateAction кладёт message в data при sendState=failed"
metrics:
  tasks: 2
  completed: 2026-11-26
---

# Phase 81 Plan 11: Контракт TerenDesk и Server Actions подключения Summary

Группа `api.connect` с шестью функциями CalYo, манифест из 23 функций, тексты ответов и пять Server Actions с zod-валидацией и переводом отказов шлюза в редиректы.

## Коммиты

Репозиторий TerenDesk (код плана):
- 539a040 — feat(81-11): группа api.connect, манифест из 23 функций и тексты ответов
- d8dd575 — feat(81-11): схемы ввода, страны и Server Actions подключения пациента

Репозиторий CalYo: коммит SUMMARY (этот файл).

## Проверки

- TerenDesk: `npx vitest run` — 57 тестов зелёные, `npx tsc --noEmit` и `npm run lint` — код 0.
- CalYo: `TERENDESK_DIR=/Users/smatov/GitLab/TerenDesk node scripts/checks/doctorApiContract.check.mjs` — "doctorApiContract: OK" (в worktree путь по умолчанию `../TerenDesk` не работает, поэтому задана переменная).
- Критерии: 5 `export async function`, 6 `safeParse`, 11 `iso:`, `revalidatePath("/patients")` присутствует.

## Отклонения от плана

Нет по существу. Мелочи: `ConnectCountry` выведен из массива (`as const`), чтобы `grep -c "iso:"` давал ровно 11; в `connectErrors.ts` дополнительно экспортирован `sendErrorMessage` и добавлен защитный `Object.hasOwn` (ввод вроде "constructor" не даёт мусорный текст).

## Известные заглушки

Нет.

## Self-Check: PASSED
