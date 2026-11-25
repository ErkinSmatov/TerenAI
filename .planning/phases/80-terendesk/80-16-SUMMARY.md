---
phase: 80-terendesk
plan: 16
status: complete
gap_closure: true
---

# 80-16 SUMMARY: меню аккаунта (gap по результатам e2e 80-14)

## Проблема
При открытии меню аккаунта в шапке кабинета и в /admin: «Event handlers cannot be passed to Client Component props».
Серверные компоненты (`CabinetHeader`, `app/admin/layout.tsx`) передавали `onSelect` в клиентский `DropdownMenuItem`.
tsc, eslint и тесты не ловят ошибку: она проявляется только при рендере в Next.js.

## Решение
Новый клиентский `components/auth/AccountMenu.tsx`, обработчик внутри клиентской границы; обе шапки используют `<AccountMenu />`.
Коммит в TerenDesk: «fix(80-16): меню аккаунта вынесено в клиентский AccountMenu».

## Проверки
tsc, eslint, vitest (42 теста) зелёные. Других серверных компонентов с обработчиками событий в components/ и app/ нет.

## Заметки
- Предупреждение гидратации с `cz-shortcut-listen="true"` вызвано расширением браузера (ColorZilla), к коду не относится.
- Автотест на «серверный компонент не передаёт функции» не добавлен: нужен рендер Next.js; ловится только ручной проверкой.
