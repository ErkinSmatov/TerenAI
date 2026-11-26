---
phase: 81-patient-connect
plan: 13
status: complete
requirements: [INVITE-01, INVITE-02, INVITE-03, INVITE-04, INVITE-05]
completed: 2026-11-26
---

# План 81-13: финальная проверка фазы

## Автоматическая часть (задача 1)

- CalYo: vitest 234/234, `tsc --noEmit`, `eslint .`, `check:doctorGate`, `check:doctorApi` ("doctorApiContract: OK"), `observerGate.check`, `doctorData.check` — без ошибок.
- TerenDesk: vitest 57/57, `tsc --noEmit`, `npm run lint`, `npm run build` — без ошибок, маршрут `/patients` собран.
- `npx convex dev --once` на dev выполнен без ошибок. Заданы переменные `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SERVICE_SID` (значения не выводились).
- `81-VALIDATION.md` заполнен (коммит 020d168).

## Ручной UAT (задача 2)

Пользователь подтвердил `approved` по шагам 1–10 и решениям A1, A3, R-4. В ходе проверки пользователь явно подтвердил, что оба пациента разрешили наблюдение (шаги 6 и 7).

Подтверждённые пользователем решения:
- **A1** — код врачебного подключения проверяется локально по SHA-256 хешу; Twilio Verify только доставляет код (CustomCode).
- **A3** — полный номер удаляется из `phoneConnections` при конвертации, отмене и истечении; маска живёт до конца строки.
- **R-4** — публичные `observers/redeemCode` и `observers/cancelRequest` остаются доступны web-врачу вне шлюза без аудита `connect_*`; они создают только pending/revoked.

### Выгрузка dev после UAT

- `auditEvents` (22 строки): `connect_code_requested` ×2, `connect_phone_confirmed` ×1, `connect_link_created` ×2, `connect_matched` ×1. Номеров телефонов и кодов нет (44 длинных числа — 13-значные метки времени, 4 значения `meta.code` — id документов Convex).
- `phoneConnections`: 0 строк после подтверждения пациентами (соответствует A3).

### Открытые наблюдения

- **`connect_cancelled` в выгрузке отсутствует.** План ожидал это событие по шагу 7 («Отменить»). Пользователь подтвердил шаги словом `approved` и не уточнил, выполнялась ли отмена. Покрытие аудита отмены автоматическими тестами есть (81-06, 81-10), но на dev оно вручную не подтверждено.
- **Шаг 3 (Open Question 1 / A2):** совпадают ли коды двух сообщений при повторной отправке CustomCode — пользователь результат не сообщил; в пользу работоспособности говорит то, что `connect_phone_confirmed` записан.
- **Ключ лимитера в `redeemPatientCode`.** Путь Б использует общий с приложением лимитер `observerCodeGuess` с ключом `${doctorId}:${code}`; открытый 5-значный код попадает в ключ строки `rateLimits`. Это унаследованная схема приложения. Решение (хешировать код в ключе) требует отдельного плана.
- Запросы `getConnection` и `listPending` проходят верифицированного врача без клиники (чужая строка даёт `not_found`), мутации дают `no_clinic`.
- `listPending` при более чем 200 строках отдаёт самые старые, `truncated` будет `true`.
- Предупреждение гидратации в консоли TerenDesk (`cz-shortcut-listen`) вызвано расширением браузера ColorZilla, не кодом.

## Хозяйство

- Коммиты TerenDesk плана 81-11/81-12 (539a040, d8dd575, d8c5d06, 510a521) локальные, на `origin` не отправлены.
