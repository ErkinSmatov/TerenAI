---
phase: 81-patient-connect
plan: 03
subsystem: observers
tags: [convex, refactor, observer-links, static-check]
requires: [81-01]
provides:
  - "requestObservation / notifyPatient / MAX_PENDING_PER_PATIENT (convex/observers/utils/requestObservation.ts)"
  - "observerGate.check: проверки ядра и convex/connect/**"
affects: [81-04, 81-06, 81-07, 81-09]
key-files:
  created:
    - convex/observers/utils/requestObservation.ts
    - convex/observers/requestObservation.test.ts
  modified:
    - convex/observers/redeemCode.ts
    - scripts/checks/observerGate.check.mjs
requirements: [INVITE-02, INVITE-03, INVITE-05]
metrics:
  tasks: 2
  completed: 2026-11-26
---

# Фаза 81 План 03: ядро requestObservation Summary

Создание запроса наблюдения вынесено из `redeemCode` в общее ядро без throw и без записи `active`. Статическая проверка `observerGate` теперь защищает ядро и будущий `convex/connect/**`.

## Что сделано

- `requestObservation.ts`: перенесена логика (loadPairLinks, pickEffectiveLink, expiry 14 дней, resolveTransition, cooldown/forbidden/noop с WR-07, потолок 20 pending, insert/patch, notifyPatient). Результат: created / existing / cooldown / cap / forbidden. `notifyPatient` получил аргумент `observerId` (под OBS-02 в 81-04), пока шлёт OBS-01.
- `redeemCode.ts`: оставлены формат, три лимитера с `throws: true`, поиск профиля, self-проверка, маппинг результата. `redeemCode.test.ts` (81-01) не менялся и зелёный.
- `requestObservation.test.ts`: 7 тестов (created, existing pending/active, cooldown с выходом после 24 ч, cap, forbidden self, нет active).
- `observerGate.check.mjs`: функция `writesActive` (insert/patch/replace/patchPairLinks и объект в переменной), проверки ядра, обход `convex/connect/**` (нет writesActive, `throws: true`, `console.log`). Старые assert без изменений.

## Результаты проверок

- `npx vitest run convex/observers/redeemCode.test.ts convex/observers/requestObservation.test.ts`: 20 тестов зелёные.
- `npx eslint` по трём файлам и `npx tsc --noEmit`: чисто.
- `node scripts/checks/observerGate.check.mjs` и `npm run check:doctorGate`: OK.
- Самопроверка `writesActive`: проба `ctx.db.patch(id, { status: "active" })` в `convex/connect/gateprobe.ts` даёт `AssertionError: convex/connect/gateprobe.ts: запись status "active" запрещена`; проба `return { kind: "existing", status: "active" as const }` проходит (`observerGate.check: OK`). Файл пробы удалён.

## Deviations from Plan

- В начале выполнения worktree был не на ожидаемой базе, выполнен `git reset --hard bd53078` по инструкции.
- Полный `npx vitest run convex/observers` и `npx convex dev --once` не запускались: по плану это граница волны 2 (оркестратор).

## Self-Check: PASSED

Файлы созданы, коммиты e42eca0 (задача 1) и коммит задачи 2 присутствуют, STATE.md/ROADMAP.md не менялись.
