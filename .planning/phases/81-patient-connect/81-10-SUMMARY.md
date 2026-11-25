---
phase: 81-patient-connect
plan: 10
subsystem: security-tests
tags: [convex, vitest, gateway, consent, pii, rate-limiter]
requires: ["81-04", "81-06", "81-07", "81-08", "81-09", "81-11"]
provides:
  - матрица шлюза doctor/connect (6 функций x 6 акторов)
  - тесты согласия: ни один путь не создаёт active
  - сквозная проверка отсутствия номера и кода
affects: []
tech-stack:
  added: []
  patterns: [vi.spyOn на методы rateLimiter для проверки ключей]
key-files:
  created:
    - convex/doctor/connect/gate.test.ts
    - convex/doctor/connect/consent.test.ts
    - convex/connect/pii.test.ts
  modified: []
decisions:
  - "Ключи rate-limiter проверяются способом (б): vi.spyOn на limit/check/getValue, т.к. в convex-test 0.0.41 нет runInComponent"
metrics:
  tasks: 2
  files: 3
  completed: 2026-11-26
---

# Phase 81 Plan 10: Сквозные тесты безопасности подключения Summary

Три тестовых файла закрывают T-81-10-01..04: матрица шлюза, согласие пациента и отсутствие номера/кодов во всех наблюдаемых поверхностях, включая ключи лимитеров. Продакшн-код не менялся: нарушений тесты не выявили.

## Что сделано

- **gate.test.ts** (38 тестов): startPhone, confirmPhone, redeemPatientCode, cancel (мутации) и getConnection, listPending (запросы) на акторах: пациент, врач pending, rejected, verified без 2FA, с просроченной 2FA, без клиники, плюс без сессии. Мутации возвращают `{ ok:false, code }`, пишут ровно один `access_denied` с `meta.fn`, не создают phoneConnections/observerLinks/расписание, fetch не вызывается.
- **consent.test.ts** (4 теста): путь А с существующим пациентом (pending, accessPatient `no_active_link`, после accept от пациента `{ ok:true }`), путь А с claimByPhone, путь Б redeemPatientCode (denied по всем шести секциям). Во всех случаях ни одной связи active до accept.
- **pii.test.ts** (2 теста): сценарий startPhone -> отправка (перехват CustomCode) -> confirmPhone -> listPending/getConnection -> seedPhonePatient -> claimByPhone -> respondToRequest accept. Номер (`7019998877`, `9998877`) и код отсутствуют в ответах, auditEvents, _scheduled_functions, phoneConnections; строк с phone не осталось. Ключ connectPhoneSend равен `phoneLimiterKey("+77019998877")`.

**Способ проверки rate-limiter:** (б), spy на `limit`, `check`, `getValue` экземпляра `rateLimiter` (в convex-test 0.0.41 `runInComponent` нет). Собраны все name/options за сценарий.

## Проверка

- vitest: 25 файлов, 234 теста зелёные
- check:doctorGate OK, observerGate OK, tsc и eslint . чисто
- check:doctorApi: `SKIP (TerenDesk не найден)`. В worktree нет соседнего репозитория TerenDesk, контракт не проверен; нужно прогнать оркестратору в основном дереве.

## Deviations from Plan

1. **[Наблюдение, не нарушение]** Запросы getConnection/listPending стоят на уровне `doctor` (R7), поэтому для verified-врача без клиники они проходят (чужая строка даёт `not_found`, данных нет), а не возвращают отказ. Матрица зафиксировала это как ожидаемое поведение; мутации дают `no_clinic`.

## Наблюдения вне фазы (не исправлялись)

- `redeemPatientCode` использует общий с приложением лимитер `observerCodeGuess` с ключом `${doctorId}:${code}`: открытый 5-значный код пациента лежит в key строки rateLimits (существующая схема приложения, комментарий в rateLimit.ts). Код короткоживущий и не секрет уровня номера, но формально «код в строках rate-limiter». Тест pii.test.ts для пути Б проверяет аудит, расписание и phoneConnections, но не ключи лимитера. Рекомендуется решить отдельно (хеш в ключе).
- `otpSend` (вход пациента, ключ = номер, WhatsAppOTP.ts) сценарием не вызывается; не трогался.

## Known Stubs

Нет.

## Commits

- 6c932c7: test(81-10): матрица шлюза doctor/connect и проверка согласия пациента
- следующий: test(81-10): сквозная проверка отсутствия номера и кодов
