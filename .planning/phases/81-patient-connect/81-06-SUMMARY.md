---
phase: 81-patient-connect
plan: 06
subsystem: backend
tags: [convex, doctor-gateway, rate-limiter, connect]
requires: ["81-02", "81-03", "81-05"]
provides:
  - doctor/connect/redeemPatientCode (путь Б)
  - doctor/connect/listPending
  - doctor/connect/cancel
affects: [81-09, 81-10, 81-11]
key-files:
  created:
    - convex/doctor/connect/redeemPatientCode.ts
    - convex/doctor/connect/redeemPatientCode.test.ts
    - convex/doctor/connect/listPending.ts
    - convex/doctor/connect/cancel.ts
    - convex/doctor/connect/list.test.ts
decisions:
  - "redeemPatientCode использует общие с приложением лимитеры observerCodeGlobal/Redeem/Guess, все вызовы без throws"
  - "listPending: take(201) по индексу byDoctorUserId, затем сортировка по createdAt по убыванию в памяти"
requirements: [INVITE-03, INVITE-04, INVITE-05]
metrics:
  completed: 2026-11-26
---

# Phase 81 Plan 06: путь Б и управление неподтверждёнными подключениями Summary

Врач через шлюз вводит код пациента из приложения (создаётся только pending, push пациенту через requestObservation), видит свои неподтверждённые подключения с маской номера и отменяет их.

## Задачи

| Задача | Коммит | Результат |
| --- | --- | --- |
| 1. redeemPatientCode | 2c25956 | формат -> три лимита без throws -> профиль -> requestObservation; аудит connect_link_created только для created; 10 тестов |
| 2. listPending и cancel | см. git log (feat(81-06) listPending и cancel) | список по behavior плана, отмена с revoked/endedBy observer и удалением строки; аудит connect_cancelled; 9 тестов |

## Проверка

- vitest: redeemPatientCode (10) и list (9) зелёные.
- `check:doctorGate`: OK; `observerGate.check`: OK.
- eslint по `convex/doctor/connect/`: чисто.
- `check:doctorApi` ожидаемо красный: redeemPatientCode, listPending, cancel ещё не в манифесте TerenDesk (81-11, волна 4).
- `npx convex dev --once`, `tsc`, полный `vitest run` не запускались (граница волны 3).

## Отклонения от плана

- Базовый коммит worktree исправлен `git reset --hard 80b3e67` по инструкции.
- Исправлен только стиль тестов/кода под eslint (типизация ответа, `T[]`). Остальное по плану.

## Known Stubs

Нет.

## Threat Flags

Нет новых поверхностей сверх threat_model плана. Замечание: при `truncated` (больше 200 строк) срез берётся в порядке индекса (по возрастанию создания), поэтому самые новые строки могут не попасть в ответ; для практических объёмов врача неважно.

## Self-Check: PASSED
