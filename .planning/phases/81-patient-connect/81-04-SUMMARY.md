---
phase: 81-patient-connect
plan: 04
subsystem: observers
tags: [push, observers, doctor, patient-side]
requires: [81-03]
provides: [push OBS-02, имя verified-врача в сводке, текст карточки запроса от врача]
affects: [convex/observers, components/observer, lib/notifications]
key-files:
  modified:
    - lib/notifications/pushCatalog.ts
    - convex/observers/utils/requestObservation.ts
    - convex/observers/utils/observerSummary.ts
    - components/observer/IncomingRequestCard.tsx
  created:
    - convex/observers/observerSummary.test.ts
requirements: [INVITE-02, INVITE-03]
metrics:
  tasks: 2
  completed: 2026-11-26
---

# Phase 81 Plan 04: сторона пациента для запроса врача Summary

Запрос от verified web-врача показывается пациенту с ФИО и пометкой «Врач · Клиника», push идёт отдельным текстом OBS-02, карточка пишет «предлагает наблюдать».

## Что сделано

- `pushCatalog.ts`: тип `PushId` расширен, добавлен `OBS-02` (класс A, url `/app/(tabs)/maps`, имя и клиника в текст не подставляются).
- `requestObservation.ts` (`notifyPatient`): читает `doctors` по `byUserId`, при `resolveDoctorBadge !== null` берёт OBS-02, иначе OBS-01.
- `observerSummary.ts`: `doctorRow` читается до `displayName`; `fullName` (после trim) идёт кандидатом сразу после `observer.name`, только для verified.
- `IncomingRequestCard.tsx`: при `doctorClinic !== null` заголовок «предлагает наблюдать за вашими данными».
- `observerSummary.test.ts`: verified-врач, pending-врач, наблюдатель с name, выбор push OBS-02 и OBS-01.

## Коммиты

- Задача 1: feat(81-04) push OBS-02 и имя врача
- Задача 2: feat(81-04) текст карточки запроса от врача

## Проверка

- vitest (observerSummary, requestObservation, redeemCode): 25 тестов зелёные.
- `observerGate.check.mjs`: OK. eslint по затронутым файлам: чисто.
- `NotificationsProvider.tsx` не менялся. `tsc --noEmit` и весь vitest отложены на границу волны 3, как указано в плане.

## Deviations from Plan

Базовый коммит worktree отличался от ожидаемого, выполнен `git reset --hard 80b3e67` согласно инструкции. Иных отклонений нет.

## Self-Check: PASSED
