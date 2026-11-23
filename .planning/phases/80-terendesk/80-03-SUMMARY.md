---
phase: 80-terendesk
plan: 03
subsystem: infra
tags: [nextjs, convex-auth, shadcn, tailwind, vitest]
requires: []
provides:
  - Каркас TerenDesk (Next 16.4.6, proxy.ts с convexAuthNextjsMiddleware)
  - Токены UI-SPEC, заголовки безопасности, vitest
affects: [80-09, 80-11, 80-15]
tech-stack:
  added: [next 16.4.6, react 19.3.0, tailwindcss 4.3.3, shadcn 4.23.0 (radix-vega), convex 1.27.x, "@convex-dev/auth 0.0.90", "@auth/core 0.37.x", zod, qrcode.react, react-hook-form, vitest 5.1.1]
  patterns: [proxy.ts вместо middleware.ts, cn без внешней зависимости]
key-files:
  created: [proxy.ts, next.config.ts, lib/env.ts, lib/env.test.ts, vitest.config.ts, components/providers/ConvexClientProvider.tsx, app/layout.tsx, app/globals.css, components/ui/*]
key-decisions:
  - "Spike A1: Next 16.4.6 + @convex-dev/auth 0.0.90 работает через proxy.ts, откат на 15.5 не нужен"
  - "cn реализован локально в lib/utils.ts (без пакета cn/clsx/tailwind-merge)"
requirements-completed: [DAUTH-01]
duration: ~35 мин
completed: 2026-11-23
---

# Phase 80 Plan 03: каркас TerenDesk Summary

Каркас TerenDesk на Next 16.4.6 с Convex Auth 0.0.90 через `proxy.ts`, токенами UI-SPEC и vitest; репозиторий локальный, без remote.

## Итог spike (A1, Pitfall 12)

- Версия Next: **16.4.6**, откат на 15.5.x не потребовался.
- Файл: **proxy.ts** (`export default convexAuthNextjsMiddleware(undefined, { cookieConfig: { maxAge: 60 * 60 * 12 } })`), `middleware.ts` не нужен. Next 16 при сборке показывает "Proxy (Middleware)".
- `npm run build` проходит. На `next start` POST `/api/auth` проксируется на Convex-деплоймент (ответ 400 с ошибкой signInImpl от Convex: "Missing provider..." при пустых аргументах), то есть проксирование работает.
- Заголовки HSTS, X-Frame-Options DENY, Referrer-Policy, X-Content-Type-Options отдаются на `/`.

## Коммиты (репозиторий TerenDesk, remote не настроен, push не выполнялся)

- f94078b chore: каркас TerenDesk (Next.js, Tailwind, shadcn, Convex Auth)
- 0059eda test: vitest и тесты convexUrl

Два коммита вместо одного (по указанию оркестратора: коммит на каждую задачу). Критерий плана "ровно один коммит" не соблюдён намеренно.

## Задачи

1. Проверка пакетов: выполнена пользователем ранее (npm view аудит). Версии перед установкой сверены: совпали со списком.
2. Каркас, shadcn, токены, spike: f94078b.
3. vitest, env.ts, тесты (3 passed): 0059eda.

## Deviations from Plan

**1. [Rule 3 - Blocking] create-next-app в "."** не принимает имя "TerenDesk" (заглавные буквы). Проект сгенерирован в scratchpad под именем terendesk и скопирован; name в package.json = terendesk.

**2. [Rule 3] shadcn init** в 4.23.0 требует флаги `-b radix -p vega` (стиль radix-vega, base color neutral); токены затем переопределены в globals.css.

**3. [Rule 2 - supply chain] Пакет `cn`.** shadcn добавил в зависимости и импорты неаудированный пакет `cn` (0.5.2, репозиторий shadcn-ui/cn). Установка его заблокирована, пакет удалён, `lib/utils.ts` содержит собственную реализацию `cn` без tailwind-merge (конфликтующие tailwind-классы не сливаются). Нужно решение: одобрить clsx + tailwind-merge (или `cn`), чтобы переопределения классов в shadcn-компонентах работали корректно. Повторный `shadcn add` снова добавит `cn` в package.json: его нужно удалять.

**4. [Rule 3] Компонент `form`** в registry radix-vega отсутствует (команда add завершилась без создания файла; `field` не добавлен, команда зависала). Установлены react-hook-form 7.92.0 и @hookform/resolvers 7.0.8; формы далее строятся на react-hook-form + Label/Input.

**5. [Rule 3] @types/node** поднят с ^20 до ^22 (peer-конфликт ERESOLVE с vitest 5.1.1).

**6. cacheComponents/partialPrefetching** из дефолтной конфигурации create-next-app 16.4.6 убраны из next.config.ts (динамическая работа с cookies Convex Auth; для плана не нужны).

**7. .gitignore:** добавлено исключение `!.env.example` (иначе `.env*` его скрывал).

Версии: convex ~1.27.3, @convex-dev/auth 0.0.90 (точный пин), @auth/core ^0.37.4 (peer ^0.37.0), typescript ^5 (7.x не использовался, соответствует плану). tailwindcss/@tailwindcss/turbopack 4.3.3 поставлены create-next-app (в аудите 4.3.5, оба 4.3.x).

## Known Stubs

app/page.tsx: временная страница-заглушка "TerenDesk", заменяется в плане 80-11. handler в proxy.ts пока пропускает всё, маршрутизация по стадиям и CSP с nonce в плане 80-09.

## Self-Check: PASSED

- proxy.ts, app/globals.css, lib/env.ts, components.json, components/ui/{button,input-otp,alert-dialog,table}.tsx: найдены
- Коммиты f94078b и 0059eda есть в TerenDesk; `git remote` пуст; `.env.local` не отслеживается
- npm run build, npm run lint, tsc --noEmit, vitest run: зелёные
