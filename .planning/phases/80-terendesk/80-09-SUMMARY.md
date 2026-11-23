---
phase: 80-terendesk
plan: 09
subsystem: auth
tags: [nextjs, convex, zod, csp, proxy]
requires: [80-03]
provides:
  - Типизированные ссылки на 17 функций Convex (lib/convexApi.ts) и манифест
  - Серверные вызовы с токеном, routeForStage/getStage, Server Actions входа/выхода
  - proxy.ts с защитой маршрутов и CSP с nonce
  - Общие компоненты форм components/auth/*
affects: [80-10, 80-11, 80-12, 80-13, 80-14]
tech-stack:
  added: []
  patterns: [makeFunctionReference вручную, динамический import convexServer в getStage, server-only алиас для vitest]
key-files:
  created: [lib/convexApi.ts, lib/convexApi.manifest.json, lib/convexApi.test.ts, lib/validation.ts, lib/validation.test.ts, lib/convexServer.ts, lib/stage.ts, lib/stage.test.ts, app/actions/auth.ts, "app/(auth)/layout.tsx", components/auth/*, test/server-only-stub.ts]
  modified: [proxy.ts, vitest.config.ts]
key-decisions:
  - "CSP-nonce формируется в handler convexAuthNextjsMiddleware, заголовок CSP ставится и в запрос (для Next), и в ответ"
  - "routeForStage дополнительно маппит коды 2fa_required -> /totp и no_doctor_profile -> /register/profile"
requirements-completed: [DAUTH-01]
duration: ~25 мин
completed: 2026-11-23
---

# Phase 80 Plan 09: инфраструктура входа TerenDesk Summary

Типизированные ссылки на 17 функций Convex с манифестом, серверные вызовы с токеном из cookies, маршрутизация по стадиям, zod-схемы, proxy с редиректом на /sign-in и CSP с nonce, общие компоненты форм.

Все изменения кода в репозитории TerenDesk (remote нет, push не выполнялся).

## Коммиты (TerenDesk)

- 44363ea feat(80-09): ссылки на функции Convex и zod-схемы
- 1a98c5e feat(80-09): серверные вызовы Convex, стадии и Server Actions входа
- (задача 3) feat(80-09): proxy с защитой маршрутов и CSP, общие компоненты форм входа (хеш: `git log` TerenDesk, верхний коммит)

## Проверки

- vitest: 29 passed (convexApi 3, validation 12, stage 11, env 3)
- tsc --noEmit, npm run lint, npm run build: чистые
- Рантайм (next start): GET / без cookies -> 307 на /sign-in с CSP (nonce, strict-dynamic, frame-ancestors 'none'); POST /api/auth по-прежнему проксируется и выставляет cookies библиотеки
- grep localStorage/sessionStorage в components/auth: пусто; console.log в lib/ и app/actions: 0

## Deviations from Plan

**1. [Rule 3 - Blocking] server-only в vitest.** Импорт "server-only" в lib/stage.ts падает в тестах. Добавлены алиас в vitest.config.ts и test/server-only-stub.ts; getStage подгружает convexServer динамически, чтобы тест чистой routeForStage не тянул Next-модули.

**2. [Rule 1 - типы] callQuery/callMutation** сделаны обобщёнными по FunctionReference (FunctionArgs/FunctionReturnType): вариант с Args/Ret не проходил tsc с fetchQuery.

**3. Расширение routeForStage** кодами 2fa_required -> /totp и no_doctor_profile -> /register/profile (сверх behavior плана; остальные отказы -> /sign-in).

**4. Тексты без UI-SPEC:** «Введите корректный email.», «Введите 8-значный код из письма.», «Введите 6-значный код из приложения.», «Не более 200 символов.» добавлены самостоятельно (в Copywriting Contract отсутствуют).

Без новых пакетов; cn через clsx + tailwind-merge (63dbf82) использован как есть.

## Замечания для следующих планов

- Страниц /sign-in и др. ещё нет (404), создаются в 80-10/80-11.
- Ссылки CalYo convex/doctor/** и convex/admin/** на момент выполнения в CalYo отсутствовали; контракты взяты из interfaces планов 80-06/07/08, сверка в 80-14.
- Страницы должны оставаться динамическими, иначе nonce не применится к скриптам (корневой layout читает cookies, сейчас все маршруты динамические).

## Known Stubs

Нет (app/page.tsx из 80-03 остаётся заглушкой до 80-11).

## Self-Check: PASSED

Файлы lib/*, app/actions/auth.ts, proxy.ts, components/auth/* найдены; коммиты в TerenDesk есть.
