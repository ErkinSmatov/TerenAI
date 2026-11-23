---
phase: 80-terendesk
plan: 04
subsystem: auth
tags: [convex, gateway, convex-helpers, audit, bola]
requires: ["80-01", "80-02"]
provides:
  - convex/doctor/gateway.ts: resolveGate, runGatedMutation, writeAudit, accessPatient, 7 билдеров
  - hasActiveObserverLink в convex/utils/observerAuth.ts
  - фикстуры seedDoctorAccount, seedPatientLink, asSession
  - npm run check:doctorGate
affects: [80-05, 80-06, 80-07, 80-08]
key-files:
  created:
    - convex/doctor/gateway.ts
    - convex/doctor/gateway.test.ts
    - convex/test.fixtures.ts
    - scripts/checks/doctorGate.check.mjs
  modified:
    - convex/utils/observerAuth.ts
    - vitest.config.ts
    - package.json
key-decisions:
  - "Отказ возвращается тонким билдером, а не customMutation: customCtx не умеет вернуть Denied (RESEARCH A4). customQuery/customMutation(query|mutation, customCtx(() => ({}))) служат единой базой, поверх них mutationBuilder/queryBuilder вызывают runGatedMutation/resolveGate."
  - "Типы билдеров заданы явно (RegisteredQuery/RegisteredMutation с R | Denied) через cast: вывод типов customQuery с обобщённым Args не сходится."
requirements-completed: [DAUTH-04, DAUTH-02]
metrics:
  tasks: 3
  completed: 2026-11-23
---

# Phase 80 Plan 04: Шлюз врача Summary

Единый серверный шлюз врача в четыре уровня (authed, doctor, verifiedDoctor, admin) поверх ядра observerLinks, с аудитом отказов без отката и журналом доступа к пациенту.

## Коммиты
- 092aefa: test(80-04) фикстуры и тесты (RED)
- 82f0701: feat(80-04) gateway.ts, hasActiveObserverLink, alias в vitest
- 2322343: feat(80-04) doctorGate.check.mjs и скрипт check:doctorGate

## Результат
- 15 тестов шлюза (account, 2fa, status, admin, audit, link, session) зелёные, всего 18.
- resolveGate: сессия, doctor-password (D-02), doctorSessions по sessionId (D-07), platformAdmins, статус и клиника/роль.
- runGatedMutation при отказе пишет access_denied (meta.code, meta.fn) и возвращает { ok:false, code } без throw.
- accessPatient пишет accessLogs channel web, outcome granted/denied.
- verifiedDoctorQuery отсутствует (D-15).
- doctorGate.check.mjs: правила R1-R8; самопроверка с файлом-нарушителем падает с сообщением R1, файл удалён.

## Deviations from Plan

**1. [Rule 3 - Blocking] Alias "@" в vitest.config.ts**
- **Issue:** observerAuth.ts импортирует "@/lib/observers/linkStatus", vitest не разрешал алиас.
- **Fix:** resolve.alias "@" на корень проекта.
- **Commit:** 82f0701

**2. Правило R2 не применяется к gateway.ts** (у него нет export default); R4 пропускает объявление функции writeAudit.

## Known Stubs
None.

## Верификация
npx vitest run (18 passed), npx tsc --noEmit, npx eslint ., observerGate.check, check:doctorGate: все чисто.

## Self-Check: PASSED
