# Phase 79: Данные для врача: вес, давление, аудит - Research

**Researched:** 2026-11-22
**Domain:** Convex (схема, миграции `@convex-dev/migrations`, scheduler), Expo/React Native клиент
**Confidence:** HIGH (код проекта прочитан напрямую), MEDIUM по пунктам с тегом [ASSUMED]

## Summary

Фаза целиком строится на уже установленном стеке: Convex 1.27.3, `@convex-dev/migrations` 0.3.0, `convex-helpers` 0.1.104, date-fns 4, Skia/SVG для графиков. Новых пакетов не требуется. Все четыре требования решаются схемой и мутациями, повторяющими паттерны фаз 71 (`eatenAt`: деплой A, бэкфилл, деплой B) и 78 (`status`: optional, миграция, required).

Главные находки, которых нет в CONTEXT.md. (1) Для агрегатов нужен часовой пояс пациента, а сервер его знает только из `pushTokens.timezoneOffsetMinutes` (есть не у всех). Нужен источник пояса на сервере (см. Open Questions, рекомендация ниже). (2) Вес сейчас пишется клиентом через универсальный `profiles.updateProfile` (`weeklyWeighIn.tsx`) и `completeOnboarding`, поэтому запись в `weightEntries` надо делать на сервере внутри этих мутаций, иначе старые версии приложения перестанут попадать в историю. (3) Бэкфилл агрегатов обязан идти после бэкфилла `recordedAt` давления: индекс по `recordedAt` не вернёт строки без поля. (4) Отложенная пересчётная задача должна быть no-op для удалённого пользователя.

**Primary recommendation:** Сделать три новые таблицы (`weightEntries`, `accessLogs`, `dailyAggregates` + служебная `aggregateRecalcQueue`), двухшаговую миграцию давления по образцу `eatenAt`, чистую функцию `computeDayAggregate` в `lib/` (тестируется ts-node verify-скриптом) и единый helper `scheduleDayRecalc`, который вызывают все писатели.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Новая таблица `weightEntries` (userId, weight, recordedAt) — источник истины по истории. `profiles.weight` остаётся кэшем последнего значения (для расчёта целей и обратной совместимости) и обновляется в той же мутации, что и вставка записи.
- **D-02:** Бэкфилл существующих пользователей: одна запись из `profiles.weight`, время = `weightUpdatedAt`, если пусто — `_creationTime` профиля (как уже решено в плане 69-07). Миграция через `@convex-dev/migrations`.
- **D-03:** График веса в приложении строится по `weightEntries`, а не по одному числу.
- **D-04:** В форме ввода поле даты/времени со значением «сейчас»; можно изменить на прошлое вручную; будущее время запрещено. Запись задним числом попадает в правильный локальный день.
- **D-05:** Миграция в два шага, как в Фазе 78: шаг 1 — `recordedAt` optional, миграция из `_creationTime`, новый клиент пишет поле, индекс `byUserIdAndRecordedAt`; шаг 2 — поле обязательное после миграции на prod. Старые версии приложения не ломаются.
- **D-06:** Клиент наблюдателя вызывает отдельную мутацию `logAccess` (query остаются реактивными). Запись не чаще 1 раза в 15 минут на тройку (наблюдатель, пациент, раздел). Не абсолютная гарантия — принято для первой версии. Серверное логирование на каждое чтение (вариант 2) отложено на будущее для сайта врача.
- **D-07:** Поля записи: кто (observerId), чьи данные (patientId), раздел (еда, глюкоза, давление, шаги и т.д.), время. `logAccess` проверяет `assertObserverAccess`.
- **D-08:** Журнал в этой фазе только пишется; экран для пациента не делаем.
- **D-09:** Хранение бессрочно, записи удаляются вместе с аккаунтом (добавить в `convex/users/deleteUser.ts`, пациента и наблюдателя).
- **D-10:** Агрегат за локальный день (питание, глюкоза, давление, шаги) пересчитывается через отложенную задачу (scheduler) с дебаунсом: запись ставит «пересчитать день», пересчёт всегда из исходных данных. Допустима задержка в секунды. Правки/удаления тоже ставят пересчёт.

