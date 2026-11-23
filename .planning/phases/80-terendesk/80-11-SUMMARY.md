---
phase: 80-terendesk
plan: 11
subsystem: auth
tags: [nextjs, totp, qrcode, server-actions]
requires: [80-09, 80-06, 80-07]
provides:
  - Страницы /register/profile (шаг 3), /totp-setup (шаг 4), /totp (второй фактор при входе)
  - Server Actions submitProfile, startTotpEnrollment, confirmTotpAction, verifyTotpAction
  - lib/totpErrors.ts (mapTotpResult, formatCountdown, lockedMessage)
affects: [80-12, 80-14]
key-files:
  created:
    - lib/totpErrors.ts
    - lib/totpErrors.test.ts
    - app/actions/registration.ts
    - app/actions/totp.ts
    - "app/(auth)/register/profile/{page,ProfileForm}.tsx"
    - "app/(auth)/totp-setup/{page,TotpSetup}.tsx"
    - "app/(auth)/totp/{page,TotpForm}.tsx"
requirements-completed: [DAUTH-01]
duration: ~15 мин
completed: 2026-11-23
---

# Phase 80 Plan 11: шаги 3-4 регистрации и TOTP при входе Summary

Форма данных врача, настройка TOTP с QR (QRCodeSVG 192px, уровень M), ручной ключ, предупреждение об отсутствии кодов восстановления и ввод кода при каждом входе с блокировкой и обратным отсчётом MM:SS. Каждая страница на сервере проверяет стадию и редиректит на нужный шаг.

## Коммиты (TerenDesk)

- 849906e feat(80-11): карта результатов TOTP и Server Actions шагов 3-4
- f7398c6 feat(80-11): страница данных врача (шаг 3)
- 515c8a7 feat(80-11): настройка TOTP с QR и ввод кода при входе

## Проверки

- vitest: 42 passed (totpErrors 4), eslint, next build зелёные; все маршруты динамические (ƒ).
- grep localStorage/sessionStorage/console в totp-setup и totp: пусто; console в actions: 0; Select/listClinics в ProfileForm: 0.
- tsc --noEmit отдельно показал ошибки только в .next/types/validator.ts (ссылка на app/page.js) во время параллельной правки 80-12; после npm run build исходный tsc в рамках сборки прошёл.

## Deviations from Plan

**1. [Rule 2] Расширение mapTotpResult:** кроме требуемых, маппит profile_required, no_doctor_profile -> /register/profile, not_enrolled -> /totp-setup, not_doctor_account -> /sign-in; добавлен lockedMessage.
**2.** Действие submitProfile возвращает fieldErrors/error/redirectTo (вместо исключений); при invalid_input от сервера поле подсвечивается общим текстом.
**3.** Блокировка в TotpForm включается только при retryAfterMs > 0, иначе показывается обычное сообщение.
**4.** Заголовок h1 «Защитите вход вторым фактором» оформлен как h2 внутри карточки с title «Защита входа» (AuthCard уже выводит h1), чтобы не дублировать h1.

## Заметки

- Реальная работа begin/confirm/verify проверяется e2e в 80-14 (нужны деплой 80-08 и TOTP_ENC_KEY).
- Страница /totp-setup показывает StepIndicator только не админу платформы.

## Known Stubs

Нет.

## Self-Check: PASSED

Файлы созданы, три коммита есть в TerenDesk.
