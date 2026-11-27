---
phase: 82-terendesk
plan: 04
subsystem: terendesk-ui
tags: [shadcn, recharts, polling, tdd]
requires: []
provides:
  - "components/ui: chart, textarea, progress, toggle, toggle-group"
  - "lib/pollingSchedule: nextDelay, POLL_INTERVAL_MS, POLL_BACKOFF_MS, POLL_BACKOFF_AFTER_ERRORS"
  - "lib/usePolling: usePolling hook"
affects: [terendesk-patient-list, terendesk-patient-card]
tech-stack:
  added: ["recharts 3.11.1 (exact)"]
  patterns: ["setTimeout-цепочка после ответа", "пауза в скрытой вкладке"]
key-files:
  created:
    - /Users/smatov/GitLab/TerenDesk/components/ui/chart.tsx
    - /Users/smatov/GitLab/TerenDesk/components/ui/textarea.tsx
    - /Users/smatov/GitLab/TerenDesk/components/ui/progress.tsx
    - /Users/smatov/GitLab/TerenDesk/components/ui/toggle.tsx
    - /Users/smatov/GitLab/TerenDesk/components/ui/toggle-group.tsx
    - /Users/smatov/GitLab/TerenDesk/lib/pollingSchedule.ts
    - /Users/smatov/GitLab/TerenDesk/lib/pollingSchedule.test.ts
    - /Users/smatov/GitLab/TerenDesk/lib/usePolling.ts
  modified:
    - /Users/smatov/GitLab/TerenDesk/package.json
    - /Users/smatov/GitLab/TerenDesk/package-lock.json
key-decisions:
  - "Пакет cn (npm) не одобрен и удалён; импорт cn в сгенерированных файлах заменён на @/lib/utils"
  - "recharts закреплён точно на 3.11.1 (без ^)"
requirements-completed: []
duration: n/a
completed: 2026-11-27
---

# Phase 82 Plan 04: shadcn-блоки, recharts и хук опроса Summary

Блоки shadcn chart/textarea/progress/toggle/toggle-group с recharts 3.11.1 и хук usePolling (цепочка setTimeout 45 с, пауза в скрытой вкладке, backoff 120 с после 3 ошибок) с чистым модулем расписания.

## Коммиты (TerenDesk)

- e793192 feat(82-04): блоки shadcn chart, textarea, progress, toggle-group и recharts 3.11.1
- 07b90cb test(82-04): падающий тест расписания опроса (RED)
- 47d8ed1 feat(82-04): расписание опроса и хук usePolling (GREEN)

## Проверка пакета recharts (npm view)

- version: 3.11.1
- repository.url: git+https://github.com/recharts/recharts.git (совпадает с github.com/recharts/recharts)
- scripts: preinstall, install, postinstall отсутствуют (есть только prepare: `husky || true`, который не выполняется у зависимости при установке из реестра)
- peerDependencies: react ^16.8 || ^17 || ^18 || ^19 (React 19 поддерживается), react-dom, react-is, @types/react

## Инцидент с пакетом `cn`

shadcn CLI сгенерировал во всех 5 файлах `import { cn } from "cn"` и добавил в package.json стороннюю зависимость `cn ^0.5.2` (не одобрена пользователем), а recharts как `^3.8.0`. Решение пользователя: удалить `cn` и закрепить recharts на 3.11.1. Выполнено: импорты заменены на `@/lib/utils`, `npm uninstall cn`, `npm install recharts@3.11.1 --save-exact`. `git diff package.json` показывает единственное изменение зависимостей: `"recharts": "3.11.1"`. В package-lock.json остались только вложенные `node_modules/shadcn/node_modules/cn` и `node_modules/@shadcn/registry/node_modules/cn` (транзитивные зависимости самого CLI shadcn); вложенная запись у shadcn существовала в HEAD, то есть не новая.

## Примечания по выполнению

- `npx shadcn` завершился по таймауту сети, поэтому использован локальный `./node_modules/.bin/shadcn`; повторно не запускался.
- Radix-пакеты для toggle/progress в package.json не добавились (единая зависимость radix-ui уже есть или не потребовалась); других новых пакетов нет.
- Server Actions на клиенте выполняются по очереди (node_modules/next/dist/docs/01-app/02-guides/server-actions.md, Sequential dispatch), поэтому следующий таймер ставится только после ответа.
- Первый запуск опроса ждёт интервал (первые данные приходят с сервера); немедленный запрос только при смене key и возврате на вкладку.
- Проверки: `npx tsc --noEmit`, `npm run lint` чистые; vitest lib/pollingSchedule.test.ts: 4 теста проходят.

## Deviations from Plan

**1. [Rule 3 - Blocking] Импорт `cn` из npm-пакета**
- Issue: CLI shadcn подставил `from "cn"` и добавил неодобренную зависимость.
- Fix: по решению пользователя заменено на `@/lib/utils`, пакет удалён, recharts закреплён.
- Commit: e793192

Задача 1 (checkpoint) была пройдена оркестратором до моего запуска; подтверждение пользователя получено, npm view зафиксирован выше.

## Known Stubs

Нет.

## Requirements

DPAT-01 и DPAT-02 НЕ отмечены выполненными: этот план даёт только инфраструктуру (графики и опрос ещё не подключены к экранам).

## Self-Check: PASSED

Файлы созданы, коммиты e793192, 07b90cb, 47d8ed1 существуют в TerenDesk.