### Claude's Discretion
Точный состав полей агрегатов, формат ключа дня и часовой пояс (по аналогии с `localDayBoundaries`), способ дебаунса, бэкфилл истории агрегатов, форма и тексты UI ввода времени давления, индексы.

### Deferred Ideas (OUT OF SCOPE)
- Экран «Кто смотрел мои данные» для пациента.
- Серверное логирование на каждое чтение (мутация вместо query) для сайта врача.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| DDATA-01 | Каждое взвешивание — отдельная запись `weightEntries` | Таблица, серверный хук в `updateProfile`/`completeOnboarding`, бэкфилл-миграция по `profiles`, запрос истории и график |
| DDATA-02 | Давление несёт `recordedAt`, старые мигрированы | Двухшаговая схема по образцу `eatenAt`, миграция `backfillBloodPressureRecordedAt`, смена чтений с `_creationTime`, UI времени |
| DDATA-03 | Чтение наблюдателем пишется в журнал | Таблица `accessLogs`, мутация `logAccess`, дроссель 15 минут, очистка в `deleteUser` |
| DDATA-04 | Дневные агрегаты предрассчитаны | Таблица `dailyAggregates`, очередь пересчёта с дебаунсом, чистая функция агрегата, бэкфилл, переключение `getPatientHistory` |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- Отвечать пользователю на русском языке (тексты UI, комментарии в коде проекта русские).
- Из памяти проекта: фиксы через GSD; tsc/eslint чистые, их надо сохранить (`npx tsc --noEmit`, `npx eslint .`).
- Установленные паттерны: observer-функции начинаются с `assertObserverAccess`; ошибки через `logError`; темы через `useThemedStyles`; default-экспорт функции Convex; без тестового фреймворка (verify-скрипты на `node:assert`).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| История веса (запись) | API / Backend | Client (форма) | Источник истины на сервере, хук в существующих мутациях профиля |
| График веса | Client | API (query истории) | Рендер Skia/SVG, данные из query |
| Время измерения давления | Client (ввод) | API (валидация, нет будущего) | Сервер проверяет границы, клиент даёт UI |
| Дневные агрегаты | API / Backend | Database | Пересчёт в internalMutation, хранение в таблице |
| Журнал доступа | API / Backend | Client (триггер вызова) | Авторизация и дроссель на сервере, клиент лишь инициирует |
| Миграции | Database / API | — | `@convex-dev/migrations`, запуск вручную по dev и prod |

## Standard Stack

### Core (всё уже в проекте, ничего не ставить)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| convex | 1.27.3 (установлена) | схема, мутации, `ctx.scheduler.runAfter` | основной backend [VERIFIED: node_modules/convex/package.json] |
| @convex-dev/migrations | 0.3.0 | бэкфилл `recordedAt`, `weightEntries`, агрегатов | уже используется в `convex/migrations.ts` [VERIFIED: package.json, node_modules] |
| convex-helpers | 0.1.104 | `partial` и пр. | уже используется [VERIFIED: package.json] |
| date-fns | ^4.1.0 | форматирование времени в UI | уже используется [VERIFIED: package.json] |
| @shopify/react-native-skia | 2.2.12 | график веса | на нём `BloodPressureLineChart` [VERIFIED: package.json] |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Явный `scheduleDayRecalc` в писателях | Triggers из convex-helpers | Triggers требуют обернуть все мутации в customMutation, проект так не сделан; D-10 фиксирует scheduler. Остаёмся на явных вызовах |
| Собственный date-time picker | `@react-native-community/datetimepicker` | Нового нативного модуля нет в проекте (нужен prebuild/EAS-сборка). Использовать существующие `WheelPicker`/паттерн `MealTimePicker` + `parseLocalDate`/`resolveAddDate` |

**Installation:** не требуется.

## Package Legitimacy Audit

Фаза не устанавливает внешних пакетов. Все используемые библиотеки уже в `package.json`.

