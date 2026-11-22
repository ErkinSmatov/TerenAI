---
phase: 79
slug: doctor-data
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-11-22
---

# Phase 79 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | none (jest/vitest absent); verify-скрипты `ts-node` + `node:assert`, статические `scripts/checks/*.mjs` |
| **Config file** | none — Wave 0 создаёт скрипты |
| **Quick run command** | `npx tsc --noEmit && npm run script:verifyDailyAggregates && npm run script:verifyRecordedAt` |
| **Full suite command** | `npx tsc --noEmit && npx eslint . && npm run script:verifyDailyAggregates && npm run script:verifyRecordedAt && npm run script:verifyAccessThrottle && npm run script:verifyWeightEntries && node scripts/checks/doctorData.check.mjs && node scripts/checks/observerGate.check.mjs` |
| **Estimated runtime** | ~60 seconds |

---

## Sampling Rate

- **After every task commit:** `npx tsc --noEmit` + релевантный verify-скрипт
- **After every plan wave:** Full suite command
- **Before `/gsd:verify-work`:** Full suite green + ручной сценарий на dev
- **Max feedback latency:** 60 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 79-XX-XX | TBD | TBD | DDATA-01 | — | запись веса на сервере; `deleteUser` чистит таблицу | static + unit | `node scripts/checks/doctorData.check.mjs`, `npm run script:verifyWeightEntries` | ❌ W0 | ⬜ pending |
| 79-XX-XX | TBD | TBD | DDATA-02 | — | `recordedAt` не в будущем; чтения без `_creationTime` | unit + static | `npm run script:verifyRecordedAt`, `node scripts/checks/doctorData.check.mjs` | ❌ W0 | ⬜ pending |
| 79-XX-XX | TBD | TBD | DDATA-03 | T-79 access-log | `assertObserverAccess` первым; `observerId` из сессии; дроссель 15 мин | unit + static | `npm run script:verifyAccessThrottle`, `node scripts/checks/doctorData.check.mjs` | ❌ W0 | ⬜ pending |
| 79-XX-XX | TBD | TBD | DDATA-04 | — | агрегат совпадает с прежним `getPatientHistory`; все писатели планируют пересчёт | unit + static | `npm run script:verifyDailyAggregates`, `node scripts/checks/doctorData.check.mjs` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `scripts/verifyRecordedAt.ts`, `scripts/verifyDailyAggregates.ts`, `scripts/verifyAccessThrottle.ts`, `scripts/verifyWeightEntries.ts` + npm-скрипты `script:verify*`
- [ ] `scripts/checks/doctorData.check.mjs`
- [ ] чистые модули без импорта convex/server: `lib/aggregates/computeDayAggregate.ts`, `lib/observers/shouldLogAccess.ts`, `convex/utils/resolveRecordedAt.ts`

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Миграции на dev | DDATA-01..04 | нет интеграционного фреймворка | `npx convex run migrations:run '{"fn":"...","dryRun":true}'`, затем запуск, `getStatus`, счётчик строк без `recordedAt` = 0 |
| Сценарий врача/пациента | DDATA-02..04 | нужны два аккаунта | давление задним числом → правильный день; еда → агрегат через ~5 с; экран наблюдателя → запись в `accessLogs`, повтор в 15 мин без дубля |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 60s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
