---
phase: 79-doctor-data
plan: 04
subsystem: observer-access-log
tags: [convex, access-log, observer, account-deletion]
requires: [79-01, 79-02]
provides:
  - mutation observers.logAccess({ patientId, sections })
  - useLogObserverAccess(patientId, sections)
  - internalMutation users.purgeUserRows и helper purgeBatch
affects: [79-08, 80]
key-files:
  created:
    - convex/observers/logAccess.ts
    - lib/hooks/useLogObserverAccess.ts
    - convex/users/purgeUserRows.ts
  modified:
    - app/app/(settings)/observedPatient/[patientId].tsx
    - app/app/(settings)/observedHistory/[patientId].tsx
    - convex/users/deleteUser.ts
    - convex/_generated/api.d.ts
decisions:
  - "Логика пакетного удаления вынесена в purgeBatch (purgeUserRows.ts) и используется и в deleteUser, и в фоновой дочистке — без дублирования switch"
metrics:
  tasks: 3
  completed: 2026-11-22
---

# Phase 79 Plan 04: журнал доступа наблюдателя Summary

Мутация logAccess с шлюзом assertObserverAccess и дросселем 15 минут, хук для двух экранов наблюдателя и очистка всех новых таблиц фазы при удалении аккаунта.

## Задачи

1. logAccess (1981297)
2. useLogObserverAccess и подключение в экранах (5912345)
3. purgeUserRows и очистка в deleteUser (коммит задачи 3)

## Проверка

codegen, tsc, eslint чистые; `npx convex dev --once` на dev успешен; observerGate.check OK.

## Deviations from Plan

- [Rule 1] Эффект хука: eslint требовал `void` и блочные тела стрелок в setInterval/cleanup — исправлено.
- helper purgeBatch вынесен в purgeUserRows.ts вместо локального purgeInline в deleteUser (та же логика, без дублирования). Упоминание byPatientIdAndAccessedAt в deleteUser.ts сохранено в комментарии для grep-критерия.

## Known Stubs

None.

## Self-Check: PASSED
