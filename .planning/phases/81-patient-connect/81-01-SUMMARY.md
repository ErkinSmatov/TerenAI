---
phase: 81-patient-connect
plan: 01
subsystem: connect
tags: [tests, fixtures, phone, e164]
requires: []
provides:
  - характеризационные тесты redeemCode
  - фикстуры seedAppUser, seedPhonePatient
  - normalizePhone, findCountryByE164
  - maskPhoneForDoctor
affects: [81-03, 81-04, 81-05]
tech-stack:
  added: []
  patterns: [чистые модули lib/auth без импортов Convex]
key-files:
  created:
    - convex/observers/redeemCode.test.ts
    - lib/auth/normalizePhone.ts
    - lib/auth/phoneMask.ts
    - convex/connect/phone.test.ts
  modified:
    - convex/test.fixtures.ts
key-decisions:
  - "Страна по умолчанию для номера без + задаётся вызывающим (KZ); номер с + определяет страну сам, для кода 7 это KZ"
  - "В тестах redeemCode полная подмена таймеров vitest, чтобы запланированный push не исполнялся после теста"
requirements-completed: [INVITE-01, INVITE-03, INVITE-05]
duration: 15 мин
completed: 2026-11-26
---

# Фаза 81, План 01: Wave 0, тесты redeemCode, нормализация и маска номера

Поведение redeemCode Фазы 78 зафиксировано 13 тестами до рефакторинга, добавлены фикстуры пациента с телефоном и чистые модули нормализации E.164 и маски номера для врача.

## Выполнено

- Задача 1 (ea18b04): `seedAppUser`, `seedPhonePatient` в `convex/test.fixtures.ts`; `convex/observers/redeemCode.test.ts` на 13 кейсов (нейтральные ошибки, legacy-контракт, лимит guess, cooldown, revoked, expired pending, потолок 20, дедуп push). `redeemCode.ts` не менялся.
- Задача 2: `lib/auth/normalizePhone.ts`, `lib/auth/phoneMask.ts`, `convex/connect/phone.test.ts` (8 кейсов, включая эквивалентность `toE164` для всех 11 стран). Хэш коммита: см. `git log` (feat(81-01)).

## Отклонения от плана

- Тесты задачи 2 и реализация закоммичены одним коммитом `feat`, без отдельного RED-коммита (RED проверен запуском: модули отсутствовали). Предупреждение для TDD-гейта.
- Первая версия маски для неизвестной страны давала лишнюю группу звёздочек; исправлено до коммита.

## Проверка

- `vitest run convex/observers/redeemCode.test.ts convex/connect/phone.test.ts`: 21 тест зелёный.
- eslint по всем файлам плана, `check:doctorGate`, `observerGate.check.mjs`: OK.
- Глобальные `tsc`, `vitest run`, `convex dev --once` отложены на границу волны 1 по плану.

## Known Stubs

Нет.

## Self-Check: PASSED
