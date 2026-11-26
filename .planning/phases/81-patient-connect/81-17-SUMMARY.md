---
phase: 81-patient-connect
plan: 17
subsystem: connect
tags: [convex, privacy, gap-closure, WR-04, WR-05]
requires: []
provides:
  - перепроверка врача в convertConnection перед requestObservation
  - очистка phoneConnections в deleteUser
affects: [convex/connect, convex/users]
key-files:
  modified:
    - convex/connect/utils/convertConnection.ts
    - convex/connect/claimByPhone.test.ts
    - convex/doctor/connect/matchExisting.test.ts
    - convex/users/deleteUser.ts
  created:
    - convex/users/deleteUser.test.ts
requirements-completed: [INVITE-02, INVITE-04, INVITE-05]
duration: 15 мин
completed: 2026-11-26
---

# Фаза 81 План 17: перепроверка врача и очистка номеров при удалении

convertConnection молча отбрасывает подключение отозванного врача (строка с номером удаляется), а deleteUser удаляет строки phoneConnections по трём индексам.

## Выполнено

1. **WR-04 (a7ca422).** convertConnection до requestObservation читает doctors по byUserId. Если строки нет, статус не verified либо нет clinicId или clinicRole, строка удаляется, возвращается "unavailable". Аудита, push и отличимого ответа нет. Тесты: rejected, pending, без clinicId, удалённая строка doctors (claimByPhone: claimed 0, нет связей, нет запланированных задач, строка удалена), прямой вызов в matchExisting.
2. **WR-05 (147b276).** deleteUser читает users до удаления; удаляет строки по byDoctorUserId, по byLinkId для связей наблюдателя и пациента, по byPhone только при заданном phoneVerificationTime. Дубли исключены через Set. Тесты в новом deleteUser.test.ts (4 сценария по behavior).

## Проверки

- npx vitest run: 26 файлов, 243 теста зелёные
- npx tsc --noEmit чистый, eslint по изменённым файлам чистый, observerGate.check OK

## Отклонения от плана

Мелкие: в тестах вместо `!` использован хелпер needDoctorId (правила eslint запрещают `!` и каст одновременно). Остальное по плану.

## Self-Check: PASSED
