---
phase: 81-patient-connect
plan: 22
status: complete
gap_closure: true
requirements: [INVITE-01, INVITE-02, INVITE-03, INVITE-04, INVITE-05]
completed: 2026-11-26
---

# План 81-22: финальная проверка гэп-закрытия

## Задача 1: полный прогон и перепроверка угроз

- CalYo: vitest 272/272, `tsc --noEmit`, `eslint .`, `check:doctorGate`, `check:doctorApi` ("doctorApiContract: OK"), `observerGate.check`, `doctorData.check` — без ошибок.
- TerenDesk: vitest 58/58, `tsc --noEmit`, `npm run lint`, `npm run build` — без ошибок, маршрут `/patients` собран.
- Доказательства по угрозам (по коду):
  - T-81-02-07, T-81-05-08: `phoneLimiterKey` → `connectHmacHex("phone", e164)` (`convex/connect/utils/codeHash.ts:30`); `crypto.subtle.digest` в `codeHash.ts` отсутствует (0 вхождений); `startPhone` проверяет `phoneKey === null` (`startPhone.ts:42`) до `rateLimiter.check` (`startPhone.ts:51`).
  - T-81-10-04: `convex/connect/pii.test.ts` проверяет формат 64 hex, неравенство SHA-256 от `connect:E164`, зависимость ключа от секрета; по отчёту 81-20 проверено мутацией (откат на SHA-256 роняет тест).
- `81-VALIDATION.md`: добавлен раздел «Гэп-закрытие 81-14…81-21 (81-22)» (коммит 55f92b4). `81-SECURITY.md` не редактировался.

## Задача 2: выкладка на dev и очистка

- Секрет `CONNECT_HASH_SECRET` на месте (81-14), `npx convex dev --once` выполнен без ошибок.
- BEFORE (момент перед выкладкой HMAC-кода) = `1795695355776`.
- `npx convex run --component rateLimiter lib:clearAll '{"before": 1795695355776}'` на dev выполнен (код возврата 0).
- Оговорка: после очистки чтение `rateLimits` вернуло «There are no documents in this table». Это согласуется с очисткой, но не отличимо от чтения не той таблицы компонента, поэтому для prod результат очистки нужно проверять отдельно.
- Номеров и значений env в этом файле нет.

### Для prod (не выполнялось)
1. Задать `CONNECT_HASH_SECRET` с `--prod` и ОТДЕЛЬНЫМ значением (до выкладки).
2. Выложить код.
3. Выполнить ту же очистку с `--prod`. Она удалит и строки `observerCodeGuess` с открытыми кодами, копившиеся с Фазы 78. Решение о сбросе окон лимитов в prod принимает пользователь.

## Задача 3: ручная проверка на dev

Пользователь подтвердил ответом «approved» (набран в русской раскладке как «фззкщмув»; оркестратор прочитал его как «approved»). Подтверждены шаги 1–4 и 6 (отправка кода, блокировка ввода во время отправки, ввод кода, список с маской и отмена). Шаг 5 (повторная отправка) по желанию, отдельно не уточнялся.

Оговорка: «approved» не содержит перечня шагов, подтверждение принято целиком по смыслу сообщения. Событие `connect_cancelled` в аудите отдельно не выгружалось.

## Результат по пунктам ревью и безопасности

Закрыты: WR-01, WR-02, WR-03, WR-04, WR-05, WR-07, WR-08, ключ `observerCodeGuess` с открытым кодом; закрывают T-81-02-07, T-81-05-08, T-81-10-04 (формально статус обновит повторный `/gsd-secure-phase 81`).

Ограничение: ветка `catch` в `sendCode` с повтором `applySendResult("sent")` покрыта только чтением кода (в convex-test нечем уронить мутацию).

Вне объёма (см. 81-14-SUMMARY): WR-06, IN-01…IN-05.

## Threat Flags

Новых поверхностей нет.
