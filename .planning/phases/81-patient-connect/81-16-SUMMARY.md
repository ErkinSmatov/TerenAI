---
phase: 81-patient-connect
plan: 16
subsystem: convex/doctor/connect
tags: [gap-closure, WR-01, WR-08, race, rate-limit]
requires: []
provides:
  - phoneConnections.sendGeneration (optional)
  - confirmPhone ответ code_sending
affects: [81-19 (обработка code_sending в TerenDesk)]
key-files:
  modified:
    - convex/tables/phoneConnections.ts
    - convex/doctor/connect/startPhone.ts
    - convex/doctor/connect/issueCode.ts
    - convex/doctor/connect/applySendResult.ts
    - convex/doctor/connect/sendCode.ts
    - convex/doctor/connect/confirmPhone.ts
    - convex/doctor/connect/sendCode.test.ts
    - convex/doctor/connect/startPhone.test.ts
    - convex/doctor/connect/confirmPhone.test.ts
decisions:
  - "Поколение отправки (sendGeneration) вместо отказа startPhone при sending"
requirements: [INVITE-01, INVITE-05]
completed: 2026-11-26
---

# Phase 81 Plan 16: гонка отправок кода и code_sending Summary

Поколение отправки sendGeneration защищает действующий код от результатов устаревших sendCode, а confirmPhone во время отправки отвечает code_sending, не тратя попытки и лимит.

## Что сделано

- Задача 1 (коммит b007272): optional-поле `sendGeneration`; `startPhone` ставит 1 для новой строки и +1 при повторе, передаёт `generation` в `sendCode`; `issueCode` и `applySendResult` возвращают null при несовпадении `(row.sendGeneration ?? 0)` и `(args.generation ?? 0)`; в `sendCode` флаг `delivered`: сбой записи результата после доставки приводит к повтору `applySendResult("sent")`, а не к failed.
- Задача 2: `confirmPhone` возвращает `{ ok: false, code: "code_sending" }` при `sendState === "sending"` после BOLA и до `rateLimiter.limit`.

## Тесты

Добавлены: повтор startPhone (generation 2), игнорирование прежнего поколения в issueCode и applySendResult, legacy без поля, сценарий гонки (запоздавший failed поколения 1 не стирает код поколения 2), code_sending без списания лимита (getValue до и после), BOLA и формат при sending.
Проверено: vitest convex/doctor/connect и convex/connect/pii.test.ts (104 теста зелёные), `check:doctorGate` OK, eslint и `tsc --noEmit` чистые. `check:doctorApi` пропущен (SKIP: TerenDesk не найден в окружении worktree).

## Deviations from Plan

Существующие тесты confirmPhone сеют sendState "sent", правок сидов не потребовалось. Отдельный тест «доставка прошла, applySendResult("sent") упал» (ветка catch с повтором) не добавлен: в convex-test нет простого способа заставить мутацию упасть один раз; ветка покрыта только ревью кода. В остальном план выполнен как написан.

## Заметки для оркестратора

Схема меняется только optional-полем: нужен деплой на dev на границе волны. Новый ответ `code_sending` должен быть обработан в TerenDesk (план 81-19).

## Self-Check: PASSED