**Packages removed due to slopcheck [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram

```
Клиент пациента                      Convex                                  Клиент наблюдателя
  вес (weeklyWeighIn/onboarding) --> updateProfile/completeOnboarding
                                        |-> insert weightEntries
                                        |-> patch profiles.data.weight (кэш)
  давление (форма + recordedAt) ----> bloodPressure.createReading (resolveRecordedAt)
  еда/глюкоза/шаги ----------------> create/update/delete мутации
                                        |  (писатели)
                                        v
                          scheduleDayRecalc(userId, localDate)
                             есть строка в aggregateRecalcQueue? --да--> выйти
                                        | нет
                             insert queue + scheduler.runAfter(5с)
                                        v
                          internal.aggregates.recalcDay
                             delete queue row -> читать источники дня
                             -> computeDayAggregate -> upsert/delete dailyAggregates
                                                                             |
  getPatientHistory (assertObserverAccess) <-- читает dailyAggregates <-----+
  экран наблюдателя (mount, раз в 15 мин) --> logAccess(patientId, sections)
                                        |-> assertObserverAccess -> дроссель -> insert accessLogs
```

### Recommended Project Structure
```
convex/
├── tables/weightEntries.ts, accessLogs.ts, dailyAggregates.ts, aggregateRecalcQueue.ts
├── weights/getHistory.ts            # query пациента: свои записи по возрастанию recordedAt
├── utils/recordWeightEntry.ts       # helper вставки (используют updateProfile, completeOnboarding, миграция)
├── utils/resolveRecordedAt.ts       # по образцу resolveEatenAt (чистая, без convex/server)
├── aggregates/scheduleDayRecalc.ts  # helper (не функция Convex)
├── aggregates/recalcDay.ts          # internalMutation
├── aggregates/resolveUserTimezone.ts
├── observers/logAccess.ts
├── migrations.ts                    # +3-4 миграции
lib/aggregates/computeDayAggregate.ts  # чистая функция (клиент/Convex/ts-node)
lib/observers/shouldLogAccess.ts       # чистое правило дросселя
scripts/verifyDailyAggregates.ts, verifyAccessThrottle.ts, verifyRecordedAt.ts
scripts/checks/doctorData.check.mjs
```

### Pattern 1: двухшаговая миграция давления (по образцу eatenAt, Фаза 71)
**What:** Деплой A: `recordedAt: v.optional(v.number())`, индекс `byUserIdAndRecordedAt: ["userId","recordedAt"]` (старый `byUserId` оставить), `createReading` принимает `recordedAt: v.optional(v.number())` и всегда пишет поле (`resolveRecordedAt(arg, Date.now())`). Миграция `backfillBloodPressureRecordedAt`: `if (r.recordedAt === undefined) return { recordedAt: r._creationTime }`. Только после неё деплой B: чтения (`getWeekReadings`, `getMonthReadings`, `getAllReadings`, `getPatientToday`, `reports/getMonthlyReport` строка ~272-283, `recalcDay`) переходят на индекс по `recordedAt`; клиентские места `_creationTime` (`bloodPressureLog.tsx:47`, `HomeBloodPressureSummary.tsx:47`, `BloodPressureLineChart.tsx:108,170`) читают `reading.recordedAt ?? reading._creationTime`. Деплой C (шаг 2): поле обязательное, `getMealTime`-подобный fallback можно оставить для старых клиентов. Для проверки полноты скопировать `countMealsWithoutEatenAt` как `countBloodPressureWithoutRecordedAt` (internalQuery с пагинацией). [VERIFIED: convex/migrations.ts, convex/meals/countMealsWithoutEatenAt.ts, getMealTime.ts]
**When to use:** Любое новое обязательное поле при живых старых клиентах.

### Pattern 2: дебаунс пересчёта через очередь
**What:** `aggregateRecalcQueue {userId, date}` с индексом `byUserIdAndDate`. `scheduleDayRecalc`: если строка есть, выйти; иначе вставить и `ctx.scheduler.runAfter(5000, internal.aggregates.recalcDay, {userId, date})`. `recalcDay` первым действием удаляет строку очереди, затем читает источники и записывает агрегат. Так запись, пришедшая во время пересчёта, поставит новый пересчёт (мутации сериализуются OCC), а серия записей в окне 5 с даёт один пересчёт. Планирование из мутации атомарно с ней: при падении мутации ничего не планируется; лимит 1000 задач и 8 МБ аргументов на функцию [CITED: docs.convex.dev/scheduling/scheduled-functions]. Это дебаунс «первая запись ставит, остальные склеиваются» (не cancel-and-reschedule), корректный потому что пересчёт всегда читает свежие исходные данные.
**Example:**
```typescript
export async function scheduleDayRecalc(
  ctx: MutationCtx, userId: Id<"users">, date: string
) {
  const queued = await ctx.db
    .query("aggregateRecalcQueue")
    .withIndex("byUserIdAndDate", (q) => q.eq("userId", userId).eq("date", date))
    .first();
  if (queued) return;
  await ctx.db.insert("aggregateRecalcQueue", { userId, date });
  await ctx.scheduler.runAfter(5000, internal.aggregates.recalcDay.default, { userId, date });
}
```

### Pattern 3: журнал доступа с дросселем
`logAccess({patientId, sections: v.array(sectionValidator)})`: `const observerId = await assertObserverAccess(ctx, patientId)` первым действием; для каждого раздела взять последнюю запись по индексу `byObserverIdAndPatientIdAndSectionAndAccessedAt` (`.order("desc").first()`), вставить если `shouldLogAccess(last?.accessedAt, now)` (`now - last >= 15*60_000`). `observerId` только из сессии, не из аргументов (как в `observerAuth.ts`). Раздел задавать union-литералов (`meals`, `glucose`, `bloodPressure`, `steps`, `weight`, `history`) и вынести список в `lib/observers/accessSections.ts`. Клиент вызывает в `useEffect` экранов `observedPatient/[patientId].tsx` и `observedHistory/[patientId].tsx` при монтировании и повторно через 15 мин (`setInterval`), через `tryCatch`, ошибка не блокирует экран.

### Pattern 4: weightEntries серверным хуком
В `updateProfile` перед `patch`: если `args.profile.data?.weight !== undefined` и (вес изменился ИЛИ в патче есть `weightUpdatedAt`), вставить запись `{userId, weight, recordedAt: args.profile.weightUpdatedAt ?? Date.now()}`. `changeGoal.tsx` шлёт тот же вес без `weightUpdatedAt` и записи не создаст. `completeOnboarding` вставляет начальный вес. Старые клиенты (`weeklyWeighIn.tsx`: `data.weight` + `weightUpdatedAt`) автоматически попадают в историю. Отдельная мутация `recordWeight` не нужна, но валидацию диапазона веса добавить на сервере.

### Pattern 5: агрегат дня
Чистая функция `computeDayAggregate({meals, glucose, bloodPressure, movement})` в `lib/aggregates/`, повторяющая текущую логику `getPatientHistory` (исключить `error`/`deleted`, калории `Math.round(sum totalMacros.calories)`, глюкоза: единица первого по убыванию времени показания, среднее с округлением до 0.1, min/max/count). Состав `dailyAggregates`: `userId`, `date` (YYYY-MM-DD локальная), `timezoneOffsetMinutes` (использованный), `mealsCount`, `calories`, `protein`, `carbs`, `fat` (из `totalMacros`; проверить имена полей в `mealItems.macrosFields`), `glucose?` {unit, average, min, max, count}, `bloodPressure?` {count, avgSystolic, avgDiastolic, avgPulse?, last {systolic, diastolic, pulse?, recordedAt}}, `steps?`, `activeEnergyKcal?`, `distanceMeters?`, `updatedAt`. Индекс `byUserIdAndDate`. Если день пуст, строку удалить. День шагов уже ключуется локальной строкой `movementData.date` (в поясе пациента) [VERIFIED: movementData.ts, syncDays.ts].

### Anti-Patterns to Avoid
- **Инкрементальное обновление агрегата в писателе:** расходится при правках; D-10 требует пересчёт из источников.
- **`recalcDay` как публичная `mutation`:** только `internalMutation`.
- **Пояс наблюдателя для дневных границ агрегата:** сейчас `getPatientHistory` берёт пояс наблюдателя (`timezoneOffsetMinutes` аргумент); с агрегатами границы дня задаёт пояс пациента.
- **Цикл по `dayStartsUtc` с `_creationTime` для нового давления:** после шага 1 дни считаются по `recordedAt`.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Бэкфилл с батчами и повторным запуском | свои циклы по таблицам | `migrations.define` из `convex/migrations.ts` | пагинация, статус, dryRun |
| Проверка «время не в будущем» | своя логика | паттерн `resolveEatenAt` (`MAX_CLOCK_SKEW_MS` 5 мин) | уже проверен verify-скриптом |
| Локальные границы дня | новая математика | `localDayBoundaries` | единая копия математики |
| Отложенное выполнение | cron-опрос грязных дней | `ctx.scheduler.runAfter` | требование D-10 |
| Авторизация наблюдателя | собственная проверка связи | `assertObserverAccess` | единственный шлюз, есть статическая проверка `observerGate.check.mjs` |
| Выбор времени | новая нативная библиотека | `WheelPicker`, `parseLocalDate`, `resolveAddDate`, `buildEatenAt` | нет нативной пересборки |

**Key insight:** все сложные куски (миграции, шлюз, границы дня, ввод времени) в проекте уже есть; риск фазы в полноте покрытия писателей и в порядке выкладки, а не в новых технологиях.

## Runtime State Inventory

Фаза не переименование, но включает миграции данных на dev и prod:

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | `bloodPressureReadings` без `recordedAt`; `profiles` без записей веса; нет агрегатов | миграции `backfillBloodPressureRecordedAt`, `backfillWeightEntries`, затем бэкфилл агрегатов (data migration) |
| Live service config | Convex dev и prod деплойменты: миграции запускаются вручную | команды `npx convex run migrations:run ...` с `--prod`, как в комментариях `migrations.ts` |
| OS-registered state | None — верифицировано: проект без OS-задач, только Convex crons | none |
| Secrets/env vars | None — новых ключей нет | none |
| Build artifacts | Старые версии приложения в сторах пишут давление без `recordedAt` и читают `_creationTime` | optional-поле на шаге 1; шаг 2 только после ухода старых клиентов или с серверным заполнением по умолчанию (см. Pitfall 1) |

## Common Pitfalls

### Pitfall 1: Шаг 2 ломает старые клиенты
**What goes wrong:** Сделать `recordedAt` обязательным в схеме можно, но мутация `createReading` старого клиента не передаёт поле.
**How to avoid:** Серверная `createReading` всегда подставляет `recordedAt` (`arg ?? Date.now()`), так что схема required безопасна и для старых клиентов; риск только в строках без поля, их закрывает миграция. Проверять `countBloodPressureWithoutRecordedAt` на prod до шага 2, иначе деплой схемы падает.

### Pitfall 2: Бэкфилл агрегатов раньше бэкфилла давления
Индексная выборка по `recordedAt` не вернёт строки без поля, дни получат давление «ноль». Порядок: давление -> вес -> агрегаты.

### Pitfall 3: Пересчёт для удалённого пользователя
`recalcDay` обязан начинаться с `ctx.db.get(userId)`; если null, удалить строки очереди и агрегатов пользователя и выйти. `deleteUser` не должен оставлять строк после выполнения отложенных задач.

### Pitfall 4: Неполное покрытие писателей
Писатели meals: `createMeal`, `confirmMeal`, `updateMeal`, `updateMealInternal`, `replaceMealItems`, `replaceMealItemsInternal`, `updateMealTotals`, `retryProcessDetectedItems`, `mealItems/updateMealItem`; глюкоза: `glucose/createReading`, `deleteReading`, `importGlucoseReadings`, `importHealthKitReadings`, `utils/importGlucoseBatch`; давление: `createReading`, `deleteReading`; шаги: `movement/syncDays`. Мутации, меняющие `eatenAt` или `status`, ставят пересчёт и старого, и нового дня (читать документ до patch). Закрепить статической проверкой `scripts/checks/doctorData.check.mjs` (grep по этим файлам на `scheduleDayRecalc`). Список составлен по grep `ctx.db.insert|patch|delete`, планировщику перепроверить grep-ом, включая вызовы через `ctx.runMutation`.

### Pitfall 5: Пояс пациента на сервере
Мутации не получают пояс. Источник: новое `profiles.timezoneOffsetMinutes` (optional) [ASSUMED: решение по discretion], обновляется мутацией `profiles.syncTimezone` при старте приложения и из `recordPushToken` (там пояс уже приходит); резолвер: профиль, затем самый свежий `pushTokens`, затем 0. При смене пояса пересчитать последние дни (опционально, см. Open Questions). Смещение хранится числом минут, как в `localDayBoundaries`; переход на летнее время даёт погрешность в день перехода, принять.

### Pitfall 6: Лимиты мутаций
`deleteUser` собирает всё `.collect()` одной мутацией; добавление `dailyAggregates` (до ~365 строк в год) и `accessLogs` увеличивает объём (лимит документов на транзакцию Convex). Для новых таблиц удалять постранично `take(500)` либо вынести в самопланирующуюся internalMutation, если строк много. Бэкфилл агрегатов через миграции по исходным таблицам: `migrateOne` вызывает `scheduleDayRecalc`, дедуп очереди защищает от лавины. Дельта 5 с на каждый день поверх тысяч задач: пускать миграцию с разумным `batchSize`.

### Pitfall 7: Будущее время и часы клиента
`resolveRecordedAt`: отклонять `recordedAt > now + 5 мин`, `NaN`, `<= 0`; глубину в прошлое не ограничивать, но для давления разумно запретить значения раньше 2000 года (проверка вменяемости).

### Pitfall 8: Задаваемый задним числом день и сортировка
Все места сортировки давления по `_creationTime` (`getPatientToday` строка 70, недельный/месячный запросы) заменить на `recordedAt`, иначе запись задним числом окажется «сверху».

## Code Examples

### Миграции (по образцу `convex/migrations.ts`)
```typescript
// Source: convex/migrations.ts (backfillMealEatenAt)
export const backfillBloodPressureRecordedAt = migrations.define({
  table: "bloodPressureReadings",
  migrateOne: (_ctx, r) => {
    if (r.recordedAt === undefined) return { recordedAt: r._creationTime };
  },
});

export const backfillWeightEntries = migrations.define({
  table: "profiles",
  migrateOne: async (ctx, profile) => {
    if (!profile.data) return;
    const existing = await ctx.db
      .query("weightEntries")
      .withIndex("byUserIdAndRecordedAt", (q) => q.eq("userId", profile.userId))
      .first();
    if (existing) return; // идемпотентность
    await ctx.db.insert("weightEntries", {
      userId: profile.userId,
      weight: profile.data.weight,
      recordedAt: profile.weightUpdatedAt ?? profile._creationTime,
    });
  },
});
```
(Тип `profile.data` проверить по `convex/tables/profiles.ts`; в `migrateOne` доступен `ctx.db` мутации [ASSUMED по документации библиотеки, проверить на dryRun].)

### Дроссель (чистая функция для verify-скрипта)
```typescript
export const ACCESS_LOG_THROTTLE_MS = 15 * 60_000;
export function shouldLogAccess(lastAt: number | undefined, now: number): boolean {
  return lastAt === undefined || now - lastAt >= ACCESS_LOG_THROTTLE_MS;
}
```

### Схема accessLogs
```typescript
export const accessLogs = defineTable({
  observerId: v.id("users"), patientId: v.id("users"),
  section: accessSectionValidator, accessedAt: v.number(),
})
  .index("byObserverIdAndPatientIdAndSectionAndAccessedAt",
    ["observerId","patientId","section","accessedAt"])
  .index("byPatientIdAndAccessedAt", ["patientId","accessedAt"]) // будущий экран и Фаза 80
  .index("byObserverId", ["observerId"]);
```
`deleteUser`: удалять по `byObserverId` и по `byPatientIdAndAccessedAt` (префикс `patientId`), плюс `weightEntries`, `dailyAggregates`, `aggregateRecalcQueue`.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| День давления по `_creationTime` | `recordedAt` с индексом | эта фаза | запись задним числом |
| `getPatientHistory` пересчитывает 30 дней на каждый запрос (30 запросов movement) | чтение `dailyAggregates` одним диапазоном | эта фаза | дашборд врача не масштабируется иначе |
| Вес одним числом в профиле | `weightEntries` + кэш | эта фаза | график и аналитика |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Источник пояса пациента: новое `profiles.timezoneOffsetMinutes` + `syncTimezone`, fallback `pushTokens`, затем 0 | Pitfall 5 | неверные границы дня у пользователей без push-токена; требует подтверждения пользователя |
| A2 | В `migrateOne` доступен `ctx.db.insert` в другую таблицу | Code Examples | иначе бэкфилл веса делать internalMutation с пагинацией |
| A3 | Окно дебаунса 5 секунд приемлемо | Pattern 2 | «секунды» из D-10; значение подбирается |
| A4 | Индекс по полю, отсутствующему у строки, не возвращает её при `gte` по числу | Pitfall 2 | если возвращает, порядок бэкфиллов менее критичен |
| A5 | Раздел журнала: список `meals, glucose, bloodPressure, steps, weight, history` | Pattern 3 | можно расширить без миграции |

## Open Questions (RESOLVED)

> Решено на этапе планирования: приняты рекомендации исследования (без отдельного подтверждения пользователем; можно пересмотреть до execute).

1. **Откуда сервер берёт часовой пояс пациента для агрегатов?**
   - Известно: пояс есть только в `pushTokens` (нет у отказавшихся от push) и приходит аргументом запросов.
   - Неясно: допускается ли новое поле профиля и мутация `syncTimezone` при старте приложения.
   - RESOLVED: A1 — `profiles.timezoneOffsetMinutes` + `syncTimezone` (план 79-03). Альтернатива: клиент передаёт `timezoneOffsetMinutes` в каждую писательскую мутацию (ломает много вызовов, не рекомендуется).
2. **Нужен ли пересчёт истории при смене пояса пациента?**
   - RESOLVED: нет в этой фазе (план 79-03); хранить использованный пояс в строке агрегата; принять погрешность.
3. **Глубина бэкфилла агрегатов** (вся история или 90 дней).
   - RESOLVED: вся история (план 79-08) через миграции по исходным таблицам, дедуп очереди защищает; при большом объёме ограничить 90 днями.
4. **Валидация веса на сервере** (диапазон). RESOLVED: границы 20–400 кг (план 79-01) рядом с `healthRanges`, проверить существующие границы онбординга.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| node / npm | verify-скрипты, convex CLI | ✓ | в проекте | — |
| ts-node | verify-скрипты | ✓ (используется в package.json) | — | — |
| Convex dev/prod деплоймент | запуск миграций | не проверялось (интерактивно) | — | dryRun на dev |

Внешних зависимостей, блокирующих планирование, нет.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | нет jest/vitest; verify-скрипты на `node:assert` через ts-node [VERIFIED: 78-VALIDATION.md, package.json] |
| Config file | отсутствует (`scripts/verify*.ts`, `scripts/checks/*.mjs`) |
| Quick run command | `npx tsc --noEmit && npm run script:verifyDailyAggregates && npm run script:verifyRecordedAt` |
| Full suite command | `npx tsc --noEmit && npx eslint . && npm run script:verifyDailyAggregates && npm run script:verifyRecordedAt && npm run script:verifyAccessThrottle && node scripts/checks/doctorData.check.mjs && node scripts/checks/observerGate.check.mjs` |

### Phase Requirements -> Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| DDATA-01 | `updateProfile`/`completeOnboarding` вставляют запись; миграция идемпотентна; `deleteUser` чистит таблицу | static check | `node scripts/checks/doctorData.check.mjs` | ❌ Wave 0 |
| DDATA-01 | правило «вставлять при смене веса или наличии `weightUpdatedAt`» | unit (чистая функция `shouldRecordWeight`) | `npm run script:verifyWeightEntries` | ❌ Wave 0 |
| DDATA-02 | `resolveRecordedAt`: будущее, NaN, 0 отклонены; задним числом попадает в локальный день `localDayBoundaries` | unit | `npm run script:verifyRecordedAt` | ❌ Wave 0 |
| DDATA-02 | чтения давления не используют `_creationTime` после деплоя B | static check | `node scripts/checks/doctorData.check.mjs` | ❌ Wave 0 |
| DDATA-03 | дроссель 15 минут (граница 14:59/15:00), `logAccess` вызывает `assertObserverAccess` до `ctx.db`, `observerId` не из args | unit + static | `npm run script:verifyAccessThrottle`, `node scripts/checks/doctorData.check.mjs` | ❌ Wave 0 |
| DDATA-04 | `computeDayAggregate`: пустой день, смешанные единицы глюкозы, исключение error/deleted, округления, совпадение с прежним результатом `getPatientHistory` | unit | `npm run script:verifyDailyAggregates` | ❌ Wave 0 |
| DDATA-04 | все писатели вызывают `scheduleDayRecalc`; `recalcDay` — internalMutation | static check | `node scripts/checks/doctorData.check.mjs` | ❌ Wave 0 |
| DDATA-01..04 | миграции на dev: dryRun, затем запуск, `getStatus`, счётчик отсутствующих `recordedAt` = 0 | manual (dev/prod) | `npx convex run migrations:run '{"fn":"migrations:backfillBloodPressureRecordedAt","dryRun":true}'` | n/a |

Ручной сценарий (обоснование: нет интеграционного фреймворка): на dev два аккаунта, запись давления задним числом, проверка дня; запись еды и проверка агрегата через ~5 с; открытие экрана наблюдателя и запись в `accessLogs`, повторное открытие не создаёт дубль в течение 15 мин.

### Sampling Rate
- **Per task commit:** `npx tsc --noEmit` + релевантный verify-скрипт
- **Per wave merge:** полный набор
- **Phase gate:** всё зелёное + ручной сценарий на dev перед `/gsd:verify-work`

### Wave 0 Gaps
- [ ] `scripts/verifyRecordedAt.ts`, `scripts/verifyDailyAggregates.ts`, `scripts/verifyAccessThrottle.ts`, `scripts/verifyWeightEntries.ts` и npm-скрипты `script:verify*`
- [ ] `scripts/checks/doctorData.check.mjs`
- [ ] чистые модули без импорта convex/server: `lib/aggregates/computeDayAggregate.ts`, `lib/observers/shouldLogAccess.ts`, `convex/utils/resolveRecordedAt.ts`
- Установка фреймворка не нужна.

## Security Domain

### Applicable ASVS Categories (уровень 1)

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | да (косвенно) | `getAuthUserId`, `observerId` только из сессии |
| V3 Session Management | нет | — |
| V4 Access Control | да | `assertObserverAccess` в `logAccess` и читающих observer-функциях; `recalcDay` только internal; проверка владельца при удалении давления уже есть |
| V5 Input Validation | да | union-валидатор раздела, `resolveRecordedAt`, диапазон веса, `isBloodPressureValid` |
| V6 Cryptography | нет | — |
| V7 Logging | да | журнал доступа без персональных значений (только id, раздел, время) |
| V8 Data Protection | да | удаление журнала вместе с аккаунтом (D-09), 152-ФЗ |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| BOLA/IDOR: запись журнала про чужого пациента | Elevation | `assertObserverAccess` до любых чтений/записей |
| Подмена `observerId` аргументом | Spoofing | не принимать из args |
| Спам журнала (раздувание таблицы) | DoS | дроссель 15 мин на тройку, union разделов |
| Клиент наблюдателя не вызывает `logAccess` | Repudiation | принято в D-06; Фаза 80 обязана логировать на сервере |
| Вызов `recalcDay` клиентом | Tampering | `internalMutation` |
| Подделка `recordedAt` в будущем/далёком прошлом | Tampering | `resolveRecordedAt` |
| Утечка агрегатов через общий запрос | Information disclosure | читающие запросы только через `assertObserverAccess` либо по `userId` из сессии |

## Sources

### Primary (HIGH confidence)
- Код проекта: `convex/migrations.ts`, `convex/tables/*`, `convex/utils/observerAuth.ts`, `localDayBoundaries.ts`, `resolveEatenAt.ts`, `convex/bloodPressure/*`, `convex/observers/getPatientToday.ts`, `getPatientHistory.ts`, `convex/users/deleteUser.ts`, `convex/profiles/updateProfile.ts`, `completeOnboarding.ts`, `app/app/(settings)/weeklyWeighIn.tsx`, `.planning/phases/78-confirmed-observation/78-VALIDATION.md`
- https://docs.convex.dev/scheduling/scheduled-functions — атомарность планирования, лимиты

### Secondary (MEDIUM)
- не использовались

### Tertiary (LOW)
- поведение индекса для отсутствующих полей (A4) и `ctx.db` в `migrateOne` (A2) — подтвердить dryRun-ом

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH, всё уже установлено и используется
- Architecture: HIGH для миграций/журнала/веса; MEDIUM для агрегатов из-за вопроса часового пояса
- Pitfalls: HIGH, получены из чтения кода

**Research date:** 2026-11-22
**Valid until:** 30 дней
