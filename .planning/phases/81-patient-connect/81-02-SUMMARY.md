---
phase: 81-patient-connect
plan: 02
subsystem: backend
tags: [convex, rate-limiter, audit, static-check]
requires: []
provides:
  - таблица phoneConnections и валидаторы статусов
  - литералы аудита connect_*
  - лимитеры connectNewNumbers, connectPhoneSend, connectGlobal, connectCodeAttempt
  - правило R9 в doctorGate.check.mjs
affects: [81-05, 81-06, 81-10]
key-files:
  created: [convex/tables/phoneConnections.ts]
  modified: [convex/schema.ts, convex/tables/auditEvents.ts, convex/rateLimit.ts, scripts/checks/doctorGate.check.mjs]
decisions:
  - "connectPhoneSend ключуется хешем phoneLimiterKey(e164), а не номером (PII в строках компонента)"
requirements: [INVITE-01, INVITE-04, INVITE-05]
metrics:
  completed: 2026-11-26
---

# Phase 81 Plan 02: фундамент бэкенда пути А Summary

Таблица `phoneConnections` с 5 индексами, пять литералов аудита `connect_*`, четыре отдельных лимитера `connect*` и правило R9, статически запрещающее throw после лимита и запись status "active".

## Задачи

| Задача | Коммит | Результат |
| --- | --- | --- |
| 1. Таблица, аудит, лимитеры | 3b37c77 | phoneConnections зарегистрирована в schema.ts; auditMetaValidator не менялся; otpSend/otpSendGlobal не тронуты; gateway.test.ts 15/15 |
| 2. Правило R9 | см. git log (feat(81-02) R9) | (a) throws: true, (b) throw после rateLimiter.limit(, (c1/c2) запись active |

## Пробы R9

- throw после rateLimiter.limit( — падение: `R9 ...: throw после rateLimiter.limit( откатит списание лимита`
- ctx.db.patch(id, { status: "active" }) — падение: `R9 ...: запись status "active" через insert/patch/replace/patchPairLinks запрещена`
- return { ok: true, status: "active" as const } и тип "pending" | "active" — `doctorGate: OK`

Файл r9probe.ts удалён, итоговый `npm run check:doctorGate` — `doctorGate: OK`.

## Отклонения

Базовый коммит worktree был 03b5e98, выполнен `git reset --hard 64c5152` по инструкции. `convex dev --once` и `tsc` не запускались (по плану — на границе волны 1). Для vitest временно использован симлинк node_modules (не закоммичен).

## Self-Check: PASSED
