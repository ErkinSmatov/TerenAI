---
phase: 79-doctor-data
reviewed: 2026-11-22
depth: standard
files_reviewed: 68
findings:
  critical: 0
  warning: 8
  info: 4
  total: 12
status: issues_found
---

# Фаза 79 (doctor-data): отчёт code review

Глубина: standard. Файлов: 68. Критических: 0, предупреждений: 8, информационных: 4.

Подтверждено без замечаний: `assertObserverAccess` — первый вызов в `getPatientToday`, `getPatientHistory`, `logAccess`; `observerId` берётся только из сессии; `recalcDay` — `internalMutation`; все писатели meals, glucose, BP, steps, weight ставят пересчёт (`mealItems/updateMealItem.ts` покрыт через `updateMealTotals`). Без проблем: `computeDayAggregate.ts`, `dayKey.ts`, `scheduleDayRecalc.ts`, `logAccess.ts`, `purgeUserRows.ts`, `resolveRecordedAt.ts`, `TimezoneSync.tsx`, графики и экраны наблюдателя.

## Предупреждения

### WR-01. Смена пояса не пересчитывает агрегаты
Файлы: `convex/profiles/syncTimezone.ts:29-31`, `convex/profiles/updateProfile.ts` (патч `timezoneOffsetMinutes`).
Строки `dailyAggregates` остаются под ключами дней старого пояса, новые пересчёты идут по новому. Границы дней разъезжаются, `getPatientHistory` на стыке может показать дубли или дыры до 30 дней.
Исправление: при смене offset ставить `scheduleDayRecalc` на последние ~30 дней (старые и новые ключи) или отдельная internal-мутация. Для `updateProfile` сравнивать старый и новый offset.
Примечание: поведение соответствует решению A1 («историю при смене пояса не пересчитываем»), подтверждённому пользователем; пункт фиксирует его последствие для истории наблюдателя.

### WR-02. Фиксированное смещение для исторических дней (DST)
Файлы: `convex/aggregates/recalcDay.ts:38-39`, `convex/aggregates/resolveUserTimezone.ts`.
Сутки считаются как `startUtc + 24h` с текущим offset профиля, на переходах на летнее время границы сдвигаются на час.
Исправление: хранить IANA-зону либо зафиксировать как известное ограничение и не пересчитывать старые дни с новым offset.

### WR-03. `recalcDay` глотает ошибку после частичной записи
Файл: `convex/aggregates/recalcDay.ts:21-23, 118-121`.
Строки очереди удаляются в начале, затем всё обёрнуто в `try/catch`. В Convex записи до перехвата коммитятся: при падении чтения или `replace` очередь пуста, агрегат устарел, повтора нет.
Исправление: удалять строки очереди в конце после успешного расчёта, либо пробрасывать ошибку (откат транзакции), либо возвращать строку очереди.

### WR-04. `getPatientToday` и `getPatientHistory` используют разные пояса
Файлы: `convex/observers/getPatientToday.ts:24-28`, `convex/observers/getPatientHistory.ts:25-32`.
«Сегодня» считается по `timezoneOffsetMinutes` из аргументов (пояс врача), история — по поясу пациента. Аргумент не валидируется (`NaN`, огромные значения дают неверный диапазон).
Исправление: `resolveUserTimezone(ctx, patientId)` в обоих запросах, аргумент оставить для совместимости; минимум — `isValidTimezoneOffset`.

### WR-05. `deleteUser` не удаляет `badges`
Файл: `convex/users/deleteUser.ts`.
У `badges` есть `userId` и индекс `byUserId`, при удалении аккаунта остаются осиротевшие строки. Проверка `doctorData.check.mjs` ищет подстроки и пропуск не обнаружит. Стоит проверить также `doctors`, `favoriteMeals`, `pushTokens`.
Замечание: `deleteUser` создан не в этой фазе, но полнота purge входила в фокус ревью.

### WR-06. `deleteUser`: одна транзакция с неограниченными `collect()` + до 2500 удалений
Файл: `convex/users/deleteUser.ts:15-140`.
У пользователя с большой историей мутация упадёт на лимите транзакции (аккаунт просто не удалится).
Исправление: вынести удаление meals, mealItems, glucose, BP, movement в постраничный `purgeUserRows`, а `ctx.db.delete(userId)` делать последним шагом.

### WR-07. `syncDays` без ограничения размера `days`
Файл: `convex/movement/syncDays.ts:19-46`.
Комментарий «держать меньше 900», проверки нет; `date` не валидируется.
Исправление: `if (days.length > 400) throw ...` и `isValidDateKey(day.date)` до записи.

### WR-08. Добавление давления: fire-and-forget без обработки ошибок
Файл: `app/app/(add)/bloodPressure.tsx:55-63`.
`void createReading(...)` + `router.back()`: при серверном `Invalid recordedAt` экран закрывается, запись теряется, возникает необработанный rejection.
Исправление: `await tryCatch(createReading(...))`, при ошибке Toast и не закрывать экран.

## Информационные замечания

- **IN-01.** Журнал доступа обходится прямыми вызовами query (`getPatientToday`, `getPatientHistory`): `logAccess` вызывает клиентский хук. Зафиксировать в документации, что журнал неполный, либо перенести чтение в mutation.
- **IN-02.** Неполный бэкфилл BP на prod: чтения идут по `byUserIdAndRecordedAt`, строки без `recordedAt` выпадут из диапазонов. Порядок «бэкфилл → деплой схемы» описан, но проверка `countWithoutRecordedAt` ручная; нужен блокирующий шаг в релизном чек-листе (prod отложен решением пользователя).
- **IN-03.** `backfillWeightEntries` (`convex/migrations.ts:55-71`) пропускает профиль, у которого уже есть `weightEntries` (теряется стартовая запись), и пишет вес без `isWeightValid`.
- **IN-04.** Мелочи: `recalcDay.ts:43-47` индекс `byUserIdAndEatenAt` исключает блюда без `eatenAt` (допустимо после `backfillMealEatenAt`); `completeOnboarding.ts:31-34` повторный вызов добавит дубль записи веса; `doctorData.check.mjs` проверяет писателей по подстроке `scheduleRecalcForTimes(`, вызов может оказаться мёртвым кодом.
