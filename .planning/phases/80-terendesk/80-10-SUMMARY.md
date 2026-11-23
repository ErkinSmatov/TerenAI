---
phase: 80-terendesk
plan: 10
subsystem: auth
tags: [nextjs, convex-auth, forms, zod]
requires: [80-09, 80-05]
provides:
  - Страницы первого фактора TerenDesk (вход, регистрация, подтверждение email, сброс пароля)
  - lib/authErrors.ts (mapAuthError, classifyAuthError)
affects: [80-11, 80-14]
tech-stack:
  added: []
  patterns: [credentials только в памяти (PendingCredentials), серверная страница + клиентская форма, единый ответ для перечисления email]
key-files:
  created: [lib/authErrors.ts, lib/authErrors.test.ts, "app/(auth)/sign-in/*", "app/(auth)/sign-up/*", "app/(auth)/verify-email/*", "app/(auth)/reset-password/*", components/auth/SubmitButton.tsx, components/auth/FieldError.tsx]
key-decisions:
  - "classifyAuthError вынесен рядом с mapAuthError: формы регистрации и сброса различают слабый пароль, лимит и сеть (показываются) от остальных исходов (скрываются)"
requirements-completed: [DAUTH-01]
duration: ~20 мин
completed: 2026-11-23
---

# Phase 80 Plan 10: страницы первого фактора Summary

Вход, регистрация (шаг 1), подтверждение email 8-значным кодом (шаг 2), запрос и подтверждение сброса пароля и обработка истёкшей сессии; тексты дословно из Copywriting Contract.

## Коммиты (TerenDesk, remote нет)

- 4fc40ee feat(80-10): карта ошибок входа и страница /sign-in
- 54d26bd feat(80-10): регистрация и подтверждение email (шаги 1-2)
- 4845fa4 feat(80-10): сброс пароля по коду из письма

## Проверки

vitest 36 passed (authErrors 7), tsc, eslint, next build зелёные; все маршруты динамические (ƒ), nonce CSP сохраняется. grep localStorage/sessionStorage в app/(auth): пусто.

## Deviations from Plan

**1. [Rule 2] Дополнительные общие компоненты** `components/auth/SubmitButton.tsx` (лайм pill, Loader2, блокировка) и `FieldError.tsx` (сообщение под полем с id для aria-describedby) вынесены, чтобы не дублировать разметку в 5 формах.

**2. [Rule 1] Защита от цикла редиректов:** /sign-in не редиректит авторизованного, если routeForStage возвращает маршрут /sign-in?... (например `not_doctor_account`).

**3.** Таймер повторной отправки на /verify-email стартует сразу при открытии страницы (код только что отправлен), а не после первого клика.

**4.** Параметр `expired` передаётся в SignInForm пропом с серверной страницы (без useSearchParams, чтобы не требовался Suspense).

## Замечания

- Тексты ошибок сервера в проде Convex может скрывать как «Server Error» для обычных Error: тогда показывается общий текст. Различение по тексту/data (Invalid credentials, Invalid code, expired, WEAK_PASSWORD, RATE_LIMITED) проверено только юнит-тестами; e2e с реальным письмом (нет AUTH_RESEND_KEY на dev) остаётся на 80-14.
- Занятый email при регистрации ведёт на /verify-email, код при этом не приходит (по D-03).

## Known Stubs

Нет.

## Self-Check: PASSED

Файлы страниц и lib/authErrors.ts найдены, три коммита есть в TerenDesk.
